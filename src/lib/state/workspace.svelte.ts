import {
  docName,
  isDirty,
  newDoc,
  openDoc,
  rewriteDoc,
  serializeDoc,
  windowTitle,
  type Doc
} from '$lib/core/document';
import { flattenTree } from '$lib/core/fuzzy';
import { relink, type Move } from '$lib/core/links';
import { notesPath } from '$lib/core/notes';
import { shownExtensions, type Shows } from '$lib/core/media';
import { dirname, isInside, joinPath, markdownName, movedPath, renamedName } from '$lib/core/paths';
import type { FileEntry } from '$lib/core/tree';
import type { Platform } from '$lib/platform/port';
import { t } from './i18n.svelte';

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Reactive application state: the open folder and the open document. */
export class Workspace {
  root = $state<string | null>(null);
  tree = $state<FileEntry[]>([]);
  /** What the file list shows: documents only, or other files as well. */
  shows = $state<Shows>('documents');
  /** The other files of the folder; empty while the list shows documents only. */
  listing = $state<FileEntry[]>([]);
  doc = $state<Doc | null>(null);
  error = $state<string | null>(null);
  /** Set when the open file changed on disk while it has unsaved changes here. */
  conflict = $state(false);

  readonly dirty = $derived(this.doc !== null && isDirty(this.doc));
  readonly title = $derived(windowTitle(this.doc));

  private readonly platform: Platform;
  /** The open file exactly as it was last read from or written to disk. */
  private onDisk: string | null = null;
  /** Counts requests to show another document; only the latest one may finish. */
  private loads = 0;
  /** Writes run one after another, so two never touch a file at once. */
  private writing: Promise<unknown> = Promise.resolve();
  /** How many documents had links rewritten by the last rename or move. */
  relinked = 0;

  constructor(platform: Platform) {
    this.platform = platform;
  }

  async openFolder(): Promise<void> {
    await this.run(async () => {
      const folder = await this.platform.pickFolder();
      if (folder !== null) await this.loadFolder(folder);
    });
  }

  /** Opens a known folder. Resolves to false, with the error shown, when it cannot be read. */
  async openFolderPath(folder: string): Promise<boolean> {
    await this.run(() => this.loadFolder(folder));
    return this.root === folder && this.error === null;
  }

  /** Reopens the folder from the last session; a folder that is gone is ignored. */
  async restoreFolder(folder: string): Promise<boolean> {
    try {
      await this.loadFolder(folder);
      return true;
    } catch {
      return false;
    }
  }

  private async loadFolder(folder: string): Promise<void> {
    const tree = await this.platform.listTree(folder);
    // Documents alone need no second look at the folder.
    const listing = this.shows === 'documents' ? [] : await this.list(folder, this.shows);
    this.tree = tree;
    this.listing = listing;
    this.root = folder;
  }

  async refreshTree(): Promise<void> {
    const root = this.root;
    if (root === null) return;
    await this.run(async () => {
      const shows = this.shows;
      const tree = await this.platform.listTree(root);
      const listing = shows === 'documents' ? [] : await this.list(root, shows);
      if (this.root !== root) return;
      this.tree = tree;
      if (this.shows === shows) this.listing = listing;
    });
  }

  /** The files of `folder` that `shows` asks for beside its documents. */
  private list(folder: string, shows: Exclude<Shows, 'documents'>): Promise<FileEntry[]> {
    return this.platform.listFiles(folder, shownExtensions(shows));
  }

  /** Changes what the file list shows, and lists the folder that way. */
  async setShows(shows: Shows): Promise<void> {
    if (shows === this.shows) return;
    this.shows = shows;
    const root = this.root;
    if (shows === 'documents' || root === null) {
      this.listing = [];
      return;
    }
    await this.run(async () => {
      const listing = await this.list(root, shows);
      if (this.root === root && this.shows === shows) this.listing = listing;
    });
  }

  /** Makes an empty document in `folder` and opens it. A name that is taken is an error. */
  async createFile(folder: string, name: string): Promise<void> {
    const path = joinPath(folder, markdownName(name));
    if (await this.change(() => this.platform.createFile(path))) await this.openFile(path);
  }

  async createFolder(parent: string, name: string): Promise<void> {
    await this.change(() => this.platform.createFolder(joinPath(parent, name)));
  }

  /**
   * Renames a file or folder where it is. A document keeps a Markdown
   * extension, so it stays in the list, and any other file keeps its own
   * unless another is typed. The open document follows along,
   * and so do the notes file of a document and the links that lead to it.
   * Resolves to the new path, or null when nothing was renamed.
   */
  renameEntry(entry: FileEntry, name: string): Promise<string | null> {
    return this.relocate(
      entry,
      joinPath(dirname(entry.path), entry.kind === 'file' ? renamedName(name, entry.name) : name)
    );
  }

