import { describe, expect, it } from 'vitest';
import { MemoryPlatform, type MemoryOptions } from '$lib/platform/memory';
import { Workspace } from './workspace.svelte';

const FILES = {
  '/w/a.md': '# A\n',
  '/w/notes/b.md': '# B\r\n\r\nbody\r\n'
};

function setup(options: MemoryOptions = {}, files: Record<string, string> = FILES) {
  const platform = new MemoryPlatform(files, { folder: '/w', file: '/w/a.md', ...options });
  return { platform, workspace: new Workspace(platform) };
}

describe('openFolder', () => {
  it('loads the tree of the picked folder', async () => {
    const { workspace } = setup();
    await workspace.openFolder();
    expect(workspace.root).toBe('/w');
    expect(workspace.tree.map((entry) => entry.name)).toEqual(['notes', 'a.md']);
  });

  it('changes nothing when the picker is cancelled', async () => {
    const { workspace } = setup({ folder: null });
    await workspace.openFolder();
    expect(workspace.root).toBeNull();
    expect(workspace.tree).toEqual([]);
  });

  it('keeps the previous folder and reports the error when listing fails', async () => {
    const { platform, workspace } = setup();
    platform.listTree = async () => {
      throw new Error('permission denied');
    };
    await workspace.openFolder();
    expect(workspace.root).toBeNull();
    expect(workspace.error).toBe('permission denied');
    workspace.dismissError();
    expect(workspace.error).toBeNull();
  });
});

describe('openFolderPath and restoreFolder', () => {
  it('opens a known folder without a picker', async () => {
    const { workspace } = setup({ folder: null });
    expect(await workspace.openFolderPath('/w')).toBe(true);
    expect(workspace.root).toBe('/w');
    expect(workspace.tree).toHaveLength(2);
  });

  it('reports a folder that cannot be read', async () => {
    const { platform, workspace } = setup();
    platform.listTree = async () => {
      throw new Error('gone');
    };
    expect(await workspace.openFolderPath('/w')).toBe(false);
    expect(workspace.error).toBe('gone');
  });

  it('restores quietly and ignores a missing folder', async () => {
    const { platform, workspace } = setup();
    expect(await workspace.restoreFolder('/w')).toBe(true);
    expect(workspace.root).toBe('/w');

    const other = setup();
    other.platform.listTree = async () => {
      throw new Error('gone');
    };
    expect(await other.workspace.restoreFolder('/w')).toBe(false);
    expect(other.workspace.root).toBeNull();
    expect(other.workspace.error).toBeNull();
    expect(platform.confirmations).toEqual([]);
  });
});

describe('restoreFile', () => {
  it('reopens a file quietly and ignores one that is gone', async () => {
    const { workspace } = setup();
    expect(await workspace.restoreFile('/w/a.md')).toBe(true);
    expect(workspace.doc?.path).toBe('/w/a.md');
    expect(await workspace.restoreFile('/w/gone.md')).toBe(false);
    expect(workspace.doc?.path).toBe('/w/a.md');
    expect(workspace.error).toBeNull();
  });
});

describe('refreshTree', () => {
  it('does nothing without a folder and picks up new files with one', async () => {
    const { platform, workspace } = setup();
    await workspace.refreshTree();
    expect(workspace.tree).toEqual([]);
    await workspace.openFolder();
    platform.files.set('/w/c.md', '');
    await workspace.refreshTree();
    expect(workspace.tree.map((entry) => entry.name)).toContain('c.md');
  });
});

describe('what the file list shows', () => {
  const MIXED = { ...FILES, '/w/pics/cat.png': 'png', '/w/clip.mp4': 'mp4', '/w/data.csv': 'a,b' };
  const names = (entries: { name: string }[]) => entries.map((entry) => entry.name);

  it('lists documents only until asked for more', async () => {
    const { workspace } = setup({}, MIXED);
    await workspace.openFolder();
    expect(workspace.shows).toBe('documents');
    expect(workspace.listing).toEqual([]);
    expect(names(workspace.tree)).toEqual(['notes', 'a.md']);
  });

  it('lists media, or every file, beside the documents', async () => {
    const { workspace } = setup({}, MIXED);
    await workspace.openFolder();
    await workspace.setShows('media');
    expect(names(workspace.listing)).toEqual(['pics', 'clip.mp4']);
    await workspace.setShows('all');
    expect(names(workspace.listing)).toEqual(['notes', 'pics', 'a.md', 'clip.mp4', 'data.csv']);
    // The documents are still known by themselves.
    expect(names(workspace.tree)).toEqual(['notes', 'a.md']);
    await workspace.setShows('all');
    await workspace.setShows('documents');
    expect(workspace.listing).toEqual([]);
  });

  it('remembers the mode for the folder opened next', async () => {
    const { workspace } = setup({}, MIXED);
    await workspace.setShows('media');
    expect(workspace.listing).toEqual([]);
    await workspace.openFolder();
    expect(names(workspace.listing)).toEqual(['pics', 'clip.mp4']);
  });

  it('lists again after a change to the folder', async () => {
    const { platform, workspace } = setup({}, MIXED);
    await workspace.openFolder();
    await workspace.setShows('media');
    platform.files.set('/w/new.gif', 'gif');
    await workspace.refreshTree();
    expect(names(workspace.listing)).toEqual(['pics', 'clip.mp4', 'new.gif']);
  });

  it('reports a folder that cannot be listed', async () => {
    const { platform, workspace } = setup({}, MIXED);
    await workspace.openFolder();
    platform.listFiles = async () => {
      throw new Error('permission denied');
    };
    await workspace.setShows('all');
    expect(workspace.error).toBe('permission denied');
    expect(workspace.listing).toEqual([]);
  });

  it('keeps the extension of a file that is not a document when it is renamed', async () => {
    const { platform, workspace } = setup({}, MIXED);
    await workspace.openFolder();
    await workspace.setShows('media');
    const clip = { name: 'clip.mp4', path: '/w/clip.mp4', kind: 'file' as const };
    expect(await workspace.renameEntry(clip, 'holiday')).toBe('/w/holiday.mp4');
    expect(platform.files.has('/w/holiday.mp4')).toBe(true);
    expect(names(workspace.listing)).toEqual(['pics', 'holiday.mp4']);
  });
});

