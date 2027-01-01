import type { CloudFolder } from '$lib/core/cloud';
import type { NativeMenu } from '$lib/core/menu';
import type { FileMatches } from '$lib/core/search';
import type { FileEntry } from '$lib/core/tree';

/**
 * Everything the UI needs from the host. The app only talks to this
 * interface: `tauri.ts` implements it for the desktop shell and `memory.ts`
 * implements it in memory for tests and the browser preview.
 */
/** What a save dialog is for; decides the file-type filter it offers. */
export type FileKind = 'markdown' | 'html' | 'text' | 'docx';

/** An earlier version of a document. */
export interface DocVersion {
  /** When it was taken, in milliseconds since 1970; also what names it. */
  id: number;
  /** Its size in bytes. */
  size: number;
}

/** What the assistant answered. */
export interface AssistantReply {
  text: string;
  /** Names the conversation, to go on with it in the next question. */
  session: string | null;
}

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
  /**
   * Lists the files under `root` with one of `extensions` (lower case, no
   * dot), or every file when `extensions` is null. Hidden files are left out.
   */
  listFiles(root: string, extensions: string[] | null): Promise<FileEntry[]>;
  /** Shows a file in the system's file manager, without opening it. */
  revealEntry(path: string): Promise<void>;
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
  /**
   * Keeps the stored text of a document as a version of it, outside its
   * folder. The same text is not kept twice in a row, and versions made by
   * saves close together count as one, unless `kept` says this one must stay.
   */
  saveVersion(path: string, contents: string, kept: boolean): Promise<void>;
  /** The versions kept of a document, newest first. */
  listVersions(path: string): Promise<DocVersion[]>;
  readVersion(path: string, id: number): Promise<string>;
  /** Takes the versions of a document along to its new path. */
  moveVersions(from: string, to: string): Promise<void>;
  /** Deletes every version kept of a document. */
  clearVersions(path: string): Promise<void>;
  /** Where Claude Code is installed on this computer; null when it is not, or cannot be run here. */
  findAssistant(): Promise<string | null>;
  /**
   * Passes `prompt` to Claude Code, started in `folder`, and resolves to its
   * answer. It may read and change the files of that folder meanwhile.
   * `session` goes on with an earlier conversation.
   */
  askAssistant(folder: string, prompt: string, session: string | null): Promise<AssistantReply>;
  /** Stops the answer that is being waited for, which then fails. */
  stopAssistant(): Promise<void>;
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
  /**
   * Shows `menus` in the system's menu bar, where there is one, in place of
   * what was there. `onpick` is told the id of an item when it is chosen.
   */
  setMenu(menus: NativeMenu[], onpick: (id: string) => void): Promise<void>;
  /** `handler` resolves to true when the window may close. */
  onBeforeClose(handler: () => Promise<boolean>): Promise<void>;
}
