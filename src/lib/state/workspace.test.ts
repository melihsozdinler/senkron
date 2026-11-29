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

  it('saves a file that disappeared without asking', async () => {
    const { platform, workspace } = await opened({ confirm: () => false });
    workspace.setText('# Mine\n');
    platform.files.delete('/w/a.md');
    expect(await workspace.syncWithDisk()).toBe('unchanged');
    expect(await workspace.save()).toBe(true);
    expect(platform.files.get('/w/a.md')).toBe('# Mine\n');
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