describe('openFile', () => {
  it('opens a given path', async () => {
    const { workspace } = setup();
    await workspace.openFile('/w/notes/b.md');
    expect(workspace.doc?.path).toBe('/w/notes/b.md');
    expect(workspace.doc?.text).toBe('# B\n\nbody\n');
    expect(workspace.dirty).toBe(false);
    expect(workspace.title).toBe('b.md — Senkron');
  });

  it('asks the user to pick when no path is given', async () => {
    const { workspace } = setup();
    await workspace.openFile();
    expect(workspace.doc?.path).toBe('/w/a.md');
  });

  it('keeps the current document when the picker is cancelled', async () => {
    const { workspace } = setup({ file: null });
    await workspace.openFile();
    expect(workspace.doc).toBeNull();
  });

  it('does not reload the file that is already open', async () => {
    const { workspace } = setup();
    await workspace.openFile('/w/a.md');
    const id = workspace.doc?.id;
    workspace.setText('edited');
    await workspace.openFile('/w/a.md');
    expect(workspace.doc?.id).toBe(id);
    expect(workspace.doc?.text).toBe('edited');
  });

  it('reports unreadable files and keeps the current document', async () => {
    const { workspace } = setup();
    await workspace.openFile('/w/a.md');
    await workspace.openFile('/w/missing.md');
    expect(workspace.error).toContain('/w/missing.md');
    expect(workspace.doc?.path).toBe('/w/a.md');
  });

  it('reports non-Error failures as text', async () => {
    const { platform, workspace } = setup();
    platform.readTextFile = () => Promise.reject('not valid UTF-8');
    await workspace.openFile('/w/a.md');
    expect(workspace.error).toBe('not valid UTF-8');
  });
});

describe('report', () => {
  it('shows outside failures as the current error', () => {
    const { workspace } = setup();
    workspace.report(new Error('export failed'));
    expect(workspace.error).toBe('export failed');
    workspace.report('plain');
    expect(workspace.error).toBe('plain');
  });
});

describe('unsaved changes', () => {
  it('asks before replacing a dirty document and keeps it when refused', async () => {
    const { platform, workspace } = setup({ confirm: () => false });
    await workspace.openFile('/w/a.md');
    workspace.setText('edited');
    await workspace.openFile('/w/notes/b.md');
    expect(platform.confirmations).toHaveLength(1);
    expect(workspace.doc?.path).toBe('/w/a.md');
    await workspace.newFile();
    expect(workspace.doc?.text).toBe('edited');
  });

  it('replaces a dirty document when the user agrees', async () => {
    const { workspace } = setup({ confirm: () => true });
    await workspace.openFile('/w/a.md');
    workspace.setText('edited');
    await workspace.openFile('/w/notes/b.md');
    expect(workspace.doc?.path).toBe('/w/notes/b.md');
  });

  it('does not ask when the document is clean', async () => {
    const { platform, workspace } = setup();
    await workspace.openFile('/w/a.md');
    await workspace.openFile('/w/notes/b.md');
    expect(platform.confirmations).toEqual([]);
    expect(await workspace.confirmDiscard()).toBe(true);
  });
});

describe('newFile and setText', () => {
  it('creates an untitled document', async () => {
    const { workspace } = setup();
    await workspace.newFile();
    expect(workspace.doc?.path).toBeNull();
    expect(workspace.title).toBe('Untitled.md — Senkron');
    workspace.setText('hello');
    expect(workspace.dirty).toBe(true);
    expect(workspace.title).toBe('● Untitled.md — Senkron');
  });

  it('ignores text changes when nothing is open', () => {
    const { workspace } = setup();
    workspace.setText('x');
    expect(workspace.doc).toBeNull();
  });
});

describe('save', () => {
  it('does nothing without a document', async () => {
    const { platform, workspace } = setup();
    expect(await workspace.save()).toBe(false);
    expect(await workspace.saveAs()).toBe(false);
    expect(platform.writes).toEqual([]);
  });

  it('writes the file in its original format and clears the dirty state', async () => {
    const { platform, workspace } = setup();
    await workspace.openFile('/w/notes/b.md');
    workspace.setText('# B\n\nchanged\n');
    expect(await workspace.save()).toBe(true);
    expect(platform.files.get('/w/notes/b.md')).toBe('# B\r\n\r\nchanged\r\n');
    expect(workspace.dirty).toBe(false);
  });

  it('leaves an unedited file byte-for-byte identical', async () => {
    const raw = '﻿# T\r\n\r\nbody\r\n';
    const { platform, workspace } = setup({}, { '/w/a.md': raw });
    await workspace.openFile('/w/a.md');
    await workspace.save();
    expect(platform.files.get('/w/a.md')).toBe(raw);
  });

  it('stays dirty and reports the error when the write fails', async () => {
    const { platform, workspace } = setup();
    await workspace.openFile('/w/a.md');
    workspace.setText('edited');
    const write = platform.writeTextFile;
    platform.writeTextFile = async () => {
      throw new Error('disk full');
    };
    expect(await workspace.save()).toBe(false);
    platform.writeTextFile = write;
    expect(workspace.error).toBe('disk full');
    expect(workspace.dirty).toBe(true);
    expect(platform.files.get('/w/a.md')).toBe('# A\n');
    expect(await workspace.save()).toBe(true);
    expect(workspace.error).toBeNull();
  });

  it('stays dirty when the user typed while the write was running', async () => {
    const { platform, workspace } = setup();
    await workspace.openFile('/w/a.md');
    workspace.setText('first');
    const write = platform.writeTextFile.bind(platform);
    platform.writeTextFile = async (path, contents) => {
      workspace.setText('first and more');
      await write(path, contents);
    };
    await workspace.save();
    expect(platform.files.get('/w/a.md')).toBe('first');
    expect(workspace.dirty).toBe(true);
  });

  it('clears the mixed-line-endings flag once the file has been unified', async () => {
    const { workspace } = setup({}, { '/w/a.md': 'a\r\nb\n' });
    await workspace.openFile('/w/a.md');
    expect(workspace.doc?.lossless).toBe(false);
    await workspace.save();
    expect(workspace.doc?.lossless).toBe(true);
  });
});

