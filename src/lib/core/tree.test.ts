import { describe, expect, it } from 'vitest';
import {
  buildTree,
  canMoveInto,
  compareEntries,
  countFiles,
  filterTree,
  keepFiles,
  moveTargets,
  type FileEntry
} from './tree';

const names = (entries: FileEntry[]) => entries.map((entry) => entry.name);

describe('buildTree', () => {
  it('keeps other files than Markdown when asked to', () => {
    const tree = buildTree('/w', ['/w/a.md', '/w/pic.png', '/w/.hidden.png'], [], (path) =>
      path.endsWith('.png')
    );
    expect(tree.map((entry) => entry.name)).toEqual(['pic.png']);
  });

  it('nests files under folders, folders first, case-insensitively', () => {
    const tree = buildTree('/w', ['/w/b.md', '/w/A.md', '/w/zeta/n.md', '/w/Alpha/deep/n.md']);
    expect(names(tree)).toEqual(['Alpha', 'zeta', 'A.md', 'b.md']);
    expect(tree[0]).toMatchObject({ kind: 'dir', path: '/w/Alpha' });
    expect(tree[0].children?.[0]).toMatchObject({ kind: 'dir', path: '/w/Alpha/deep' });
    expect(tree[0].children?.[0].children?.[0]).toEqual({
      name: 'n.md',
      path: '/w/Alpha/deep/n.md',
      kind: 'file'
    });
  });

  it('keeps only Markdown files inside the root', () => {
    const tree = buildTree('/w/', ['/w/a.md', '/w/pic.png', '/other/b.md', '/wx/c.md', '/w']);
    expect(names(tree)).toEqual(['a.md']);
  });

  it('skips hidden files and folders', () => {
    expect(buildTree('/w', ['/w/.hidden.md', '/w/.git/x.md', '/w/ok.md'])).toHaveLength(1);
  });

  it('groups several files of one folder together', () => {
    const tree = buildTree('/w', ['/w/n/a.md', '/w/n/b.md']);
    expect(tree).toHaveLength(1);
    expect(names(tree[0].children ?? [])).toEqual(['a.md', 'b.md']);
  });

  it('shows folders with nothing in them', () => {
    const tree = buildTree(
      '/w',
      ['/w/a.md'],
      ['/w/new', '/w/notes/deep', '/w/.hidden', '/x', '/w']
    );
    expect(names(tree)).toEqual(['new', 'notes', 'a.md']);
    expect(tree[0]).toEqual({ name: 'new', path: '/w/new', kind: 'dir', children: [] });
    expect(names(tree[1].children ?? [])).toEqual(['deep']);
  });

  it('returns an empty tree for no files', () => {
    expect(buildTree('/w', [])).toEqual([]);
  });
});

describe('compareEntries', () => {
  it('orders names that differ only by case deterministically', () => {
    const a: FileEntry = { name: 'a.md', path: '/a.md', kind: 'file' };
    const upper: FileEntry = { name: 'A.md', path: '/A.md', kind: 'file' };
    expect(Math.sign(compareEntries(a, upper))).toBe(-Math.sign(compareEntries(upper, a)));
    expect(compareEntries(a, a)).toBe(0);
  });
});

describe('countFiles', () => {
  it('counts files at every depth', () => {
    expect(countFiles(buildTree('/w', ['/w/a.md', '/w/n/b.md', '/w/n/m/c.md']))).toBe(3);
    expect(countFiles([{ name: 'empty', path: '/e', kind: 'dir' }])).toBe(0);
  });
});

describe('filterTree', () => {
  const tree = buildTree('/w', [
    '/w/Readme.md',
    '/w/notes/Ideas.md',
    '/w/notes/todo.md',
    '/w/log/a.md'
  ]);

  it('returns everything for an empty query', () => {
    expect(filterTree(tree, '  ')).toBe(tree);
  });

  it('keeps matching files and the folders leading to them', () => {
    const result = filterTree(tree, 'IDEA');
    expect(names(result)).toEqual(['notes']);
    expect(names(result[0].children ?? [])).toEqual(['Ideas.md']);
  });

  it('keeps the whole folder when the folder name matches', () => {
    const result = filterTree(tree, 'note');
    expect(names(result[0].children ?? [])).toEqual(['Ideas.md', 'todo.md']);
  });

  it('matches top-level files and returns nothing when there is no match', () => {
    expect(names(filterTree(tree, 'read'))).toEqual(['Readme.md']);
    expect(filterTree(tree, 'zzz')).toEqual([]);
  });

  it('does not change the original tree', () => {
    filterTree(tree, 'idea');
    expect(countFiles(tree)).toBe(4);
  });
});

describe('moving', () => {
  const tree = buildTree('/w', ['/w/a.md', '/w/notes/b.md', '/w/notes/deep/c.md'], ['/w/empty']);
  const notes = tree.find((entry) => entry.name === 'notes') as FileEntry;
  const file = (path: string): FileEntry => ({ path, kind: 'file', name: path.split('/').pop()! });

  it('lets a file go anywhere but where it is', () => {
    expect(canMoveInto(file('/w/a.md'), '/w')).toBe(false);
    expect(canMoveInto(file('/w/a.md'), '/w/notes')).toBe(true);
  });

  it('keeps a folder out of itself', () => {
    expect(canMoveInto(notes, '/w/notes')).toBe(false);
    expect(canMoveInto(notes, '/w/notes/deep')).toBe(false);
    expect(canMoveInto(notes, '/w')).toBe(false);
    expect(canMoveInto(notes, '/w/empty')).toBe(true);
  });

  it('lists the folders something can move to, the open folder first', () => {
    expect(moveTargets(tree, '/w/', file('/w/notes/b.md'))).toEqual([
      { path: '/w', label: '' },
      { path: '/w/empty', label: 'empty' },
      { path: '/w/notes/deep', label: 'notes/deep' }
    ]);
    expect(moveTargets(tree, '/w', notes)).toEqual([{ path: '/w/empty', label: 'empty' }]);
  });
});

describe('keepFiles', () => {
  const tree = buildTree('/w', ['/w/a.md', '/w/notes/b.md', '/w/notes/deep/c.md', '/w/other/d.md']);
  const names = (entries: FileEntry[]): unknown[] =>
    entries.map((entry) => (entry.children ? [entry.name, names(entry.children)] : entry.name));

  it('keeps the chosen files and the folders that lead to them', () => {
    const kept = keepFiles(tree, (path) => path.endsWith('c.md') || path.endsWith('a.md'));
    expect(names(kept)).toEqual([['notes', [['deep', ['c.md']]]], 'a.md']);
  });

  it('keeps nothing when nothing is chosen, and leaves the tree as it was', () => {
    expect(keepFiles(tree, () => false)).toEqual([]);
    expect(countFiles(tree)).toBe(4);
  });
});
