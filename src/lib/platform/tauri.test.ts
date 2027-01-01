// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  invoke: vi.fn(),
  convertFileSrc: vi.fn(),
  ask: vi.fn(),
  writeHtml: vi.fn(),
  writeText: vi.fn(),
  setTitle: vi.fn(),
  onCloseRequested: vi.fn(),
  listen: vi.fn()
}));

vi.mock('@tauri-apps/api/event', () => ({ listen: mocks.listen }));

vi.mock('@tauri-apps/api/core', () => ({
  invoke: mocks.invoke,
  convertFileSrc: mocks.convertFileSrc
}));
vi.mock('@tauri-apps/plugin-dialog', () => ({
  ask: mocks.ask
}));
vi.mock('@tauri-apps/plugin-clipboard-manager', () => ({
  writeHtml: mocks.writeHtml,
  writeText: mocks.writeText
}));
vi.mock('@tauri-apps/api/window', () => ({
  getCurrentWindow: () => ({
    setTitle: mocks.setTitle,
    onCloseRequested: mocks.onCloseRequested
  })
}));

import { TauriPlatform } from './tauri';

describe('TauriPlatform', () => {
  const platform = new TauriPlatform();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('asks the shell to show the folder and file pickers', async () => {
    mocks.invoke.mockResolvedValueOnce('/w').mockResolvedValueOnce('/w/a.md');
    expect(await platform.pickFolder()).toBe('/w');
    expect(mocks.invoke).toHaveBeenLastCalledWith('pick_folder');
    expect(await platform.pickFile()).toBe('/w/a.md');
    expect(mocks.invoke).toHaveBeenLastCalledWith('pick_file');
  });

  it('suggests a name and folder for saving', async () => {
    mocks.invoke.mockResolvedValue(null);
    expect(await platform.pickSavePath('n.md', '/w')).toBeNull();
    expect(mocks.invoke).toHaveBeenLastCalledWith('pick_save_path', {
      name: 'n.md',
      folder: '/w',
      kind: 'markdown'
    });
    await platform.pickSavePath('n.md', null);
    expect(mocks.invoke.mock.lastCall?.[1]).toMatchObject({ folder: null });
  });

  it('asks for confirmation', async () => {
    mocks.ask.mockResolvedValue(false);
    expect(await platform.confirm('Discard?')).toBe(false);
    expect(mocks.ask).toHaveBeenCalledWith('Discard?', { title: 'Senkron', kind: 'warning' });
  });

  it('forwards file operations to the Rust commands', async () => {
    mocks.invoke
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce('text')
      .mockResolvedValueOnce(null);
    expect(await platform.listTree('/w')).toEqual([]);
    expect(mocks.invoke).toHaveBeenLastCalledWith('list_tree', { root: '/w' });
    expect(await platform.readTextFile('/w/a.md')).toBe('text');
    expect(mocks.invoke).toHaveBeenLastCalledWith('read_text_file', { path: '/w/a.md' });
    await platform.writeTextFile('/w/a.md', 'new');
    expect(mocks.invoke).toHaveBeenLastCalledWith('write_text_file', {
      path: '/w/a.md',
      contents: 'new'
    });
  });

  it('names the kind of file being saved', async () => {
    mocks.invoke.mockResolvedValue('/w/n.html');
    expect(await platform.pickSavePath('n.html', '/w', 'html')).toBe('/w/n.html');
    expect(mocks.invoke.mock.lastCall?.[1]).toMatchObject({ kind: 'html' });
    await platform.pickSavePath('n.txt', '/w', 'text');
    expect(mocks.invoke.mock.lastCall?.[1]).toMatchObject({ kind: 'text' });
  });

  it('reads binary files, prints and copies through the shell', async () => {
    mocks.invoke
      .mockResolvedValueOnce(new Uint8Array([1, 2, 3]).buffer)
      .mockResolvedValueOnce(null);
    expect(await platform.readBinaryFile('/w/a.png')).toEqual(new Uint8Array([1, 2, 3]));
    expect(mocks.invoke).toHaveBeenLastCalledWith('read_binary_file', { path: '/w/a.png' });
    await platform.print();
    expect(mocks.invoke).toHaveBeenLastCalledWith('print_page');
    await platform.copyRich('<b>x</b>', 'x');
    expect(mocks.writeHtml).toHaveBeenCalledWith('<b>x</b>', 'x');
    await platform.copyText('# A');
    expect(mocks.writeText).toHaveBeenCalledWith('# A');
  });

  it('stores assets and searches through the shell', async () => {
    mocks.invoke.mockResolvedValueOnce('/w/assets/p.png').mockResolvedValueOnce([]);
    expect(await platform.saveAsset('/w/assets', 'p.png', new Uint8Array([1, 2, 3]))).toBe(
      '/w/assets/p.png'
    );
    expect(mocks.invoke).toHaveBeenLastCalledWith('save_asset', {
      dir: '/w/assets',
      name: 'p.png',
      data: 'AQID'
    });
    expect(await platform.searchFolder('/w', 'needle')).toEqual([]);
    expect(mocks.invoke).toHaveBeenLastCalledWith('search_folder', { root: '/w', query: 'needle' });
    await platform.createFolder('/w/new');
    expect(mocks.invoke).toHaveBeenLastCalledWith('create_folder', { path: '/w/new' });
    await platform.writeBinaryFile('/w/out.docx', new Uint8Array([1, 2, 3]));
    expect(mocks.invoke).toHaveBeenLastCalledWith('write_binary_file', {
      path: '/w/out.docx',
      data: 'AQID'
    });
    mocks.invoke.mockResolvedValueOnce(true);
    expect(await platform.fileExists('/w/a.md')).toBe(true);
    expect(mocks.invoke).toHaveBeenLastCalledWith('file_exists', { path: '/w/a.md' });
    await platform.saveVersion('/w/a.md', 'text', true);
    expect(mocks.invoke).toHaveBeenLastCalledWith('history_save', {
      path: '/w/a.md',
      contents: 'text',
      kept: true
    });
    mocks.invoke.mockResolvedValueOnce([{ id: 5, size: 4 }]);
    expect(await platform.listVersions('/w/a.md')).toEqual([{ id: 5, size: 4 }]);
    expect(mocks.invoke).toHaveBeenLastCalledWith('history_list', { path: '/w/a.md' });
    mocks.invoke.mockResolvedValueOnce('text');
    expect(await platform.readVersion('/w/a.md', 5)).toBe('text');
    expect(mocks.invoke).toHaveBeenLastCalledWith('history_read', { path: '/w/a.md', id: 5 });
    await platform.moveVersions('/w/a.md', '/w/b.md');
    expect(mocks.invoke).toHaveBeenLastCalledWith('history_move', {
      from: '/w/a.md',
      to: '/w/b.md'
    });
    await platform.clearVersions('/w/a.md');
    expect(mocks.invoke).toHaveBeenLastCalledWith('history_clear', { path: '/w/a.md' });
    await platform.createFile('/w/new.md');
    expect(mocks.invoke).toHaveBeenLastCalledWith('create_file', { path: '/w/new.md' });
    mocks.invoke.mockResolvedValueOnce('/usr/local/bin/claude');
    expect(await platform.findAssistant()).toBe('/usr/local/bin/claude');
    expect(mocks.invoke).toHaveBeenLastCalledWith('assistant_find');
    mocks.invoke.mockResolvedValueOnce({ text: 'Done', session: 'abc' });
    expect(await platform.askAssistant('/w', 'Fix it', null)).toEqual({
      text: 'Done',
      session: 'abc'
    });
    expect(mocks.invoke).toHaveBeenLastCalledWith('assistant_ask', {
      folder: '/w',
      prompt: 'Fix it',
      session: null
    });
    await platform.stopAssistant();
    expect(mocks.invoke).toHaveBeenLastCalledWith('assistant_stop');
    await platform.renameEntry('/w/a.md', '/w/b.md');
    expect(mocks.invoke).toHaveBeenLastCalledWith('rename_entry', {
      from: '/w/a.md',
      to: '/w/b.md'
    });
    await platform.trashEntry('/w/b.md');
    expect(mocks.invoke).toHaveBeenLastCalledWith('trash_entry', { path: '/w/b.md' });
    mocks.invoke.mockResolvedValueOnce([]);
    expect(await platform.listFiles('/w', ['png'])).toEqual([]);
    expect(mocks.invoke).toHaveBeenLastCalledWith('list_files', {
      root: '/w',
      extensions: ['png']
    });
    await platform.revealEntry('/w/a.png');
    expect(mocks.invoke).toHaveBeenLastCalledWith('reveal_entry', { path: '/w/a.png' });
    mocks.invoke.mockResolvedValueOnce([]);
    expect(await platform.cloudFolders()).toEqual([]);
    expect(mocks.invoke).toHaveBeenLastCalledWith('cloud_folders');
  });

  it('converts file paths to asset URLs', () => {
    mocks.convertFileSrc.mockReturnValue('asset://localhost/w/a.png');
    expect(platform.assetUrl('/w/a.png')).toBe('asset://localhost/w/a.png');
    expect(mocks.convertFileSrc).toHaveBeenCalledWith('/w/a.png');
  });

  it('keeps settings in the webview storage', () => {
    platform.writeSetting('senkron.test', 'value');
    expect(window.localStorage.getItem('senkron.test')).toBe('value');
    expect(platform.readSetting('senkron.test')).toBe('value');
    expect(platform.readSetting('senkron.missing')).toBeNull();
  });

  it('sets the window title', async () => {
    await platform.setTitle('note.md — Senkron');
    expect(mocks.setTitle).toHaveBeenCalledWith('note.md — Senkron');
  });

  it('shows the menus and passes on what is chosen, to the latest listener', async () => {
    const menus = [{ id: 'file' as const, title: 'File', items: [] }];
    const first = vi.fn();
    const second = vi.fn();
    await platform.setMenu(menus, first);
    expect(mocks.invoke).toHaveBeenLastCalledWith('set_menu', { menus });
    await platform.setMenu([], second);
    expect(mocks.invoke).toHaveBeenLastCalledWith('set_menu', { menus: [] });
    expect(mocks.listen).toHaveBeenCalledOnce();
    const [event, listener] = mocks.listen.mock.calls[0];
    expect(event).toBe('senkron-menu');
    listener({ payload: 'save' });
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledWith('save');
  });

  it('blocks the window from closing only when the handler refuses', async () => {
    let allow = false;
    await platform.onBeforeClose(async () => allow);
    const listener = mocks.onCloseRequested.mock.calls[0][0];

    const refused = { preventDefault: vi.fn() };
    await listener(refused);
    expect(refused.preventDefault).toHaveBeenCalledOnce();

    allow = true;
    const allowed = { preventDefault: vi.fn() };
    await listener(allowed);
    expect(allowed.preventDefault).not.toHaveBeenCalled();
  });
});