describe('saveAs', () => {
  it('saves an untitled document into the open folder and refreshes the tree', async () => {
    const { platform, workspace } = setup();
    await workspace.openFolder();
    await workspace.newFile();
    workspace.setText('# New\n');
    expect(await workspace.save()).toBe(true);
    expect(workspace.doc?.path).toBe('/w/Untitled.md');
    expect(platform.files.get('/w/Untitled.md')).toBe('# New\n');
    expect(workspace.tree.map((entry) => entry.name)).toContain('Untitled.md');
    expect(workspace.dirty).toBe(false);
  });

  it('suggests the folder of the current file', async () => {
    const { workspace } = setup();
    await workspace.openFile('/w/notes/b.md');
    await workspace.saveAs();
    expect(workspace.doc?.path).toBe('/w/notes/b.md');
  });

  it('does not refresh the tree for a path outside the open folder', async () => {
    const { platform, workspace } = setup({ savePath: '/elsewhere/x.md' });
    await workspace.openFolder();
    await workspace.newFile();
    let listings = 0;
    const list = platform.listTree.bind(platform);
    platform.listTree = (root) => {
      listings += 1;
      return list(root);
    };
    expect(await workspace.saveAs()).toBe(true);
    expect(workspace.doc?.path).toBe('/elsewhere/x.md');
    expect(listings).toBe(0);
  });

  it('keeps the document untitled when the dialog is cancelled', async () => {
    const { platform, workspace } = setup({ savePath: null });
    await workspace.newFile();
    workspace.setText('x');
    expect(await workspace.save()).toBe(false);
    expect(workspace.doc?.path).toBeNull();
    expect(platform.writes).toEqual([]);
  });

  it('reports a failing save dialog', async () => {
    const { platform, workspace } = setup();
    await workspace.newFile();
    platform.pickSavePath = async () => {
      throw new Error('dialog unavailable');
    };
    expect(await workspace.saveAs()).toBe(false);
    expect(workspace.error).toBe('dialog unavailable');
  });
});

