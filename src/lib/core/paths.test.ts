import { describe, expect, it } from 'vitest';
import {
  basename,
  dirname,
  isAbsolutePath,
  isInside,
  isMarkdownPath,
  joinPath,
  resolvePath,
  isFolderName,
  isEntryName,
  markdownName,
  movedPath,
  renamedName
} from './paths';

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

describe('isAbsolutePath', () => {
  it.each(['/a', '\\a', 'C:\\a', 'c:/a'])('accepts %s', (path) => {
    expect(isAbsolutePath(path)).toBe(true);
  });
  it.each(['a', './a', '../a', 'C:a', ''])('rejects %s', (path) => {
    expect(isAbsolutePath(path)).toBe(false);
  });
});

describe('resolvePath', () => {
  it.each([
    ['/a/b', 'c.png', '/a/b/c.png'],
    ['/a/b', './c/../d.png', '/a/b/d.png'],
    ['/a/b', '../../c.png', '/c.png'],
    ['/a', '../../../c.png', '/c.png'],
    ['/a/b/', 'c//d.png', '/a/b/c/d.png'],
    ['C:\\a\\b', '..\\c.png', 'C:\\a\\c.png'],
    ['C:\\a', 'img/c.png', 'C:\\a\\img\\c.png']
  ])('%s + %s -> %s', (dir, relative, expected) => {
    expect(resolvePath(dir, relative)).toBe(expected);
  });
});

describe('isFolderName', () => {
  it('accepts ordinary names in any script', () => {
    for (const name of ['Notes', 'Yazılar 2026', '日記', 'my-book_v2', '.drafts']) {
      expect([name, isFolderName(name)]).toEqual([name, true]);
    }
  });

  it('rejects names no system or only some systems allow', () => {
    for (const name of [
      '',
      '  ',
      ' Notes',
      'Notes ',
      '.',
      '..',
      'a/b',
      'a\\b',
      'a:b',
      'what?',
      'x*',
      '"q"',
      '<a>',
      'a|b',
      'dot.',
      'tab\there',
      'x'.repeat(101)
    ]) {
      expect([name, isFolderName(name)]).toEqual([name, false]);
    }
  });
});

describe('isEntryName', () => {
  it('accepts names the file list will show', () => {
    expect(isEntryName('Notes')).toBe(true);
    expect(isEntryName('plan.v2.md')).toBe(true);
  });

  it('rejects hidden and invalid names', () => {
    for (const name of ['.drafts', '.md', '', 'a/b', '..', 'name.']) {
      expect([name, isEntryName(name)]).toEqual([name, false]);
    }
  });
});

describe('markdownName', () => {
  it.each([
    ['Plan', undefined, 'Plan.md'],
    ['Plan.md', undefined, 'Plan.md'],
    ['Plan.MARKDOWN', 'old.md', 'Plan.MARKDOWN'],
    ['Plan', 'old.mdx', 'Plan.mdx'],
    ['Plan.txt', 'old.Markdown', 'Plan.txt.Markdown'],
    ['v1.2', 'folder', 'v1.2.md']
  ])('%s (was %s) -> %s', (typed, like, expected) => {
    expect(markdownName(typed, like)).toBe(expected);
  });
});

describe('renamedName', () => {
  it.each([
    ['Plan', 'old.md', 'Plan.md'],
    ['holiday', 'IMG_1.JPG', 'holiday.JPG'],
    ['holiday.png', 'IMG_1.JPG', 'holiday.png'],
    ['LICENSE', 'Makefile', 'LICENSE'],
    ['.env', 'settings.ini', '.env.ini']
  ])('%s (was %s) -> %s', (typed, like, expected) => {
    expect(renamedName(typed, like)).toBe(expected);
  });
});

describe('movedPath', () => {
  it('follows a renamed file or folder', () => {
    expect(movedPath('/w/a.md', '/w/a.md', '/w/b.md')).toBe('/w/b.md');
    expect(movedPath('/w/notes/deep/a.md', '/w/notes', '/w/ideas')).toBe('/w/ideas/deep/a.md');
    expect(movedPath('C:\\w\\notes\\a.md', 'C:\\w\\notes', 'C:\\w\\ideas')).toBe(
      'C:\\w\\ideas\\a.md'
    );
    expect(movedPath('/w/notes/a.md', '/w/notes/', '/w/ideas')).toBe('/w/ideas/a.md');
  });

  it('leaves everything else alone', () => {
    expect(movedPath('/w/notes-old/a.md', '/w/notes', '/w/ideas')).toBeNull();
    expect(movedPath('/w/a.md', '/w/b.md', '/w/c.md')).toBeNull();
  });
});
