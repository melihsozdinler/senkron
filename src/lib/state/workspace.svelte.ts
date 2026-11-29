import {
  docName,
  isDirty,
  newDoc,
  openDoc,
  serializeDoc,
  windowTitle,
  type Doc
} from '$lib/core/document';
import { dirname, isInside } from '$lib/core/paths';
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

  /** Opens `path`, or asks the user to pick a file when no path is given. */
  async openFile(path?: string): Promise<void> {
    await this.run(async () => {
      if (path !== undefined && path === this.doc?.path) return;
      if (!(await this.confirmDiscard())) return;
      const target = path ?? (await this.platform.pickFile());
      if (target === null) return;
      await this.load(target);
    });
  }

  /** Reopens the file from the last session; a file that is gone is ignored. */
  async restoreFile(path: string): Promise<boolean> {
    try {
      await this.load(path);
      return true;
    } catch {
      return false;
    }
  }

  async newFile(): Promise<void> {
    await this.run(async () => {
      if (!(await this.confirmDiscard())) return;
      this.doc = newDoc();
      this.onDisk = null;
      this.conflict = false;
    });
  }

  /** Puts the document away, back to the start page. */
  async closeFile(): Promise<void> {
    await this.run(async () => {
      if (!(await this.confirmDiscard())) return;
      this.doc = null;
      this.onDisk = null;
      this.conflict = false;
    });
  }

  setText(text: string): void {
    if (this.doc) this.doc.text = text;
  }

  /** Resolves to true when the document is on disk afterwards. */
  async save(): Promise<boolean> {
    const doc = this.doc;
    if (!doc) return false;
    if (doc.path === null) return this.saveAs();
    if (!(await this.mayOverwrite(doc.path))) return false;
    return this.write(doc, doc.path);
  }

  /**
   * Saves without ever asking: when the file changed on disk in the meantime
   * the save is skipped and the conflict is left for the user to settle.
   */
  async autoSave(): Promise<boolean> {
    const doc = this.doc;
    if (!doc || doc.path === null || this.conflict) return false;
    if ((await this.diskChange(doc.path)) !== null) {
      this.conflict = true;
      return false;
    }
    return this.write(doc, doc.path);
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
    const contents = await this.diskChange(path);
    // The user may have moved on while the file was being read.
    if (contents === null || this.doc !== doc || doc.path !== path) return 'unchanged';
    if (isDirty(doc)) {
      this.conflict = true;
      return 'conflict';
    }
    this.doc = openDoc(path, contents);
    this.onDisk = contents;
    this.conflict = false;
    return 'reloaded';
  }

  /** The file's contents when they differ from what was last read or written, else null. */
  private async diskChange(path: string): Promise<string | null> {
    if (this.onDisk === null) return null;
    try {
      const contents = await this.platform.readTextFile(path);
      return contents === this.onDisk ? null : contents;
    } catch {
      // A file that is gone or unreadable is simply written again on save.
      return null;
    }
  }

  /** Asks before replacing a file that changed on disk since it was opened. */
  private async mayOverwrite(path: string): Promise<boolean> {
    if ((await this.diskChange(path)) === null) return true;
    this.conflict = true;
    return this.platform.confirm(t('confirm.overwrite'));
  }

  private async load(path: string): Promise<void> {
    const contents = await this.platform.readTextFile(path);
    this.doc = openDoc(path, contents);
    this.onDisk = contents;
    this.conflict = false;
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

  private async write(doc: Doc, path: string): Promise<boolean> {
    // Capture the text first: the user may keep typing while the write runs.
    const text = doc.text;
    const contents = serializeDoc(doc, text);
    try {
      await this.platform.writeTextFile(path, contents);
    } catch (error) {
      this.error = messageOf(error);
      return false;
    }
    doc.path = path;
    doc.savedText = text;
    doc.lossless = true;
    this.onDisk = contents;
    this.conflict = false;
    this.error = null;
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