  /**
   * Moves a file or folder into `folder`, keeping its name. A folder cannot
   * go into itself. Resolves to the new path, or null when nothing moved.
   */
  moveEntry(entry: FileEntry, folder: string): Promise<string | null> {
    if (entry.kind === 'dir' && isInside(entry.path, folder)) return Promise.resolve(null);
    return this.relocate(entry, joinPath(folder, entry.name));
  }

  private async relocate(entry: FileEntry, to: string): Promise<string | null> {
    if (to === entry.path) return null;
    this.relinked = 0;
    const files =
      this.root === null ? [] : flattenTree(this.tree, this.root).map((file) => file.path);
    let failure: { error: unknown } | null = null;
    const moved = await this.change(async () => {
      await this.platform.renameEntry(entry.path, to);
      // Before the document learns its new name, so whoever follows it there
      // finds its notes already waiting.
      failure = await this.withNotes(entry, (path) =>
        this.platform.renameEntry(path, notesPath(to))
      );
      const doc = this.doc;
      const path = doc?.path ? movedPath(doc.path, entry.path, to) : null;
      if (doc && path !== null) doc.path = path;
      for (const file of files) {
        const now = movedPath(file, entry.path, to);
        if (now !== null) await this.platform.moveVersions(file, now).catch(() => undefined);
      }
      failure = (await this.relinkAll({ from: entry.path, to, files })) ?? failure;
    });
    if (moved) this.reportNotes(failure);
    return moved ? to : null;
  }

  /**
   * Rewrites the links of every document in the folder after a move. A
   * document that cannot be read or written keeps its old links; the first
   * such failure is handed back to be shown.
   */
  private async relinkAll(move: Move): Promise<{ error: unknown } | null> {
    let failure: { error: unknown } | null = null;
    for (const before of move.files) {
      const path = movedPath(before, move.from, move.to) ?? before;
      try {
        const changed =
          this.doc?.path === path
            ? await this.relinkOpen(this.doc, before, path, move)
            : await this.relinkFile(before, path, move);
        if (changed) this.relinked += 1;
      } catch (error) {
        failure ??= { error };
      }
    }
    return failure;
  }

  private async relinkFile(before: string, path: string, move: Move): Promise<boolean> {
    const contents = await this.platform.readTextFile(path);
    const next = relink(contents, before, path, move);
    if (next === contents) return false;
    await this.platform.writeTextFile(path, next);
    return true;
  }

  /**
   * The open document gets its links rewritten in what is on disk and in
   * what is being written, so unsaved text stays unsaved and nothing else
   * about it is saved along the way.
   */
  private async relinkOpen(doc: Doc, before: string, path: string, move: Move): Promise<boolean> {
    const text = relink(doc.text, before, path, move);
    const saved = relink(doc.savedText, before, path, move);
    if (text === doc.text && saved === doc.savedText) return false;
    // A file somebody else changed meanwhile is theirs to settle first.
    if (this.conflict) return false;
    const next = rewriteDoc(doc, text, saved);
    let contents = this.onDisk;
    if (saved !== doc.savedText) {
      contents = serializeDoc(next, saved);
      await this.platform.writeTextFile(path, contents);
    }
    this.show(next, contents);
    return true;
  }

  /**
   * Does to the notes file of a document what was just done to the document.
   * The document is already where it should be, so a failure here is handed
   * back to be shown instead of undoing that.
   */
  private async withNotes(
    entry: FileEntry,
    action: (path: string) => Promise<void>
  ): Promise<{ error: unknown } | null> {
    if (entry.kind !== 'file') return null;
    const path = notesPath(entry.path);
    try {
      if (await this.platform.fileExists(path)) await action(path);
      return null;
    } catch (error) {
      return { error };
    }
  }

  private reportNotes(failure: { error: unknown } | null): void {
    if (failure !== null) this.error = messageOf(failure.error);
  }

