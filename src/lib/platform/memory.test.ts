import { describe, expect, it } from 'vitest';
import { MemoryPlatform } from './memory';

describe('MemoryPlatform', () => {
  it('reads, writes and records writes', async () => {
    const platform = new MemoryPlatform({ '/w/a.md': 'a' });
    expect(await platform.readTextFile('/w/a.md')).toBe('a');
    await platform.writeTextFile('/w/b.md', 'b');
    expect(await platform.readTextFile('/w/b.md')).toBe('b');
    expect(platform.writes).toEqual([{ path: '/w/b.md', contents: 'b' }]);
  });

  it('rejects reads of missing files', async () => {
    await expect(new MemoryPlatform().readTextFile('/nope.md')).rejects.toThrow('/nope.md');
  });

  it('fails exactly one operation when told to', async () => {
    const platform = new MemoryPlatform({ '/w/a.md': 'a' });
    platform.failNext = 'disk full';
    await expect(platform.writeTextFile('/w/a.md', 'x')).rejects.toThrow('disk full');
    expect(await platform.readTextFile('/w/a.md')).toBe('a');
  });

  it('lists a tree of its files', async () => {
    const platform = new MemoryPlatform({ '/w/a.md': '', '/w/n/b.md': '', '/x/c.md': '' });
    const tree = await platform.listTree('/w');
    expect(tree.map((entry) => entry.name)).toEqual(['n', 'a.md']);
  });

  it('answers pickers from its options and cancels by default', async () => {
    const empty = new MemoryPlatform();
    expect(await empty.pickFolder()).toBeNull();
    expect(await empty.pickFile()).toBeNull();
    expect(await empty.pickSavePath('n.md', null)).toBe('/n.md');

    const platform = new MemoryPlatform({}, { folder: '/w', file: '/w/a.md' });
    expect(await platform.pickFolder()).toBe('/w');
    expect(await platform.pickFile()).toBe('/w/a.md');
    expect(await platform.pickSavePath('n.md', null)).toBe('/w/n.md');
    expect(await platform.pickSavePath('n.md', '/w/sub')).toBe('/w/sub/n.md');

    platform.options.savePath = null;
    expect(await platform.pickSavePath('n.md', '/w')).toBeNull();
  });

  it('records confirmations and uses the configured answer', async () => {
    const yes = new MemoryPlatform();
    expect(await yes.confirm('sure?')).toBe(true);
    expect(yes.confirmations).toEqual(['sure?']);

    const no = new MemoryPlatform({}, { confirm: () => false });
    expect(await no.confirm('sure?')).toBe(false);
  });

  it('reads binary files, falling back to the text of a file', async () => {
    const platform = new MemoryPlatform({ '/w/a.md': 'hi' });
    platform.binaries.set('/w/p.png', new Uint8Array([1, 2]));
    expect(await platform.readBinaryFile('/w/p.png')).toEqual(new Uint8Array([1, 2]));
    expect(new TextDecoder().decode(await platform.readBinaryFile('/w/a.md'))).toBe('hi');
    await expect(platform.readBinaryFile('/w/none.png')).rejects.toThrow('/w/none.png');
    platform.failNext = 'denied';
    await expect(platform.readBinaryFile('/w/p.png')).rejects.toThrow('denied');
  });

  it('records printing, copying and save dialogs', async () => {
    const calls: string[] = [];
    const platform = new MemoryPlatform(
      {},
      { print: () => void calls.push('print'), copy: (html) => void calls.push(html) }
    );
    await platform.print();
    await platform.copyRich('<b>x</b>', 'x');
    expect(platform.printed).toBe(1);
    expect(platform.clipboard).toEqual({ html: '<b>x</b>', text: 'x' });
    expect(calls).toEqual(['print', '<b>x</b>']);

    const plain = new MemoryPlatform();
    await plain.print();
    await plain.copyRich('a', 'b');
    await plain.pickSavePath('n.html', '/w', 'html');
    await plain.pickSavePath('n.md', null);
    expect(plain.saveDialogs.map((d) => d.kind)).toEqual(['html', 'markdown']);
  });

  it('gives local files an asset URL', () => {
    expect(new MemoryPlatform().assetUrl('/w/a.png')).toBe('asset://localhost/w/a.png');
  });

  it('keeps settings in memory or in the given storage', () => {
    const plain = new MemoryPlatform();
    expect(plain.readSetting('k')).toBeNull();
    plain.writeSetting('k', 'v');
    expect(plain.readSetting('k')).toBe('v');

    const store = new Map<string, string>();
    const backed = new MemoryPlatform(
      {},
      { storage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v) } }
    );
    backed.writeSetting('k', 'v');
    expect(store.get('k')).toBe('v');
    expect(backed.readSetting('k')).toBe('v');
    expect(backed.settings.size).toBe(0);
  });

  it('stores the title and runs the close handler', async () => {
    const platform = new MemoryPlatform();
    await platform.setTitle('Hello');
    expect(platform.title).toBe('Hello');
    expect(await platform.requestClose()).toBe(true);
    await platform.onBeforeClose(async () => false);
    expect(await platform.requestClose()).toBe(false);
  });
});
