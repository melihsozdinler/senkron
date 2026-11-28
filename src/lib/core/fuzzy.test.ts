import { describe, expect, it } from 'vitest';
import { flattenTree, fuzzyScore, rankFiles } from './fuzzy';
import { buildTree } from './tree';

const tree = buildTree('/w', [
  '/w/Welcome.md',
  '/w/new-file.md',
  '/w/notes/Ideas.md',
  '/w/notes/İstanbul gezisi.md',
  '/w/archive/2024/welcome-old.md'
]);
const files = flattenTree(tree, '/w');
const names = (query: string, recent: string[] = []) =>
  rankFiles(files, query, recent).map((file) => file.name);

describe('flattenTree', () => {
  it('lists every file with its location inside the folder', () => {
    expect(files.map((file) => [file.name, file.location])).toEqual([
      ['welcome-old.md', 'archive/2024'],
      ['Ideas.md', 'notes'],
      ['İstanbul gezisi.md', 'notes'],
      ['new-file.md', ''],
      ['Welcome.md', '']
    ]);
    expect(flattenTree(tree, '/w/')[0].location).toBe('archive/2024');
  });
});

describe('fuzzyScore', () => {
  it('matches characters in order and rejects the rest', () => {
    expect(fuzzyScore('wlc', 'Welcome.md')).not.toBeNull();
    expect(fuzzyScore('xyz', 'Welcome.md')).toBeNull();
    expect(fuzzyScore('emoclew', 'Welcome.md')).toBeNull();
    expect(fuzzyScore('', 'anything')).toBe(0);
  });

  it('prefers adjacent characters and word starts', () => {
    const score = (query: string, text: string) => fuzzyScore(query, text) ?? -Infinity;
    expect(score('wel', 'Welcome.md')).toBeGreaterThan(score('wel', 'new-file.md'));
    expect(score('nf', 'new-file.md')).toBeGreaterThan(score('nf', 'confine.md'));
    expect(score('idea', 'Ideas.md')).toBeGreaterThan(score('idea', 'bird-seat.md'));
  });

  it('ignores case, spaces in the query and Turkish i variants', () => {
    expect(fuzzyScore('IDEAS', 'ideas.md')).not.toBeNull();
    expect(fuzzyScore('new file', 'new-file.md')).not.toBeNull();
    expect(fuzzyScore('istanbul', 'İstanbul gezisi.md')).not.toBeNull();
    expect(fuzzyScore('ISTANBUL', 'istanbul.md')).not.toBeNull();
  });
});

describe('rankFiles', () => {
  it('shows recent files first when there is no query', () => {
    expect(names('', ['/w/notes/Ideas.md', '/w/Welcome.md']).slice(0, 3)).toEqual([
      'Ideas.md',
      'Welcome.md',
      'welcome-old.md'
    ]);
    expect(names('  ')).toHaveLength(5);
  });

  it('ranks the best name match first', () => {
    expect(names('wel')).toEqual(['Welcome.md', 'welcome-old.md']);
    expect(names('nf')).toEqual(['new-file.md']);
    expect(names('ideas')).toEqual(['Ideas.md']);
  });

  it('falls back to matching the folder path', () => {
    expect(names('2024')).toEqual(['welcome-old.md']);
    expect(names('notes ist')).toEqual(['İstanbul gezisi.md']);
  });

  it('nudges recent files up among similar matches and respects the limit', () => {
    expect(names('welcome')[0]).toBe('Welcome.md');
    expect(names('welcome', ['/w/archive/2024/welcome-old.md'])[0]).toBe('welcome-old.md');
    expect(rankFiles(files, '', [], 2)).toHaveLength(2);
    expect(rankFiles(files, 'e', [], 1)).toHaveLength(1);
    expect(names('zzz')).toEqual([]);
  });
});