  /**
   * Moves a file or folder to the trash after asking, a document together
   * with its notes file. The open document is put away when it goes with it.
   * Resolves to whether it was moved.
   */
  async trashEntry(entry: FileEntry): Promise<boolean> {
    const holdsDoc = () => {
      const path = this.doc?.path ?? null;
      return path !== null && isInside(entry.path, path);
    };
    const question = entry.kind === 'dir' ? 'tree.confirmTrashFolder' : 'tree.confirmTrash';
    try {
      if (!(await this.platform.confirm(t(question, { name: entry.name })))) return false;
      if (holdsDoc() && !(await this.confirmDiscard())) return false;
    } catch (error) {
      this.error = messageOf(error);
      return false;
    }
    let notes: { error: unknown } | null = null;
    const trashed = await this.change(async () => {
      await this.platform.trashEntry(entry.path);
      if (holdsDoc()) this.show(null, null);
      notes = await this.withNotes(entry, (path) => this.platform.trashEntry(path));
    });
    if (trashed) this.reportNotes(notes);
    return trashed;
  }

  /**
   * Changes files in the folder, then lists it again. The change waits for
   * any write under way, so a save cannot bring back what was just renamed
   * or removed. Resolves to false, with the error shown, when it failed.
   */
  private async change(action: () => Promise<void>): Promise<boolean> {
    const step = this.writing.then(action);
    this.writing = step.catch(() => {});
    try {
      await step;
    } catch (error) {
      this.error = messageOf(error);
      return false;
    }
    this.error = null;
    await this.refreshTree();
    return true;
  }

  /** Opens `path`, or asks the user to pick a file when no path is given. */
  async openFile(path?: string): Promise<void> {
    await this.run(async () => {
      if (path !== undefined && path === this.doc?.path) return;
      // Unsaved text from before this point is what the user is asked about now.
      const asked = this.dirty;
      if (!(await this.confirmDiscard())) return;
      const target = path ?? (await this.platform.pickFile());
      if (target === null) return;
      await this.load(target, true, asked);
    });
  }

  /**
   * Reopens a file quietly: a file that is gone is ignored, and so is the
   * request when the user started writing while it was being read.
   */
  async restoreFile(path: string): Promise<boolean> {
    try {
      return await this.load(path, false, false);
    } catch {
      return false;
    }
  }

  async newFile(): Promise<void> {
    await this.run(async () => {
      if (await this.confirmDiscard()) this.show(newDoc(), null);
    });
  }

  /** Puts the document away, back to the start page. */
  async closeFile(): Promise<void> {
    await this.run(async () => {
      if (await this.confirmDiscard()) this.show(null, null);
    });
  }

  /** Makes `doc` the open document; requests still reading another file are dropped. */
  private show(doc: Doc | null, onDisk: string | null): void {
    this.loads++;
    this.doc = doc;
    this.onDisk = onDisk;
    this.conflict = false;
  }

  /**
   * Reads `path` and opens it, unless something else was opened meanwhile.
   * Reading can take a while (a cloud file may be downloaded first) and the
   * user may type in the current document during it: that text is never
   * dropped without asking, or at all when `ask` is false.
   */
  private async load(path: string, ask: boolean, asked: boolean): Promise<boolean> {
    const ticket = ++this.loads;
    const contents = await this.platform.readTextFile(path);
    if (ticket !== this.loads) return false;
    if (this.dirty && !asked) {
      if (!ask || !(await this.confirmDiscard())) return false;
      if (ticket !== this.loads) return false;
    }
    this.show(openDoc(path, contents), contents);
    // What was found is kept, so a later mistake can be put right from it.
    this.keep(path, contents, true);
    return true;
  }

  /**
   * Keeps a version of a document in the background. History is a safety
   * net; a failure to add to it must not get in the way of the work itself.
   */
  private keep(path: string, contents: string, kept: boolean): void {
    void this.platform.saveVersion(path, contents, kept).catch(() => undefined);
  }

  /**
   * Puts `text` in place of the document's text, as when an earlier version
   * is restored. It is not saved; what it replaces is kept as a version
   * first when it was never saved.
   */
  async replaceText(text: string): Promise<void> {
    const doc = this.doc;
    if (!doc || text === doc.text) return;
    if (doc.path !== null && isDirty(doc)) {
      await this.platform.saveVersion(doc.path, serializeDoc(doc), true).catch(() => undefined);
    }
    if (this.doc !== doc) return;
    const conflict = this.conflict;
    this.show(rewriteDoc(doc, text, doc.savedText), this.onDisk);
    this.conflict = conflict;
  }

  setText(text: string): void {
    if (this.doc) this.doc.text = text;
  }

  /** Resolves to true when the document is on disk afterwards. */
  async save(): Promise<boolean> {
    const doc = this.doc;
    if (!doc) return false;
    if (doc.path === null) return this.saveAs();
    if (!(await this.mayOverwrite(doc, doc.path))) return false;
    return this.write(doc, null);
  }

