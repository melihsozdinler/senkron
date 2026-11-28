import { joinPath } from '$lib/core/paths';
import { buildTree, type FileEntry } from '$lib/core/tree';
import type { FileKind, Platform } from './port';

export interface MemoryOptions {
  /** Folder returned by `pickFolder`. */
  folder?: string | null;
  /** File returned by `pickFile`. */
  file?: string | null;
  /** Overrides the default save location (`folder/suggestedName`). */
  savePath?: string | null;
  confirm?: (message: string) => boolean | Promise<boolean>;
  print?: () => void | Promise<void>;
  copy?: (html: string, text: string) => void | Promise<void>;
  /** Where settings are kept; defaults to memory only. */
  storage?: Pick<Storage, 'getItem' | 'setItem'>;
}

/** In-memory `Platform` used by tests and by the browser preview. */
export class MemoryPlatform implements Platform {
  readonly kind = 'memory' as const;
  readonly files = new Map<string, string>();
  readonly writes: { path: string; contents: string }[] = [];
  readonly confirmations: string[] = [];
  readonly settings = new Map<string, string>();
  readonly binaries = new Map<string, Uint8Array>();
  readonly saveDialogs: { suggestedName: string; folder: string | null; kind: FileKind }[] = [];
  printed = 0;
  clipboard: { html: string; text: string } | null = null;
  title = '';
  options: MemoryOptions;
  /** When set, the next read or write rejects with this message. */
  failNext: string | null = null;
  private closeHandler: (() => Promise<boolean>) | null = null;

  constructor(files: Record<string, string> = {}, options: MemoryOptions = {}) {
    for (const [path, contents] of Object.entries(files)) this.files.set(path, contents);
    this.options = options;
  }

  async pickFolder(): Promise<string | null> {
    return this.options.folder ?? null;
  }

  async pickFile(): Promise<string | null> {
    return this.options.file ?? null;
  }

  async pickSavePath(
    suggestedName: string,
    folder: string | null,
    kind: FileKind = 'markdown'
  ): Promise<string | null> {
    this.saveDialogs.push({ suggestedName, folder, kind });
    if (this.options.savePath !== undefined) return this.options.savePath;
    return joinPath(folder ?? this.options.folder ?? '/', suggestedName);
  }

  async confirm(message: string): Promise<boolean> {
    this.confirmations.push(message);
    return this.options.confirm ? this.options.confirm(message) : true;
  }

  async listTree(root: string): Promise<FileEntry[]> {
    return buildTree(root, this.files.keys());
  }

  async readTextFile(path: string): Promise<string> {
    this.throwIfFailing();
    const contents = this.files.get(path);
    if (contents === undefined) throw new Error(`${path}: No such file`);
    return contents;
  }

  async writeTextFile(path: string, contents: string): Promise<void> {
    this.throwIfFailing();
    this.files.set(path, contents);
    this.writes.push({ path, contents });
  }

  async readBinaryFile(path: string): Promise<Uint8Array> {
    this.throwIfFailing();
    const bytes = this.binaries.get(path);
    if (bytes) return bytes;
    const text = this.files.get(path);
    if (text === undefined) throw new Error(`${path}: No such file`);
    return new TextEncoder().encode(text);
  }

  async print(): Promise<void> {
    this.printed += 1;
    await this.options.print?.();
  }

  async copyRich(html: string, text: string): Promise<void> {
    this.clipboard = { html, text };
    await this.options.copy?.(html, text);
  }

  assetUrl(path: string): string {
    return `asset://localhost${path}`;
  }

  readSetting(key: string): string | null {
    if (this.options.storage) return this.options.storage.getItem(key);
    return this.settings.get(key) ?? null;
  }

  writeSetting(key: string, value: string): void {
    if (this.options.storage) this.options.storage.setItem(key, value);
    else this.settings.set(key, value);
  }

  async setTitle(title: string): Promise<void> {
    this.title = title;
    // In the browser preview the tab title stands in for the window title.
    if (typeof document !== 'undefined') document.title = title;
  }

  async onBeforeClose(handler: () => Promise<boolean>): Promise<void> {
    this.closeHandler = handler;
  }

  /** Simulates the user closing the window; resolves to whether it closed. */
  async requestClose(): Promise<boolean> {
    return this.closeHandler ? this.closeHandler() : true;
  }

  private throwIfFailing(): void {
    if (this.failNext === null) return;
    const message = this.failNext;
    this.failNext = null;
    throw new Error(message);
  }
}
