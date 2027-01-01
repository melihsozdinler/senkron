import { describe, expect, it } from 'vitest';
import { MemoryPlatform, MAX_VERSIONS } from './memory';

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

  it('lists other files by extension, or all of them', async () => {
    const platform = new MemoryPlatform({ '/w/a.md': '', '/w/n/b.txt': '', '/w/.hidden.png': '' });
    platform.binaries.set('/w/n/Cat.PNG', new Uint8Array([1]));
    platform.folders.add('/w/empty');
    const media = await platform.listFiles('/w', ['png']);
    expect(media.map((entry) => entry.name)).toEqual(['empty', 'n']);
    expect(media[1].children?.map((entry) => entry.name)).toEqual(['Cat.PNG']);
    const all = await platform.listFiles('/w', null);
    expect(all.map((entry) => entry.name)).toEqual(['empty', 'n', 'a.md']);
    expect(all[1].children?.map((entry) => entry.name)).toEqual(['b.txt', 'Cat.PNG']);
  });

  it('remembers what was shown in the file manager', async () => {
    const platform = new MemoryPlatform();
    await platform.revealEntry('/w/a.png');
    expect(platform.revealed).toEqual(['/w/a.png']);
    platform.failNext = 'no file manager';
    await expect(platform.revealEntry('/w/a.png')).rejects.toThrow('no file manager');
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
      {
        print: () => void calls.push('print'),
        copy: (html, text) => void calls.push(html ?? `plain:${text}`)
      }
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

  it('stores assets without overwriting', async () => {
    const platform = new MemoryPlatform({ '/w/assets/notes.md': '' });
    expect(await platform.saveAsset('/w/assets', 'p.png', new Uint8Array([1]))).toBe(
      '/w/assets/p.png'
    );
    expect(await platform.saveAsset('/w/assets', 'p.png', new Uint8Array([2]))).toBe(
      '/w/assets/p-2.png'
    );
    expect(await platform.saveAsset('/w/assets', 'p.png', new Uint8Array([3]))).toBe(
      '/w/assets/p-3.png'
    );
    expect(await platform.saveAsset('/w/assets', 'notes.md', new Uint8Array([4]))).toBe(
      '/w/assets/notes-2.md'
    );
    expect(await platform.saveAsset('/w/assets', 'raw', new Uint8Array([5]))).toBe('/w/assets/raw');
    expect(platform.binaries.get('/w/assets/p-2.png')).toEqual(new Uint8Array([2]));
    platform.failNext = 'disk full';
    await expect(platform.saveAsset('/w', 'x.png', new Uint8Array())).rejects.toThrow('disk full');
  });

  it('searches the Markdown files of a folder', async () => {
    const platform = new MemoryPlatform({
      '/w/b.md': 'find me\nnot this',
      '/w/a/a.md': 'nothing',
      '/w/n/c.md': 'please FIND ME',
      '/w/x.txt': 'find me',
      '/other/d.md': 'find me'
    });
    const results = await platform.searchFolder('/w', 'find me');
    expect(results.map((file) => [file.name, file.matches.length])).toEqual([
      ['b.md', 1],
      ['c.md', 1]
    ]);
    expect(await platform.searchFolder('/w', '')).toEqual([]);
  });

  it('shows stored images through an object URL where the browser allows', async () => {
    const platform = new MemoryPlatform();
    await platform.saveAsset('/w/assets', 'p.png', new Uint8Array([1]));
    const original = URL.createObjectURL;
    const types: string[] = [];
    URL.createObjectURL = (blob) => {
      types.push((blob as Blob).type);
      return 'blob:stored';
    };
    try {
      expect(platform.assetUrl('/w/assets/p.png')).toBe('blob:stored');
      expect(types).toEqual(['image/png']);
      URL.createObjectURL = () => 'blob:other';
      expect(platform.assetUrl('/w/assets/p.png')).toBe('blob:stored');
    } finally {
      URL.createObjectURL = original;
    }
  });

  it('gives local files an asset URL', () => {
    expect(new MemoryPlatform().assetUrl('/w/a.png')).toBe('asset://localhost/w/a.png');
  });

  it('copies plain text', async () => {
    const calls: string[] = [];
    const platform = new MemoryPlatform(
      {},
      { copy: (html, text) => void calls.push(`${html}|${text}`) }
    );
    await platform.copyText('# A');
    expect(platform.clipboard).toEqual({ html: null, text: '# A' });
    expect(calls).toEqual(['null|# A']);
    await new MemoryPlatform().copyText('x');
  });

  it('records created folders', async () => {
    const platform = new MemoryPlatform();
    await platform.createFolder('/w/new');
    expect([...platform.folders]).toEqual(['/w/new']);
    expect(await platform.listTree('/w/new')).toEqual([]);
    platform.failNext = 'denied';
    await expect(platform.createFolder('/x')).rejects.toThrow('denied');
  });

  it('shows a new folder until something other than Markdown is in it', async () => {
    const platform = new MemoryPlatform({ '/w/a.md': '' });
    await platform.createFolder('/w/new');
    await platform.createFolder('/w/assets');
    await platform.saveAsset('/w/assets', 'p.png', new Uint8Array(1));
    expect((await platform.listTree('/w')).map((entry) => entry.name)).toEqual(['new', 'a.md']);
  });

  it('writes files that are not text', async () => {
    const platform = new MemoryPlatform({ '/w/out.docx': 'old text' });
    await platform.writeBinaryFile('/w/out.docx', new Uint8Array([1, 2]));
    expect(await platform.readBinaryFile('/w/out.docx')).toEqual(new Uint8Array([1, 2]));
    expect(platform.files.has('/w/out.docx')).toBe(false);
    platform.failNext = 'disk full';
    await expect(platform.writeBinaryFile('/w/x.docx', new Uint8Array())).rejects.toThrow(
      'disk full'
    );
  });

  it('tells whether a file is there', async () => {
    const platform = new MemoryPlatform({ '/w/a.md': 'a' });
    await platform.saveAsset('/w/assets', 'p.png', new Uint8Array(2));
    await platform.createFolder('/w/notes');
    expect(await platform.fileExists('/w/a.md')).toBe(true);
    expect(await platform.fileExists('/w/assets/p.png')).toBe(true);
    expect(await platform.fileExists('/w/notes')).toBe(false);
    expect(await platform.fileExists('/w/b.md')).toBe(false);
    platform.failNext = 'denied';
    await expect(platform.fileExists('/w/a.md')).rejects.toThrow('denied');
  });

  it('creates an empty file unless the name is taken', async () => {
    const platform = new MemoryPlatform({ '/w/a.md': 'a' });
    await platform.createFile('/w/new.md');
    expect(platform.files.get('/w/new.md')).toBe('');
    await expect(platform.createFile('/w/a.md')).rejects.toThrow('/w/a.md already exists');
    await platform.createFolder('/w/notes');
    await expect(platform.createFile('/w/notes')).rejects.toThrow('already exists');
    expect(platform.files.get('/w/a.md')).toBe('a');
    platform.failNext = 'denied';
    await expect(platform.createFile('/w/x.md')).rejects.toThrow('denied');
  });

  it('renames a file, or a folder with everything in it', async () => {
    const platform = new MemoryPlatform({ '/w/a.md': 'a', '/w/n/b.md': 'b', '/w/n-old/c.md': 'c' });
    await platform.saveAsset('/w/n/assets', 'p.png', new Uint8Array(2));
    await platform.createFolder('/w/n/empty');
    await platform.renameEntry('/w/a.md', '/w/z.md');
    await platform.renameEntry('/w/n', '/w/m');
    expect([...platform.files.keys()].sort()).toEqual(['/w/m/b.md', '/w/n-old/c.md', '/w/z.md']);
    expect([...platform.binaries.keys()]).toEqual(['/w/m/assets/p.png']);
    expect([...platform.folders]).toEqual(['/w/m/empty']);

    await expect(platform.renameEntry('/w/z.md', '/w/m/b.md')).rejects.toThrow('already exists');
    await expect(platform.renameEntry('/w/z.md', '/w/m')).rejects.toThrow('already exists');
    await expect(platform.renameEntry('/w/gone.md', '/w/y.md')).rejects.toThrow('No such file');
    platform.failNext = 'denied';
    await expect(platform.renameEntry('/w/z.md', '/w/y.md')).rejects.toThrow('denied');
    expect(platform.files.has('/w/z.md')).toBe(true);
  });

  it('moves a file or folder to the trash', async () => {
    const platform = new MemoryPlatform({ '/w/a.md': 'a', '/w/n/b.md': 'b' });
    await platform.saveAsset('/w/n/assets', 'p.png', new Uint8Array(2));
    await platform.createFolder('/w/n/empty');
    await platform.trashEntry('/w/n');
    await platform.trashEntry('/w/a.md');
    expect(platform.files.size + platform.binaries.size + platform.folders.size).toBe(0);
    expect(platform.trashed).toEqual(['/w/n', '/w/a.md']);
    await expect(platform.trashEntry('/w/a.md')).rejects.toThrow('No such file');
    platform.failNext = 'denied';
    await expect(platform.trashEntry('/w/x')).rejects.toThrow('denied');
  });

  it('reports the cloud folders it was given', async () => {
    const cloud = [{ provider: 'dropbox' as const, account: null, path: '/d' }];
    expect(await new MemoryPlatform().cloudFolders()).toEqual([]);
    expect(await new MemoryPlatform({}, { cloud }).cloudFolders()).toEqual(cloud);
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

  it('keeps the menus and passes on what is chosen', async () => {
    const platform = new MemoryPlatform();
    platform.chooseMenu('save');
    const picked: string[] = [];
    const menus = [{ id: 'file' as const, title: 'File', items: [] }];
    await platform.setMenu(menus, (id) => picked.push(id));
    platform.chooseMenu('save');
    expect(platform.menus).toBe(menus);
    expect(picked).toEqual(['save']);
  });

  it('stores the title and runs the close handler', async () => {
    const platform = new MemoryPlatform();
    await platform.setTitle('Hello');
    expect(platform.title).toBe('Hello');
    expect(await platform.requestClose()).toBe(true);
    await platform.onBeforeClose(async () => false);
    expect(await platform.requestClose()).toBe(false);
  });

  describe('assistant', () => {
    it('is not installed unless something stands in for it', async () => {
      const platform = new MemoryPlatform();
      expect(await platform.findAssistant()).toBeNull();
      await expect(platform.askAssistant('/w', 'hi', null)).rejects.toThrow('not installed');
      await expect(platform.stopAssistant()).resolves.toBeUndefined();
    });

    it('answers through its stand-in, which may change files', async () => {
      const platform = new MemoryPlatform(
        { '/w/a.md': 'A' },
        {
          assistant: ({ folder, prompt, session }, files) => {
            files.files.set(`${folder}/a.md`, prompt);
            return { text: 'Done', session: session ?? 'new' };
          }
        }
      );
      expect(await platform.findAssistant()).not.toBeNull();
      expect(await platform.askAssistant('/w', 'B', null)).toEqual({
        text: 'Done',
        session: 'new'
      });
      expect(platform.files.get('/w/a.md')).toBe('B');
    });

    it('fails the answer that is stopped', async () => {
      const platform = new MemoryPlatform({}, { assistant: () => new Promise(() => {}) });
      const asked = platform.askAssistant('/w', 'long', null);
      await platform.stopAssistant();
      await expect(asked).rejects.toThrow('Stopped');
    });
  });

  describe('versions', () => {
    const MINUTE = 60_000;
    function make() {
      const clock = { now: 10 * MINUTE };
      const platform = new MemoryPlatform({}, { now: () => clock.now });
      const texts = async (path = '/w/a.md') =>
        Promise.all(
          (await platform.listVersions(path)).map((version) =>
            platform.readVersion(path, version.id)
          )
        );
      return { clock, platform, texts };
    }

    it('keeps versions newest first, with their size', async () => {
      const { clock, platform, texts } = make();
      await platform.saveVersion('/w/a.md', 'one', true);
      clock.now += 10 * MINUTE;
      await platform.saveVersion('/w/a.md', 'two é', false);
      expect(await platform.listVersions('/w/a.md')).toEqual([
        { id: 20 * MINUTE, size: 6 },
        { id: 10 * MINUTE, size: 3 }
      ]);
      expect(await texts()).toEqual(['two é', 'one']);
      expect(await platform.listVersions('/w/other.md')).toEqual([]);
    });

    it('does not keep the same text twice in a row', async () => {
      const { platform, texts } = make();
      await platform.saveVersion('/w/a.md', 'same', true);
      await platform.saveVersion('/w/a.md', 'same', false);
      expect(await texts()).toEqual(['same']);
    });

    it('counts saves close together as one, and never drops a kept version', async () => {
      const { clock, platform, texts } = make();
      await platform.saveVersion('/w/a.md', 'opened', true);
      for (const text of ['a', 'ab', 'abc']) {
        clock.now += MINUTE;
        await platform.saveVersion('/w/a.md', text, false);
      }
      expect(await texts()).toEqual(['abc', 'opened']);
      clock.now += 5 * MINUTE;
      await platform.saveVersion('/w/a.md', 'abcd', false);
      await platform.saveVersion('/w/a.md', 'put back', true);
      await platform.saveVersion('/w/a.md', 'abcde', false);
      expect(await texts()).toEqual(['abcde', 'put back', 'abcd', 'abc', 'opened']);
    });

    it('does not let a save replace a version that was asked to stay', async () => {
      const platform = new MemoryPlatform({}, { now: () => 1000 });
      await platform.saveVersion('/w/a.md', 'before', false);
      await platform.saveVersion('/w/a.md', 'before', true);
      await platform.saveVersion('/w/a.md', 'after', false);
      const versions = await platform.listVersions('/w/a.md');
      expect(
        await Promise.all(versions.map((version) => platform.readVersion('/w/a.md', version.id)))
      ).toEqual(['after', 'before']);
    });

    it('keeps versions in order when the clock goes back, and forgets the oldest', async () => {
      const { clock, platform, texts } = make();
      await platform.saveVersion('/w/a.md', 'first', true);
      clock.now -= MINUTE;
      await platform.saveVersion('/w/a.md', 'second', true);
      expect(await texts()).toEqual(['second', 'first']);
      for (let index = 0; index < MAX_VERSIONS; index++) {
        await platform.saveVersion('/w/a.md', `v${index}`, true);
      }
      const kept = await texts();
      expect(kept).toHaveLength(MAX_VERSIONS);
      expect(kept[kept.length - 1]).toBe('v0');
    });

    it('takes versions along to a new path, joining the ones there', async () => {
      const { clock, platform, texts } = make();
      await platform.saveVersion('/w/a.md', 'from a', true);
      clock.now += MINUTE;
      await platform.saveVersion('/w/b.md', 'from b', true);
      await platform.moveVersions('/w/a.md', '/w/b.md');
      await platform.moveVersions('/w/none.md', '/w/b.md');
      await platform.moveVersions('/w/b.md', '/w/b.md');
      expect(await texts('/w/b.md')).toEqual(['from b', 'from a']);
      expect(await platform.listVersions('/w/a.md')).toEqual([]);
    });

    it('deletes the versions of one document', async () => {
      const { platform, texts } = make();
      await platform.saveVersion('/w/a.md', 'from a', true);
      await platform.saveVersion('/w/b.md', 'from b', true);
      await platform.clearVersions('/w/a.md');
      await platform.clearVersions('/w/none.md');
      expect(await platform.listVersions('/w/a.md')).toEqual([]);
      expect(await texts('/w/b.md')).toEqual(['from b']);
    });

    it('fails to read a version that is not there', async () => {
      const { platform } = make();
      await expect(platform.readVersion('/w/a.md', 1)).rejects.toThrow('/w/a.md: No such version');
      platform.failNext = 'denied';
      await expect(platform.listVersions('/w/a.md')).rejects.toThrow('denied');
    });

    it('stamps versions by the real clock unless told otherwise', async () => {
      const platform = new MemoryPlatform();
      const before = Date.now();
      await platform.saveVersion('/w/a.md', 'now', false);
      expect((await platform.listVersions('/w/a.md'))[0].id).toBeGreaterThanOrEqual(before);
    });
  });
});
