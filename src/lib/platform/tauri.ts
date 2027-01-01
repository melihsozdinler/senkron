import { convertFileSrc, invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { writeHtml, writeText } from '@tauri-apps/plugin-clipboard-manager';
import { ask } from '@tauri-apps/plugin-dialog';
import type { CloudFolder } from '$lib/core/cloud';
import { toBase64 } from '$lib/core/export/assets';
import type { NativeMenu } from '$lib/core/menu';
import type { FileMatches } from '$lib/core/search';
import type { FileEntry } from '$lib/core/tree';
import type { AssistantReply, DocVersion, FileKind, Platform } from './port';

/** Desktop implementation of `Platform`. Keep it free of logic. */
export class TauriPlatform implements Platform {
  readonly kind = 'tauri' as const;

  // The pickers run in the shell, which is how it learns which folders the
  // user has handed over; paths from anywhere else are refused there.
  async pickFolder(): Promise<string | null> {
    return invoke<string | null>('pick_folder');
  }

  async pickFile(): Promise<string | null> {
    return invoke<string | null>('pick_file');
  }

  async pickSavePath(
    suggestedName: string,
    folder: string | null,
    kind: FileKind = 'markdown'
  ): Promise<string | null> {
    return invoke<string | null>('pick_save_path', { name: suggestedName, folder, kind });
  }

  async confirm(message: string): Promise<boolean> {
    return ask(message, { title: 'Senkron', kind: 'warning' });
  }

  async listTree(root: string): Promise<FileEntry[]> {
    return invoke<FileEntry[]>('list_tree', { root });
  }

  async listFiles(root: string, extensions: string[] | null): Promise<FileEntry[]> {
    return invoke<FileEntry[]>('list_files', { root, extensions });
  }

  async revealEntry(path: string): Promise<void> {
    await invoke('reveal_entry', { path });
  }

  async readTextFile(path: string): Promise<string> {
    return invoke<string>('read_text_file', { path });
  }

  async writeTextFile(path: string, contents: string): Promise<void> {
    await invoke('write_text_file', { path, contents });
  }

  async fileExists(path: string): Promise<boolean> {
    return invoke<boolean>('file_exists', { path });
  }

  async readBinaryFile(path: string): Promise<Uint8Array> {
    return new Uint8Array(await invoke<ArrayBuffer>('read_binary_file', { path }));
  }

  async writeBinaryFile(path: string, bytes: Uint8Array): Promise<void> {
    await invoke('write_binary_file', { path, data: toBase64(bytes) });
  }

  async createFolder(path: string): Promise<void> {
    await invoke('create_folder', { path });
  }

  async createFile(path: string): Promise<void> {
    await invoke('create_file', { path });
  }

  async renameEntry(from: string, to: string): Promise<void> {
    await invoke('rename_entry', { from, to });
  }

  async trashEntry(path: string): Promise<void> {
    await invoke('trash_entry', { path });
  }

  async saveAsset(folder: string, name: string, bytes: Uint8Array): Promise<string> {
    return invoke<string>('save_asset', { dir: folder, name, data: toBase64(bytes) });
  }

  async saveVersion(path: string, contents: string, kept: boolean): Promise<void> {
    await invoke('history_save', { path, contents, kept });
  }

  async listVersions(path: string): Promise<DocVersion[]> {
    return invoke<DocVersion[]>('history_list', { path });
  }

  async readVersion(path: string, id: number): Promise<string> {
    return invoke<string>('history_read', { path, id });
  }

  async moveVersions(from: string, to: string): Promise<void> {
    await invoke('history_move', { from, to });
  }

  async clearVersions(path: string): Promise<void> {
    await invoke('history_clear', { path });
  }

  async findAssistant(): Promise<string | null> {
    return invoke<string | null>('assistant_find');
  }

  async askAssistant(
    folder: string,
    prompt: string,
    session: string | null
  ): Promise<AssistantReply> {
    return invoke<AssistantReply>('assistant_ask', { folder, prompt, session });
  }

  async stopAssistant(): Promise<void> {
    await invoke('assistant_stop');
  }

  async searchFolder(root: string, query: string): Promise<FileMatches[]> {
    return invoke<FileMatches[]>('search_folder', { root, query });
  }

  async cloudFolders(): Promise<CloudFolder[]> {
    return invoke<CloudFolder[]>('cloud_folders');
  }

  async print(): Promise<void> {
    await invoke('print_page');
  }

  async copyRich(html: string, text: string): Promise<void> {
    await writeHtml(html, text);
  }

  async copyText(text: string): Promise<void> {
    await writeText(text);
  }

  assetUrl(path: string): string {
    return convertFileSrc(path);
  }

  readSetting(key: string): string | null {
    return window.localStorage.getItem(key);
  }

  writeSetting(key: string, value: string): void {
    window.localStorage.setItem(key, value);
  }

  async setTitle(title: string): Promise<void> {
    await getCurrentWindow().setTitle(title);
  }

  /** Who hears about a chosen menu item; set once the shell is listened to. */
  private menuPick: ((id: string) => void) | null = null;

  async setMenu(menus: NativeMenu[], onpick: (id: string) => void): Promise<void> {
    const listening = this.menuPick !== null;
    this.menuPick = onpick;
    if (!listening) await listen<string>('senkron-menu', (event) => this.menuPick?.(event.payload));
    await invoke('set_menu', { menus });
  }

  async onBeforeClose(handler: () => Promise<boolean>): Promise<void> {
    await getCurrentWindow().onCloseRequested(async (event) => {
      if (!(await handler())) event.preventDefault();
    });
  }
}
