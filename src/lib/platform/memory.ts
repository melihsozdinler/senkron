import type { CloudFolder } from '$lib/core/cloud';
import { imageMimeType } from '$lib/core/export/assets';
import { extensionOf, mediaMimeType } from '$lib/core/media';
import { basename, isInside, isMarkdownPath, joinPath, movedPath } from '$lib/core/paths';
import { searchText, type FileMatches } from '$lib/core/search';
import { buildTree, type FileEntry } from '$lib/core/tree';
import type { NativeMenu } from '$lib/core/menu';
import type { AssistantReply, DocVersion, FileKind, Platform } from './port';

/** Saves closer together than this count as one version, as in the desktop shell. */
export const VERSION_WINDOW_MS = 5 * 60 * 1000;
export const MAX_VERSIONS = 60;

export interface MemoryOptions {
  /** Folder returned by `pickFolder`. */
  folder?: string | null;
  /** File returned by `pickFile`. */
  file?: string | null;
  /** Overrides the default save location (`folder/suggestedName`). */
  savePath?: string | null;
  confirm?: (message: string) => boolean | Promise<boolean>;
  print?: () => void | Promise<void>;
  copy?: (html: string | null, text: string) => void | Promise<void>;
  /** Cloud storage folders to report. */
  cloud?: CloudFolder[];
  /** The clock versions are stamped by; defaults to the real one. */
  now?: () => number;
  /** Stands in for Claude Code; without it there is no assistant. */
  assistant?: AssistantStandIn;
  /** Where settings are kept; defaults to memory only. */
  storage?: Pick<Storage, 'getItem' | 'setItem'>;
}

/** Answers for the assistant; it may change `platform.files` the way the real one changes files. */
export type AssistantStandIn = (
  request: { folder: string; prompt: string; session: string | null },
  platform: MemoryPlatform
) => AssistantReply | Promise<AssistantReply>;

/** In-memory `Platform` used by tests and by the browser preview. */
export class MemoryPlatform implements Platform {
  readonly kind = 'memory' as const;
  readonly files = new Map<string, string>();
  readonly writes: { path: string; contents: string }[] = [];
  readonly confirmations: string[] = [];
  readonly settings = new Map<string, string>();
  readonly binaries = new Map<string, Uint8Array>();
  readonly folders = new Set<string>();
  /** Stands in for Claude Code; null means it is not installed. */
  assistant: AssistantStandIn | null;
  /** Fails the answer being waited for, when one is. */
  private stopAnswer: (() => void) | null = null;
  /** The versions kept of each document, oldest first. */
  readonly versions = new Map<string, { id: number; contents: string; kept: boolean }[]>();
  /** What was moved to the trash, in order. */
  readonly trashed: string[] = [];
  /** What was shown in the file manager, in order. */
  readonly revealed: string[] = [];
  readonly saveDialogs: { suggestedName: string; folder: string | null; kind: FileKind }[] = [];
  printed = 0;
  /** What was copied last; `html` is null for plain text. */
  clipboard: { html: string | null; text: string } | null = null;
  title = '';
  options: MemoryOptions;
  /** When set, the next read or write rejects with this message. */
  failNext: string | null = null;
  private readonly objectUrls = new Map<string, string>();
  private closeHandler: (() => Promise<boolean>) | null = null;