  /**
   * Saves without ever asking: when the file changed on disk in the meantime
   * the save is skipped and the conflict is left for the user to settle.
   */
  async autoSave(): Promise<boolean> {
    const doc = this.doc;
    if (!doc || doc.path === null || this.conflict) return false;
    const path = doc.path;
    const disk = await this.readDisk(path);
    // The document may have been closed or renamed while the file was read.
    if (this.doc !== doc || doc.path !== path) return false;
    // Unreadable counts as changed here: nothing is overwritten on a guess.
    if (disk.state !== 'same') {
      this.conflict = true;
      return false;
    }
    return this.write(doc, null);
  }

  /**
   * Looks for a change another program (such as a cloud sync) made to the open
   * file. Without unsaved changes here the new contents are loaded; with them
   * nothing is touched and `conflict` is set.
   */
  async syncWithDisk(): Promise<'unchanged' | 'reloaded' | 'conflict'> {
    const doc = this.doc;
    if (!doc || doc.path === null) return 'unchanged';
    const path = doc.path;
    const disk = await this.readDisk(path);
    // The user may have moved on while the file was being read.
    if (disk.state !== 'changed' || this.doc !== doc || doc.path !== path) return 'unchanged';
    if (isDirty(doc)) {
      this.conflict = true;
      return 'conflict';
    }
    this.show(openDoc(path, disk.contents), disk.contents);
    return 'reloaded';
  }

  /**
   * Compares the file with what was last read from or written to it. A file
   * that cannot be read (gone, moved, or half-written by a sync) is
   * `unreadable`, which is not the same as unchanged.
   */
  private async readDisk(
    path: string
  ): Promise<{ state: 'same' | 'unreadable' } | { state: 'changed'; contents: string }> {
    if (this.onDisk === null) return { state: 'same' };
    const expected = this.onDisk;
    try {
      const contents = await this.platform.readTextFile(path);
      return contents === expected ? { state: 'same' } : { state: 'changed', contents };
    } catch {
      return { state: 'unreadable' };
    }
  }

  /** Asks before replacing a file that changed or disappeared since it was opened. */
  private async mayOverwrite(doc: Doc, path: string): Promise<boolean> {
    const disk = await this.readDisk(path);
    // A file renamed meanwhile is not a file changed by somebody else.
    if (disk.state === 'same' || doc.path !== path) return true;
    if (this.doc === doc) this.conflict = true;
    return this.platform.confirm(t('confirm.overwrite'));
  }

  async saveAs(): Promise<boolean> {
    const doc = this.doc;
    if (!doc) return false;
    const folder = doc.path === null ? this.root : dirname(doc.path);
    let path: string | null;
    try {
      path = await this.platform.pickSavePath(docName(doc), folder);
    } catch (error) {
      this.error = messageOf(error);
      return false;
    }
    if (path === null) return false;
    const saved = await this.write(doc, path);
    if (saved && this.root !== null && isInside(this.root, path)) await this.refreshTree();
    return saved;
  }

  /** True when nothing would be lost, or the user agreed to lose it. */
  async confirmDiscard(): Promise<boolean> {
    if (!this.dirty) return true;
    return this.platform.confirm(t('confirm.discard'));
  }

  /** Shows a failure that happened outside the workspace, such as an export. */
  report(error: unknown): void {
    this.error = messageOf(error);
  }

  dismissError(): void {
    this.error = null;
  }

  /**
   * Writes `doc` after any write already under way has finished: to `path`,
   * or with null to wherever the document is by then (it may be renamed
   * while it waits).
   */
  private write(doc: Doc, path: string | null): Promise<boolean> {
    const result = this.writing.then(() => this.writeNow(doc, path ?? (doc.path as string)));
    this.writing = result;
    return result;
  }

  private async writeNow(doc: Doc, path: string): Promise<boolean> {
    // Capture the text first: the user may keep typing while the write runs.
    const text = doc.text;
    const contents = serializeDoc(doc, text);
    try {
      await this.platform.writeTextFile(path, contents);
    } catch (error) {
      if (this.doc === doc) this.error = messageOf(error);
      return false;
    }
    doc.path = path;
    doc.savedText = text;
    doc.lossless = true;
    this.keep(path, contents, false);
    // The user may have opened another document while this one was being written.
    if (this.doc === doc) {
      this.onDisk = contents;
      this.conflict = false;
      this.error = null;
    }
    return true;
  }

  private async run(action: () => Promise<void>): Promise<void> {
    try {
      await action();
      this.error = null;
    } catch (error) {
      this.error = messageOf(error);
    }
  }
}
