import type { CloudFolder } from '$lib/core/cloud';
import type { FileMatches } from '$lib/core/search';
import type { FileEntry } from '$lib/core/tree';

/**
 * Everything the UI needs from the host. The app only talks to this
 * interface: `tauri.ts` implements it for the desktop shell and `memory.ts`
 * implements it in memory for tests and the browser preview.
 */
/** What a save dialog is for; decides the file-type filter it offers. */
export type FileKind = 'markdown' | 'html' | 'text' | 'docx';

export interface Platform {
  readonly kind: 'tauri' | 'memory';

  /** Each picker resolves to null when the user cancels. */
  pickFolder(): Promise<string | null>;
  pickFile(): Promise<string | null>;
  pickSavePath(
    suggestedName: string,
    folder: string | null,
    kind?: FileKind
  ): Promise<string | null>;
  confirm(message: string): Promise<boolean>;

  listTree(root: string): Promise<FileEntry[]>;
  /** Returns the file's text exactly as stored, including any BOM. */
  readTextFile(path: string): Promise<string>;
  writeTextFile(path: string, contents: string): Promise<void>;
  /** Whether a file is at `path`. A folder there does not count. */
  fileExists(path: string): Promise<boolean>;
  readBinaryFile(path: string): Promise<Uint8Array>;
  /** Writes a file that is not text, replacing what is there. */
  writeBinaryFile(path: string, bytes: Uint8Array): Promise<void>;
  /** Creates a folder, with any missing parents. An existing folder is left as it is. */
  createFolder(path: string): Promise<void>;
  /** Creates an empty file. Rejects when a file or folder is already there. */
  createFile(path: string): Promise<void>;
  /** Renames a file or folder. Rejects when the new name is taken. */
  renameEntry(from: string, to: string): Promise<void>;
  /** Moves a file or folder to the system trash, from where it can be restored. */
  trashEntry(path: string): Promise<void>;
  /**
   * Stores a file in `folder` (created if needed) without overwriting
   * anything; resolves to the path it ended up at.
   */
  saveAsset(folder: string, name: string, bytes: Uint8Array): Promise<string>;
  /** Finds `query` in every Markdown file under `root`. */
  searchFolder(root: string, query: string): Promise<FileMatches[]>;

  /** The iCloud Drive, Google Drive, Dropbox and OneDrive folders on this computer. */
  cloudFolders(): Promise<CloudFolder[]>;

  /** Opens the print dialog for the page (which can also save a PDF). */
  print(): Promise<void>;
  /** Puts formatted text on the clipboard, with a plain-text alternative. */
  copyRich(html: string, text: string): Promise<void>;

  /** Puts plain text on the clipboard. */
  copyText(text: string): Promise<void>;

  /** A URL the webview can load the local file at `path` from. */
  assetUrl(path: string): string;

  /** Small persistent key-value store for app settings. */
  readSetting(key: string): string | null;
  writeSetting(key: string, value: string): void;

  setTitle(title: string): Promise<void>;
  /** `handler` resolves to true when the window may close. */
  onBeforeClose(handler: () => Promise<boolean>): Promise<void>;
}