  constructor(files: Record<string, string> = {}, options: MemoryOptions = {}) {
    for (const [path, contents] of Object.entries(files)) this.files.set(path, contents);
    this.options = options;
    this.assistant = options.assistant ?? null;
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

  async cloudFolders(): Promise<CloudFolder[]> {
    return this.options.cloud ?? [];
  }

  async listTree(root: string): Promise<FileEntry[]> {
    return buildTree(root, this.files.keys(), this.emptyFolders());
  }

  async listFiles(root: string, extensions: string[] | null): Promise<FileEntry[]> {
    const stored = [...this.files.keys(), ...this.binaries.keys()];
    return buildTree(
      root,
      stored,
      this.emptyFolders(),
      (path) => extensions === null || extensions.includes(extensionOf(path))
    );
  }

  private emptyFolders(): string[] {
    const stored = [...this.files.keys(), ...this.binaries.keys()];
    return [...this.folders].filter((folder) => !stored.some((path) => isInside(folder, path)));
  }

  async revealEntry(path: string): Promise<void> {
    this.throwIfFailing();
    this.revealed.push(path);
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

  async fileExists(path: string): Promise<boolean> {
    this.throwIfFailing();
    return this.files.has(path) || this.binaries.has(path);
  }

  async createFolder(path: string): Promise<void> {
    this.throwIfFailing();
    this.folders.add(path);
  }

  async createFile(path: string): Promise<void> {
    this.throwIfFailing();
    if (this.exists(path)) throw new Error(`${path} already exists`);
    this.files.set(path, '');
  }

  async renameEntry(from: string, to: string): Promise<void> {
    this.throwIfFailing();
    if (!this.exists(from)) throw new Error(`${from}: No such file`);
    if (this.exists(to)) throw new Error(`${to} already exists`);
    const move = <T>(map: Map<string, T>) => {
      for (const [path, value] of [...map]) {
        const moved = movedPath(path, from, to);
        if (moved === null) continue;
        map.delete(path);
        map.set(moved, value);
      }
    };
    move(this.files);
    move(this.binaries);
    for (const folder of [...this.folders]) {
      const moved = movedPath(folder, from, to);
      if (moved === null) continue;
      this.folders.delete(folder);
      this.folders.add(moved);
    }
  }

  async trashEntry(path: string): Promise<void> {
    this.throwIfFailing();
    if (!this.exists(path)) throw new Error(`${path}: No such file`);
    for (const stored of [this.files, this.binaries, this.folders]) {
      for (const key of [...stored.keys()]) if (isInside(path, key)) stored.delete(key);
    }
    this.trashed.push(path);
  }

  /** Whether a file or folder is at `path`. */
  private exists(path: string): boolean {
    const known = [...this.files.keys(), ...this.binaries.keys(), ...this.folders];
    return known.some((key) => isInside(path, key));
  }

  async readBinaryFile(path: string): Promise<Uint8Array> {
    this.throwIfFailing();
    const bytes = this.binaries.get(path);
    if (bytes) return bytes;
    const text = this.files.get(path);
    if (text === undefined) throw new Error(`${path}: No such file`);
    return new TextEncoder().encode(text);
  }

  async writeBinaryFile(path: string, bytes: Uint8Array): Promise<void> {
    this.throwIfFailing();
    this.files.delete(path);
    this.binaries.set(path, bytes);
  }

  async saveAsset(folder: string, name: string, bytes: Uint8Array): Promise<string> {
    this.throwIfFailing();
    const dot = name.lastIndexOf('.');
    const [stem, extension] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ''];
    let path = joinPath(folder, name);
    for (let attempt = 2; this.binaries.has(path) || this.files.has(path); attempt++) {
      path = joinPath(folder, `${stem}-${attempt}${extension}`);
    }
    this.binaries.set(path, bytes);
    return path;
  }

  async saveVersion(path: string, contents: string, kept: boolean): Promise<void> {
    const list = this.versions.get(path) ?? [];
    const newest = list[list.length - 1];
    if (newest?.contents === contents) {
      // The same text again; asked to stay, it is no longer one a later save may replace.
      if (kept) newest.kept = true;
      return;
    }
    const now = (this.options.now ?? Date.now)();
    const sameWindow =
      newest !== undefined &&
      Math.floor(newest.id / VERSION_WINDOW_MS) === Math.floor(now / VERSION_WINDOW_MS);
    if (!kept && newest && !newest.kept && sameWindow) list.pop();
    // Never earlier than the newest, whatever the clock says.
    list.push({ id: newest ? Math.max(now, newest.id + 1) : now, contents, kept });
    this.versions.set(path, list.slice(-MAX_VERSIONS));
  }

  async listVersions(path: string): Promise<DocVersion[]> {
    this.throwIfFailing();
    const list = this.versions.get(path) ?? [];
    return list
      .map(({ id, contents }) => ({ id, size: new TextEncoder().encode(contents).length }))
      .reverse();
  }

  async readVersion(path: string, id: number): Promise<string> {
    this.throwIfFailing();
    const version = this.versions.get(path)?.find((item) => item.id === id);
    if (!version) throw new Error(`${path}: No such version`);
    return version.contents;
  }

  async moveVersions(from: string, to: string): Promise<void> {
    const list = this.versions.get(from);
    if (!list || from === to) return;
    this.versions.delete(from);
    const merged = [...(this.versions.get(to) ?? []), ...list].sort((a, b) => a.id - b.id);
    this.versions.set(to, merged);
  }

  async clearVersions(path: string): Promise<void> {
    this.throwIfFailing();
    this.versions.delete(path);
  }

  async findAssistant(): Promise<string | null> {
    return this.assistant === null ? null : '/usr/local/bin/claude';
  }

  async askAssistant(
    folder: string,
    prompt: string,
    session: string | null
  ): Promise<AssistantReply> {
    const answer = this.assistant;
    if (answer === null) throw new Error('Claude Code is not installed on this computer');
    const stopped = new Promise<never>((_, reject) => {
      this.stopAnswer = () => reject(new Error('Stopped'));
    });
    try {
      return await Promise.race([
        stopped,
        Promise.resolve().then(() => answer({ folder, prompt, session }, this))
      ]);
    } finally {
      this.stopAnswer = null;
    }
  }

  async stopAssistant(): Promise<void> {
    this.stopAnswer?.();
  }

  async searchFolder(root: string, query: string): Promise<FileMatches[]> {
    this.throwIfFailing();
    const results: FileMatches[] = [];
    for (const [path, text] of [...this.files].sort(([a], [b]) => a.localeCompare(b))) {
      if (!isInside(root, path) || !isMarkdownPath(path)) continue;
      const matches = searchText(text, query);
      if (matches.length > 0) results.push({ path, name: basename(path), matches });
    }
    return results;
  }

  async print(): Promise<void> {
    this.printed += 1;
    await this.options.print?.();
  }

  async copyRich(html: string, text: string): Promise<void> {
    this.clipboard = { html, text };
    await this.options.copy?.(html, text);
  }

  async copyText(text: string): Promise<void> {
    this.throwIfFailing();
    this.clipboard = { html: null, text };
    await this.options.copy?.(null, text);
  }

  assetUrl(path: string): string {
    // In a browser, stored images can be shown through an object URL.
    const bytes = this.binaries.get(path);
    if (bytes && typeof URL.createObjectURL === 'function') {
      let url = this.objectUrls.get(path);
      if (!url) {
        // Without a type the browser will not draw an SVG.
        const type = imageMimeType(path) ?? mediaMimeType(path) ?? '';
        url = URL.createObjectURL(new Blob([bytes as BlobPart], { type }));
        this.objectUrls.set(path, url);
      }
      return url;
    }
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

  /** What the menu bar would show, had this platform one. */
  menus: NativeMenu[] = [];
  private menuPick: ((id: string) => void) | null = null;

  async setMenu(menus: NativeMenu[], onpick: (id: string) => void): Promise<void> {
    this.menus = menus;
    this.menuPick = onpick;
  }

  /** Simulates the user choosing an item from the menu bar. */
  chooseMenu(id: string): void {
    this.menuPick?.(id);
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