describe('changes made outside the app', () => {
  async function opened(options: MemoryOptions = {}) {
    const context = setup(options);
    await context.workspace.openFile('/w/a.md');
    return context;
  }

  it('reports nothing when the file is as it was left', async () => {
    const { workspace } = await opened();
    const doc = workspace.doc;
    expect(await workspace.syncWithDisk()).toBe('unchanged');
    expect(workspace.doc).toBe(doc);
    expect(workspace.conflict).toBe(false);
  });

  it('does nothing without a file on disk', async () => {
    const { workspace } = setup();
    expect(await workspace.syncWithDisk()).toBe('unchanged');
    await workspace.newFile();
    expect(await workspace.syncWithDisk()).toBe('unchanged');
    expect(await workspace.autoSave()).toBe(false);
  });

  it('loads the new contents when nothing was edited here', async () => {
    const { platform, workspace } = await opened();
    platform.files.set('/w/a.md', '# Synced\r\n');
    expect(await workspace.syncWithDisk()).toBe('reloaded');
    expect(workspace.doc?.text).toBe('# Synced\n');
    expect(workspace.doc?.format.eol).toBe('\r\n');
    expect(workspace.dirty).toBe(false);
    expect(await workspace.syncWithDisk()).toBe('unchanged');
  });

  it('keeps unsaved edits and flags the conflict', async () => {
    const { platform, workspace } = await opened();
    workspace.setText('# Mine\n');
    platform.files.set('/w/a.md', '# Theirs\n');
    expect(await workspace.syncWithDisk()).toBe('conflict');
    expect(workspace.doc?.text).toBe('# Mine\n');
    expect(workspace.conflict).toBe(true);
  });

  it('asks before saving over the other change and keeps both when refused', async () => {
    const { platform, workspace } = await opened({ confirm: () => false });
    workspace.setText('# Mine\n');
    platform.files.set('/w/a.md', '# Theirs\n');
    expect(await workspace.save()).toBe(false);
    expect(platform.confirmations).toHaveLength(1);
    expect(platform.files.get('/w/a.md')).toBe('# Theirs\n');
    expect(workspace.conflict).toBe(true);
    expect(workspace.dirty).toBe(true);
  });

  it('overwrites when the user agrees, which settles the conflict', async () => {
    const { platform, workspace } = await opened();
    workspace.setText('# Mine\n');
    platform.files.set('/w/a.md', '# Theirs\n');
    expect(await workspace.save()).toBe(true);
    expect(platform.files.get('/w/a.md')).toBe('# Mine\n');
    expect(workspace.conflict).toBe(false);
    workspace.setText('# Mine again\n');
    expect(await workspace.save()).toBe(true);
    expect(platform.confirmations).toHaveLength(1);
  });

  it('never asks or overwrites from an automatic save', async () => {
    const { platform, workspace } = await opened({ confirm: () => true });
    workspace.setText('# Mine\n');
    expect(await workspace.autoSave()).toBe(true);
    workspace.setText('# Mine 2\n');
    platform.files.set('/w/a.md', '# Theirs\n');
    expect(await workspace.autoSave()).toBe(false);
    expect(workspace.conflict).toBe(true);
    // Once flagged, the file is not even read again.
    platform.failNext = 'must not be read';
    expect(await workspace.autoSave()).toBe(false);
    expect(platform.confirmations).toEqual([]);
    expect(platform.files.get('/w/a.md')).toBe('# Theirs\n');
  });

  it('asks before writing a file that disappeared or cannot be read', async () => {
    const { platform, workspace } = await opened({ confirm: () => false });
    workspace.setText('# Mine\n');
    platform.files.delete('/w/a.md');
    // Nothing to load, so looking at the disk changes nothing.
    expect(await workspace.syncWithDisk()).toBe('unchanged');
    expect(await workspace.save()).toBe(false);
    expect(platform.confirmations).toHaveLength(1);
    expect(platform.files.has('/w/a.md')).toBe(false);

    platform.options.confirm = () => true;
    expect(await workspace.save()).toBe(true);
    expect(platform.files.get('/w/a.md')).toBe('# Mine\n');
  });

  it('does not auto-save over a file it cannot read', async () => {
    const { platform, workspace } = await opened();
    workspace.setText('# Mine\n');
    platform.files.delete('/w/a.md');
    expect(await workspace.autoSave()).toBe(false);
    expect(workspace.conflict).toBe(true);
    expect(platform.writes).toEqual([]);
  });

  it('ignores an answer that arrives after another file was opened', async () => {
    const { platform, workspace } = await opened();
    platform.files.set('/w/a.md', '# Synced\n');
    // Hold back the answer for a.md until b.md is open.
    const read = platform.readTextFile.bind(platform);
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    platform.readTextFile = async (path) => {
      if (path === '/w/a.md') await held;
      return read(path);
    };
    const pending = workspace.syncWithDisk();
    await workspace.openFile('/w/notes/b.md');
    release();
    expect(await pending).toBe('unchanged');
    expect(workspace.doc?.path).toBe('/w/notes/b.md');
  });

  it('starts afresh for a new or newly opened document', async () => {
    const { platform, workspace } = await opened();
    workspace.setText('# Mine\n');
    platform.files.set('/w/a.md', '# Theirs\n');
    await workspace.syncWithDisk();
    expect(workspace.conflict).toBe(true);
    await workspace.newFile();
    expect(workspace.conflict).toBe(false);
  });
});

describe('closeFile', () => {
  it('puts a clean document away', async () => {
    const { workspace } = setup();
    await workspace.openFile('/w/a.md');
    await workspace.closeFile();
    expect(workspace.doc).toBeNull();
    expect(workspace.root).toBeNull();
  });

  it('asks first when there are unsaved changes', async () => {
    const { workspace, platform } = setup({ confirm: () => false });
    await workspace.openFile('/w/a.md');
    workspace.setText('edited');
    await workspace.closeFile();
    expect(workspace.doc?.text).toBe('edited');
    platform.options.confirm = () => true;
    await workspace.closeFile();
    expect(workspace.doc).toBeNull();
  });
});

