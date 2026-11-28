import { convertFileSrc, invoke } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { ask, open, save } from '@tauri-apps/plugin-dialog';
import { joinPath } from '$lib/core/paths';
import type { FileEntry } from '$lib/core/tree';
import type { Platform } from './port';

const MARKDOWN_FILTER = [{ name: 'Markdown', extensions: ['md', 'markdown', 'mdx', 'mdown'] }];

/** Desktop implementation of `Platform`. Keep it free of logic. */
export class TauriPlatform implements Platform {
  readonly kind = 'tauri' as const;

  async pickFolder(): Promise<string | null> {
    return open({ directory: true, multiple: false });
  }

  async pickFile(): Promise<string | null> {
    return open({ multiple: false, filters: MARKDOWN_FILTER });
  }

  async pickSavePath(suggestedName: string, folder: string | null): Promise<string | null> {
    return save({
      defaultPath: folder ? joinPath(folder, suggestedName) : suggestedName,
      filters: MARKDOWN_FILTER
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
