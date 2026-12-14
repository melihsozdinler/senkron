import {
  docName,
  isDirty,
  newDoc,
  openDoc,
  serializeDoc,
  windowTitle,
  type Doc
} from '$lib/core/document';
import { notesPath } from '$lib/core/notes';
import { dirname, isInside, joinPath, markdownName, movedPath } from '$lib/core/paths';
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
    this.tree = await this.platform.listTree(folder);
    this.root = folder;
  }

  async refreshTree(): Promise<void> {
    const root = this.root;
    if (root === null) return;
    await this.run(async () => {
      this.tree = await this.platform.listTree(root);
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
   * extension, so it stays in the list. The open document follows along,
   * and so does the notes file of a document.
   * Resolves to the new path, or null when nothing was renamed.
   */
  async renameEntry(entry: FileEntry, name: string): Promise<string | null> {
    const to = joinPath(
      dirname(entry.path),
      entry.kind === 'file' ? markdownName(name, entry.name) : name
    );
    if (to === entry.path) return null;
    let notes: { error: unknown } | null = null;
    const renamed = await this.change(async () => {
      await this.platform.renameEntry(entry.path, to);
      // Before the document learns its new name, so whoever follows it there
      // finds its notes already waiting.
      notes = await this.withNotes(entry, (path) =>
        this.platform.renameEntry(path, notesPath(to))
      );
      const doc = this.doc;
      const moved = doc?.path ? movedPath(doc.path, entry.path, to) : null;
      if (doc && moved !== null) doc.path = moved;
    });
    if (renamed) this.reportNotes(notes);
    return renamed ? to : null;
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
    return true;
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