describe('things that happen at the same time', () => {
  /** Lets a test decide when a platform call finishes. */
  function gate() {
    let open = () => {};
    const closed = new Promise<void>((resolve) => (open = resolve));
    return { closed, open };
  }

  it('runs saves one after another, never two at once', async () => {
    const { platform, workspace } = setup();
    await workspace.openFile('/w/a.md');
    const write = platform.writeTextFile.bind(platform);
    let running = 0;
    let most = 0;
    platform.writeTextFile = async (path, contents) => {
      most = Math.max(most, ++running);
      await new Promise((resolve) => setTimeout(resolve, 2));
      await write(path, contents);
      running--;
    };
    workspace.setText('one');
    const first = workspace.save();
    workspace.setText('two');
    const second = workspace.autoSave();
    workspace.setText('three');
    const third = workspace.save();
    expect(await Promise.all([first, second, third])).toEqual([true, true, true]);
    expect(most).toBe(1);
    // The last write carries the latest text.
    expect(platform.files.get('/w/a.md')).toBe('three');
    expect(workspace.dirty).toBe(false);
  });

  it('carries on saving after a write failed', async () => {
    const { platform, workspace } = setup();
    await workspace.openFile('/w/a.md');
    const write = platform.writeTextFile.bind(platform);
    let failures = 1;
    platform.writeTextFile = async (path, contents) => {
      if (failures-- > 0) throw new Error('disk full');
      return write(path, contents);
    };
    workspace.setText('one');
    expect(await workspace.save()).toBe(false);
    expect(await workspace.save()).toBe(true);
    expect(platform.files.get('/w/a.md')).toBe('one');
  });

  it('keeps what was typed while another file was being read, unless the user agrees', async () => {
    const { platform, workspace } = setup({ confirm: () => false });
    await workspace.openFile('/w/a.md');
    const read = platform.readTextFile.bind(platform);
    let hold = gate();
    platform.readTextFile = async (path) => {
      await hold.closed;
      return read(path);
    };

    let opening = workspace.openFile('/w/notes/b.md');
    workspace.setText('typed while loading');
    hold.open();
    await opening;
    expect(workspace.doc?.path).toBe('/w/a.md');
    expect(workspace.doc?.text).toBe('typed while loading');
    expect(platform.confirmations).toHaveLength(1);

    // A quiet reopening never asks and never replaces unsaved text.
    hold = gate();
    const restoring = workspace.restoreFile('/w/notes/b.md');
    hold.open();
    expect(await restoring).toBe(false);
    expect(platform.confirmations).toHaveLength(1);

    // The user was already asked about text that was unsaved before; not twice.
    platform.options.confirm = () => true;
    hold = gate();
    opening = workspace.openFile('/w/notes/b.md');
    hold.open();
    await opening;
    expect(workspace.doc?.path).toBe('/w/notes/b.md');
    expect(platform.confirmations).toHaveLength(2);
  });

  it('opens only the file asked for last', async () => {
    const { platform, workspace } = setup({}, { ...FILES, '/w/c.md': '# C\n' });
    const read = platform.readTextFile.bind(platform);
    const slow = gate();
    platform.readTextFile = async (path) => {
      if (path === '/w/a.md') await slow.closed;
      return read(path);
    };
    const first = workspace.openFile('/w/a.md');
    await workspace.openFile('/w/c.md');
    slow.open();
    await first;
    expect(workspace.doc?.path).toBe('/w/c.md');

    // A new document also cancels a file that is still being read.
    const again = gate();
    platform.readTextFile = async (path) => {
      await again.closed;
      return read(path);
    };
    const pending = workspace.openFile('/w/a.md');
    await Promise.resolve();
    await workspace.newFile();
    again.open();
    await pending;
    expect(workspace.doc?.path).toBeNull();
  });

  it('does not let a save that finishes late disturb the document opened meanwhile', async () => {
    const { platform, workspace } = setup();
    await workspace.openFile('/w/a.md');
    const write = platform.writeTextFile.bind(platform);
    const slow = gate();
    platform.writeTextFile = async (path, contents) => {
      await slow.closed;
      await write(path, contents);
    };
    workspace.setText('# A edited\n');
    const saving = workspace.save();
    platform.options.confirm = () => true;
    await workspace.openFile('/w/notes/b.md');
    slow.open();
    expect(await saving).toBe(true);

    expect(platform.files.get('/w/a.md')).toBe('# A edited\n');
    expect(workspace.doc?.path).toBe('/w/notes/b.md');
    // b.md is still known as it is on disk: no reload, no false conflict.
    expect(await workspace.syncWithDisk()).toBe('unchanged');
    expect(workspace.conflict).toBe(false);
  });

  it('keeps a late write error away from the document opened meanwhile', async () => {
    const { platform, workspace } = setup({ confirm: () => true });
    await workspace.openFile('/w/a.md');
    const slow = gate();
    platform.writeTextFile = async () => {
      await slow.closed;
      throw new Error('disk full');
    };
    workspace.setText('edited');
    const saving = workspace.save();
    await workspace.openFile('/w/notes/b.md');
    slow.open();
    expect(await saving).toBe(false);
    expect(workspace.error).toBeNull();
  });

  it('gives up an automatic save when the document changed while the disk was checked', async () => {
    const { platform, workspace } = setup({ confirm: () => true });
    await workspace.openFile('/w/a.md');
    const read = platform.readTextFile.bind(platform);
    const slow = gate();
    workspace.setText('edited');
    platform.readTextFile = async (path) => {
      if (path === '/w/a.md') await slow.closed;
      return read(path);
    };
    const saving = workspace.autoSave();
    await workspace.newFile();
    slow.open();
    expect(await saving).toBe(false);
    expect(platform.writes).toEqual([]);
  });
});

