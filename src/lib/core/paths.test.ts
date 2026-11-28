import { describe, expect, it } from 'vitest';
import { basename, dirname, isInside, isMarkdownPath, joinPath } from './paths';

describe('basename', () => {
  it.each([
    ['/a/b/c.md', 'c.md'],
    ['/a/b/', 'b'],
    ['C:\\docs\\note.md', 'note.md'],
    ['note.md', 'note.md'],
    ['/', '']
  ])('%s -> %s', (path, expected) => {
    expect(basename(path)).toBe(expected);
  });
});

describe('dirname', () => {
  it.each([
    ['/a/b/c.md', '/a/b'],
    ['/a/b/', '/a'],
    ['/c.md', '/'],
    ['C:\\docs\\note.md', 'C:\\docs'],
    ['note.md', '']
  ])('%s -> %s', (path, expected) => {
    expect(dirname(path)).toBe(expected);
  });
});

describe('joinPath', () => {
  it.each([
    ['/a', 'b.md', '/a/b.md'],
    ['/a/', 'b.md', '/a/b.md'],
    ['/', 'b.md', '/b.md'],
    ['C:\\docs', 'b.md', 'C:\\docs\\b.md'],
    ['', 'b.md', 'b.md']
  ])('%s + %s -> %s', (dir, name, expected) => {
    expect(joinPath(dir, name)).toBe(expected);
  });
});

describe('isInside', () => {
  it('accepts the folder itself and anything beneath it', () => {
    expect(isInside('/a/b', '/a/b')).toBe(true);
    expect(isInside('/a/b', '/a/b/c.md')).toBe(true);
    expect(isInside('/a/b/', '/a/b/c/d.md')).toBe(true);
    expect(isInside('C:\\docs', 'C:\\docs\\x.md')).toBe(true);
  });

  it('rejects siblings that merely share a prefix', () => {
    expect(isInside('/a/b', '/a/bc/d.md')).toBe(false);
    expect(isInside('/a/b', '/a')).toBe(false);
    expect(isInside('/a/b', '/x/y.md')).toBe(false);
  });
});

describe('isMarkdownPath', () => {
  it.each(['a.md', '/x/A.MD', 'b.markdown', 'c.mdx', 'd.mdown'])('accepts %s', (path) => {
    expect(isMarkdownPath(path)).toBe(true);
  });

  it.each(['a.txt', 'md', '.md', '/x/readme', 'a.md.bak'])('rejects %s', (path) => {
    expect(isMarkdownPath(path)).toBe(false);
  });
});
