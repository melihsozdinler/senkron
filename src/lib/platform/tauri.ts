import { convertFileSrc, invoke } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { writeHtml, writeText } from '@tauri-apps/plugin-clipboard-manager';
import { ask, open, save } from '@tauri-apps/plugin-dialog';
import type { CloudFolder } from '$lib/core/cloud';
import { toBase64 } from '$lib/core/export/assets';
import { joinPath } from '$lib/core/paths';
import type { FileMatches } from '$lib/core/search';
import type { FileEntry } from '$lib/core/tree';
import type { FileKind, Platform } from './port';

const MARKDOWN_FILTER = [{ name: 'Markdown', extensions: ['md', 'markdown', 'mdx', 'mdown'] }];
const SAVE_FILTERS: Record<FileKind, { name: string; extensions: string[] }[]> = {
  markdown: MARKDOWN_FILTER,
  html: [{ name: 'HTML', extensions: ['html'] }],
  text: [{ name: 'Plain text', extensions: ['txt'] }]
};

/** Desktop implementation of `Platform`. Keep it free of logic. */
export class TauriPlatform implements Platform {
  readonly kind = 'tauri' as const;

  async pickFolder(): Promise<string | null> {
    return open({ directory: true, multiple: false });
  }

  async pickFile(): Promise<string | null> {
    return open({ multiple: false, filters: MARKDOWN_FILTER });
  }

  async pickSavePath(
    suggestedName: string,
    folder: string | null,
    kind: FileKind = 'markdown'
  ): Promise<string | null> {
    return save({
      defaultPath: folder ? joinPath(folder, suggestedName) : suggestedName,
      filters: SAVE_FILTERS[kind]
    });
  }

  async confirm(message: string): Promise<boolean> {
    return ask(message, { title: 'Senkron', kind: 'warning' });
  }

  async listTree(root: string): Promise<FileEntry[]> {
    return invoke<FileEntry[]>('list_tree', { root });
  }

  async readTextFile(path: string): Promise<string> {
    return invoke<string>('read_text_file', { path });
  }

  async writeTextFile(path: string, contents: string): Promise<void> {
    await invoke('write_text_file', { path, contents });
  }

  async readBinaryFile(path: string): Promise<Uint8Array> {
    return new Uint8Array(await invoke<ArrayBuffer>('read_binary_file', { path }));
  }

  async createFolder(path: string): Promise<void> {
    await invoke('create_folder', { path });
  }

  async saveAsset(folder: string, name: string, bytes: Uint8Array): Promise<string> {
    return invoke<string>('save_asset', { dir: folder, name, data: toBase64(bytes) });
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

  async onBeforeClose(handler: () => Promise<boolean>): Promise<void> {
    await getCurrentWindow().onCloseRequested(async (event) => {
      if (!(await handler())) event.preventDefault();
    });
  }
}