describe('file operations', () => {
  const entry = (path: string, kind: 'file' | 'dir' = 'file') => ({
    path,
    kind,
    name: path.slice(path.lastIndexOf('/') + 1)
  });
  const names = (workspace: Workspace) => workspace.tree.map((item) => item.name);

  async function opened(options: MemoryOptions = {}) {
    const made = setup(options);
    await made.workspace.openFolder();
    return made;
  }

  it('creates a document, lists it and opens it', async () => {
    const { platform, workspace } = await opened();
    await workspace.createFile('/w/notes', 'Plan');
    expect(platform.files.get('/w/notes/Plan.md')).toBe('');
    expect(workspace.doc?.path).toBe('/w/notes/Plan.md');
    expect(workspace.tree[0].children?.map((item) => item.name)).toEqual(['b.md', 'Plan.md']);
    expect(workspace.error).toBeNull();
  });

  it('does not replace a document that has the name already', async () => {
    const { platform, workspace } = await opened();
    await workspace.createFile('/w', 'a.md');
    expect(workspace.error).toBe('/w/a.md already exists');
    expect(platform.files.get('/w/a.md')).toBe('# A\n');
    expect(workspace.doc).toBeNull();
  });

  it('keeps unsaved text when the new document may not take its place', async () => {
    const { workspace } = await opened({ confirm: () => false });
    await workspace.openFile('/w/a.md');
    workspace.setText('changed');
    await workspace.createFile('/w', 'new');
    expect(workspace.doc?.path).toBe('/w/a.md');
    expect(names(workspace)).toEqual(['notes', 'a.md', 'new.md']);
  });

  it('creates a folder and shows it', async () => {
    const { platform, workspace } = await opened();
    await workspace.createFolder('/w', 'drafts');
    expect(names(workspace)).toEqual(['drafts', 'notes', 'a.md']);
    platform.failNext = 'denied';
    await workspace.createFolder('/w', 'more');
    expect(workspace.error).toBe('denied');
    expect(names(workspace)).toEqual(['drafts', 'notes', 'a.md']);
  });

  it('renames a document and keeps it Markdown', async () => {
    const { platform, workspace } = await opened();
    expect(await workspace.renameEntry(entry('/w/a.md'), 'first')).toBe('/w/first.md');
    expect(names(workspace)).toEqual(['notes', 'first.md']);
    expect(await workspace.renameEntry(entry('/w/first.md'), 'first.markdown')).toBe(
      '/w/first.markdown'
    );
    expect(platform.files.get('/w/first.markdown')).toBe('# A\n');
    // The same name again is not a rename.
    expect(await workspace.renameEntry(entry('/w/first.markdown'), 'first')).toBeNull();
  });

  it('refuses a name that is taken', async () => {
    const { platform, workspace } = await opened();
    platform.files.set('/w/c.md', 'c');
    expect(await workspace.renameEntry(entry('/w/a.md'), 'c')).toBeNull();
    expect(workspace.error).toBe('/w/c.md already exists');
    expect(platform.files.get('/w/a.md')).toBe('# A\n');
    expect(platform.files.get('/w/c.md')).toBe('c');
  });

  it('takes the open document along when it or its folder is renamed', async () => {
    const { platform, workspace } = await opened();
    await workspace.openFile('/w/notes/b.md');
    workspace.setText('edited');
    expect(await workspace.renameEntry(entry('/w/notes', 'dir'), 'ideas')).toBe('/w/ideas');
    expect(workspace.doc?.path).toBe('/w/ideas/b.md');
    expect(workspace.dirty).toBe(true);
    expect(workspace.title).toContain('b.md');

    expect(await workspace.save()).toBe(true);
    expect(platform.files.get('/w/ideas/b.md')).toBe('edited');
    expect(platform.files.has('/w/notes/b.md')).toBe(false);
    expect(workspace.conflict).toBe(false);

    await workspace.renameEntry(entry('/w/a.md'), 'z');
    expect(workspace.doc?.path).toBe('/w/ideas/b.md');
  });

  it('does not bring the old name back with a save that was waiting', async () => {
    const { platform, workspace } = await opened();
    await workspace.openFile('/w/a.md');
    workspace.setText('edited');
    // The save, the automatic save and the rename all start at once.
    const saved = workspace.save();
    const auto = workspace.autoSave();
    const renamed = workspace.renameEntry(entry('/w/a.md'), 'b');
    workspace.setText('edited more');
    const later = workspace.save();
    expect(await Promise.all([saved, auto, renamed, later])).toEqual([true, true, '/w/b.md', true]);
    expect(platform.files.has('/w/a.md')).toBe(false);
    expect(platform.files.get('/w/b.md')).toBe('edited more');
    expect(workspace.conflict).toBe(false);
    expect(platform.confirmations).toEqual([]);
  });

  it('skips an automatic save that was reading the file while it was renamed', async () => {
    const { platform, workspace } = await opened();
    await workspace.openFile('/w/a.md');
    workspace.setText('edited');
    const read = platform.readTextFile.bind(platform);
    let release = () => {};
    platform.readTextFile = (path) =>
      new Promise((resolve, reject) => (release = () => read(path).then(resolve, reject)));
    const auto = workspace.autoSave();
    platform.readTextFile = read;
    await workspace.renameEntry(entry('/w/a.md'), 'b');
    release();
    expect(await auto).toBe(false);
    expect(workspace.conflict).toBe(false);
    expect(platform.files.has('/w/a.md')).toBe(false);
    expect(await workspace.autoSave()).toBe(true);
    expect(platform.files.get('/w/b.md')).toBe('edited');
  });

  it('takes the notes file of a document along when it is renamed or removed', async () => {
    const { workspace, platform } = setup(
      {},
      { ...FILES, '/w/a.md.notes.json': 'notes', '/w/notes/b.md.notes.json': 'more' }
    );
    await workspace.openFolder();
    expect(await workspace.renameEntry(entry('/w/a.md'), 'c')).toBe('/w/c.md');
    expect(platform.files.get('/w/c.md.notes.json')).toBe('notes');
    expect(platform.files.has('/w/a.md.notes.json')).toBe(false);

    expect(await workspace.trashEntry(entry('/w/c.md'))).toBe(true);
    expect(platform.trashed).toEqual(['/w/c.md', '/w/c.md.notes.json']);
    expect(workspace.error).toBeNull();

    // A folder takes everything in it along by itself.
    expect(await workspace.renameEntry(entry('/w/notes', 'dir'), 'kept')).toBe('/w/kept');
    expect(platform.files.get('/w/kept/b.md.notes.json')).toBe('more');
  });

  it('says so when the notes file could not follow its document', async () => {
    const { workspace, platform } = setup(
      {},
      { ...FILES, '/w/a.md.notes.json': 'notes', '/w/c.md.notes.json': 'in the way' }
    );
    await workspace.openFolder();
    expect(await workspace.renameEntry(entry('/w/a.md'), 'c')).toBe('/w/c.md');
    expect(workspace.error).toBe('/w/c.md.notes.json already exists');
    expect(workspace.tree.map((item) => item.name)).toEqual(['notes', 'c.md']);
    expect(platform.files.get('/w/a.md.notes.json')).toBe('notes');
  });

  it('moves a document to the trash after asking', async () => {
    const { platform, workspace } = await opened();
    expect(await workspace.trashEntry(entry('/w/a.md'))).toBe(true);
    expect(platform.confirmations).toEqual(['Move “a.md” to the trash?']);
    expect(platform.trashed).toEqual(['/w/a.md']);
    expect(names(workspace)).toEqual(['notes']);
  });

  it('leaves everything in place when the answer is no', async () => {
    const { platform, workspace } = await opened({ confirm: () => false });
    expect(await workspace.trashEntry(entry('/w/notes', 'dir'))).toBe(false);
    expect(platform.confirmations).toEqual([
      'Move the folder “notes” and everything in it to the trash?'
    ]);
    expect(platform.trashed).toEqual([]);
    expect(names(workspace)).toEqual(['notes', 'a.md']);
  });

  it('puts the open document away when it goes to the trash', async () => {
    const { platform, workspace } = await opened();
    await workspace.openFile('/w/notes/b.md');
    expect(await workspace.trashEntry(entry('/w/a.md'))).toBe(true);
    expect(workspace.doc?.path).toBe('/w/notes/b.md');
    expect(await workspace.trashEntry(entry('/w/notes', 'dir'))).toBe(true);
    expect(workspace.doc).toBeNull();
    expect(platform.confirmations).toHaveLength(2);
  });

  it('asks about unsaved text before its file goes to the trash', async () => {
    const answers = [true, false, true, true];
    const { platform, workspace } = await opened({ confirm: () => answers.shift() ?? false });
    await workspace.openFile('/w/a.md');
    workspace.setText('unsaved');
    expect(await workspace.trashEntry(entry('/w/a.md'))).toBe(false);
    expect(platform.confirmations[1]).toBe('You have unsaved changes. Discard them?');
    expect(workspace.doc?.text).toBe('unsaved');
    expect(platform.files.has('/w/a.md')).toBe(true);

    expect(await workspace.trashEntry(entry('/w/a.md'))).toBe(true);
    expect(workspace.doc).toBeNull();
    expect(platform.files.has('/w/a.md')).toBe(false);
  });

  it('reports what could not be moved to the trash or asked', async () => {
    const { platform, workspace } = await opened();
    await workspace.openFile('/w/a.md');
    platform.failNext = 'in use';
    expect(await workspace.trashEntry(entry('/w/a.md'))).toBe(false);
    expect(workspace.error).toBe('in use');
    expect(workspace.doc?.path).toBe('/w/a.md');

    platform.confirm = async () => {
      throw new Error('no dialog');
    };
    expect(await workspace.trashEntry(entry('/w/a.md'))).toBe(false);
    expect(workspace.error).toBe('no dialog');
  });

  describe('moving and links', () => {
    const LINKED = {
      '/w/a.md': 'See [b](notes/b.md) and [[b]].\n',
      '/w/notes/b.md': '\uFEFFBack to [a](../a.md)\r\nand ![p](assets/p.png)\r\n',
      '/w/notes/c.md': 'Beside [b](b.md).\n'
    };

    async function linked(options: MemoryOptions = {}) {
      const made = setup(options, LINKED);
      await made.workspace.openFolder();
      return made;
    }

    it('moves a document into another folder and rewrites the links on both sides', async () => {
      const { platform, workspace } = await linked();
      expect(await workspace.moveEntry(entry('/w/notes/b.md'), '/w')).toBe('/w/b.md');
      expect(platform.files.get('/w/a.md')).toBe('See [b](b.md) and [[b]].\n');
      // Its own links are counted from where it is now; the rest of the file is as it was.
      expect(platform.files.get('/w/b.md')).toBe(
        '\uFEFFBack to [a](a.md)\r\nand ![p](notes/assets/p.png)\r\n'
      );
      expect(platform.files.get('/w/notes/c.md')).toBe('Beside [b](../b.md).\n');
      expect(workspace.relinked).toBe(3);
      expect(workspace.error).toBeNull();
    });

    it('renames what links say when a document gets another name', async () => {
      const { platform, workspace } = await linked();
      await workspace.renameEntry(entry('/w/notes/b.md'), 'done');
      expect(platform.files.get('/w/a.md')).toBe('See [b](notes/done.md) and [[done]].\n');
      expect(platform.files.get('/w/notes/c.md')).toBe('Beside [b](done.md).\n');
      expect(workspace.relinked).toBe(2);
    });

    it('follows a folder that moved, and writes only the documents that changed', async () => {
      const { platform, workspace } = await linked();
      await workspace.createFolder('/w', 'old');
      platform.writes.length = 0;
      expect(await workspace.moveEntry(entry('/w/notes', 'dir'), '/w/old')).toBe('/w/old/notes');
      expect(platform.files.get('/w/a.md')).toBe('See [b](old/notes/b.md) and [[b]].\n');
      expect(platform.files.get('/w/old/notes/b.md')).toContain('[a](../../a.md)');
      expect(platform.writes.map((write) => write.path).sort()).toEqual([
        '/w/a.md',
        '/w/old/notes/b.md'
      ]);
    });

    it('does not move a folder into itself or anything to where it is', async () => {
      const { platform, workspace } = await linked();
      await workspace.createFolder('/w/notes', 'deep');
      expect(await workspace.moveEntry(entry('/w/notes', 'dir'), '/w/notes/deep')).toBeNull();
      expect(await workspace.moveEntry(entry('/w/notes', 'dir'), '/w/notes')).toBeNull();
      expect(await workspace.moveEntry(entry('/w/a.md'), '/w')).toBeNull();
      expect(platform.files.has('/w/notes/b.md')).toBe(true);
    });

    it('never replaces a document that is in the way', async () => {
      const { platform, workspace } = await setup(
        {},
        { '/w/a.md': 'top', '/w/notes/a.md': 'inner' }
      );
      await workspace.openFolder();
      expect(await workspace.moveEntry(entry('/w/notes/a.md'), '/w')).toBeNull();
      expect(workspace.error).toBe('/w/a.md already exists');
      expect(platform.files.get('/w/a.md')).toBe('top');
    });

    it('rewrites the open document without saving what is unsaved in it', async () => {
      const { platform, workspace } = await linked();
      await workspace.openFile('/w/a.md');
      const before = workspace.doc!.id;
      workspace.setText('Draft. See [b](notes/b.md) and [[b]].\n');
      await workspace.renameEntry(entry('/w/notes/b.md'), 'done');
      expect(workspace.doc!.text).toBe('Draft. See [b](notes/done.md) and [[done]].\n');
      expect(workspace.doc!.id).not.toBe(before);
      expect(platform.files.get('/w/a.md')).toBe('See [b](notes/done.md) and [[done]].\n');
      expect(workspace.dirty).toBe(true);
      // The file is as this app left it, so saving does not ask.
      expect(await workspace.save()).toBe(true);
      expect(platform.confirmations).toEqual([]);
    });

    it('takes the open document and its notes along when it moves', async () => {
      const { platform, workspace } = await linked();
      platform.files.set('/w/notes/b.md.notes.json', '{}');
      await workspace.openFile('/w/notes/b.md');
      await workspace.moveEntry(entry('/w/notes/b.md'), '/w');
      expect(workspace.doc!.path).toBe('/w/b.md');
      expect(workspace.doc!.text).toBe('Back to [a](a.md)\nand ![p](notes/assets/p.png)\n');
      expect(workspace.dirty).toBe(false);
      expect(platform.files.has('/w/b.md.notes.json')).toBe(true);
    });

    it('leaves the open document alone while it is in conflict', async () => {
      const { platform, workspace } = await linked();
      await workspace.openFile('/w/a.md');
      workspace.setText('mine [b](notes/b.md)');
      platform.files.set('/w/a.md', 'theirs [b](notes/b.md)');
      expect(await workspace.syncWithDisk()).toBe('conflict');
      await workspace.renameEntry(entry('/w/notes/b.md'), 'done');
      expect(workspace.doc!.text).toBe('mine [b](notes/b.md)');
      expect(platform.files.get('/w/a.md')).toBe('theirs [b](notes/b.md)');
    });

    it('shows a document whose links could not be rewritten and moves on', async () => {
      const { platform, workspace } = await linked();
      const read = platform.readTextFile.bind(platform);
      platform.readTextFile = async (path) => {
        if (path === '/w/a.md') throw new Error('locked');
        return read(path);
      };
      expect(await workspace.renameEntry(entry('/w/notes/b.md'), 'done')).toBe('/w/notes/done.md');
      expect(workspace.error).toBe('locked');
      expect(platform.files.get('/w/notes/c.md')).toBe('Beside [b](done.md).\n');
    });
  });

  describe('versions', () => {
    const versions = (platform: MemoryPlatform, path = '/w/a.md') =>
      (platform.versions.get(path) ?? []).map((version) => version.contents);

    it('keeps what was found on opening and what is saved', async () => {
      const { platform, workspace } = setup();
      await workspace.openFile();
      workspace.setText('# A\n\nmore\n');
      await workspace.save();
      await workspace.openFile('/w/notes/b.md');
      expect(versions(platform)).toEqual(['# A\n', '# A\n\nmore\n']);
      // Exactly what is on disk, line endings and all.
      expect(versions(platform, '/w/notes/b.md')).toEqual(['# B\r\n\r\nbody\r\n']);
    });

    it('goes on working when a version cannot be kept', async () => {
      const { platform, workspace } = setup();
      platform.saveVersion = async () => {
        throw new Error('disk full');
      };
      await workspace.openFile();
      workspace.setText('changed');
      expect(await workspace.save()).toBe(true);
      await workspace.replaceText('again');
      expect(workspace.doc!.text).toBe('again');
      expect(workspace.error).toBeNull();
    });

    it('puts an earlier text back without saving it, keeping what it replaces', async () => {
      const { platform, workspace } = setup();
      await workspace.openFile();
      const before = workspace.doc!.id;
      workspace.setText('unsaved work');
      await workspace.replaceText('# Older\n');
      expect(workspace.doc!.text).toBe('# Older\n');
      expect(workspace.doc!.id).not.toBe(before);
      expect(workspace.dirty).toBe(true);
      expect(platform.files.get('/w/a.md')).toBe('# A\n');
      expect(versions(platform)).toEqual(['# A\n', 'unsaved work']);
      // Saving afterwards does not ask: the file is as this app left it.
      expect(await workspace.save()).toBe(true);
      expect(platform.confirmations).toEqual([]);
    });

    it('does nothing when the text is the same or no document is open', async () => {
      const { platform, workspace } = setup();
      await workspace.replaceText('x');
      await workspace.openFile();
      const before = workspace.doc!.id;
      await workspace.replaceText('# A\n');
      expect(workspace.doc!.id).toBe(before);
      expect(versions(platform)).toEqual(['# A\n']);
    });

    it('keeps a conflict in view after putting a text back', async () => {
      const { platform, workspace } = setup();
      await workspace.openFile();
      workspace.setText('mine');
      platform.files.set('/w/a.md', 'theirs');
      await workspace.syncWithDisk();
      await workspace.replaceText('older');
      expect(workspace.conflict).toBe(true);
    });

    it('leaves the text alone when another document was opened meanwhile', async () => {
      const { platform, workspace } = setup();
      await workspace.openFile();
      workspace.setText('unsaved');
      let release = () => {};
      platform.saveVersion = () => new Promise<void>((resolve) => (release = resolve));
      const replacing = workspace.replaceText('older');
      await workspace.newFile();
      release();
      await replacing;
      expect(workspace.doc!.text).toBe('');
    });

    it('takes versions along when a document or its folder is renamed', async () => {
      const { platform, workspace } = setup();
      await workspace.openFolder();
      await workspace.openFile('/w/notes/b.md');
      const folder = { path: '/w/notes', kind: 'dir' as const, name: 'notes' };
      await workspace.renameEntry(folder, 'ideas');
      expect(versions(platform, '/w/notes/b.md')).toEqual([]);
      expect(versions(platform, '/w/ideas/b.md')).toHaveLength(1);
    });
  });
});
