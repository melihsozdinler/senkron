import type { FileEntry } from '$lib/core/tree';

/**
 * Everything the UI needs from the host. The app only talks to this
 * interface: `tauri.ts` implements it for the desktop shell and `memory.ts`
 * implements it in memory for tests and the browser preview.
 */
export interface Platform {
  readonly kind: 'tauri' | 'memory';

  /** Each picker resolves to null when the user cancels. */
  pickFolder(): Promise<string | null>;
  pickFile(): Promise<string | null>;
  pickSavePath(suggestedName: string, folder: string | null): Promise<string | null>;
  confirm(message: string): Promise<boolean>;

  listTree(root: string): Promise<FileEntry[]>;
  /** Returns the file's text exactly as stored, including any BOM. */
  readTextFile(path: string): Promise<string>;
  writeTextFile(path: string, contents: string): Promise<void>;

  /** A URL the webview can load the local file at `path` from. */
  assetUrl(path: string): string;

  /** Small persistent key-value store for app settings. */
  readSetting(key: string): string | null;
  writeSetting(key: string, value: string): void;

  setTitle(title: string): Promise<void>;
  /** `handler` resolves to true when the window may close. */
  onBeforeClose(handler: () => Promise<boolean>): Promise<void>;
}
