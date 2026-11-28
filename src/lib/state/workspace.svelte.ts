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

  readonly dirty = $derived(this.doc !== null && isDirty(this.doc));
  readonly title = $derived(windowTitle(this.doc));

  private readonly platform: Platform;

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
      this.doc = openDoc(target, await this.platform.readTextFile(target));
    });
  }

  /** Reopens the file from the last session; a file that is gone is ignored. */
  async restoreFile(path: string): Promise<boolean> {
    try {
      this.doc = openDoc(path, await this.platform.readTextFile(path));
      return true;
    } catch {
      return false;
    }
  }

  async newFile(): Promise<void> {
    await this.run(async () => {
      if (await this.confirmDiscard()) this.doc = newDoc();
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
    return this.write(doc, doc.path);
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
    try {
      await this.platform.writeTextFile(path, serializeDoc(doc, text));
    } catch (error) {
      this.error = messageOf(error);
      return false;
    }
    doc.path = path;
    doc.savedText = text;
    doc.lossless = true;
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
