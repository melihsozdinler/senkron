import { describe, expect, it } from 'vitest';
import {
  addRecent,
  DEFAULT_SETTINGS,
  MAX_POSITIONS,
  MAX_RECENT,
  parseSettings,
  rememberPosition
} from './settings';

describe('parseSettings', () => {
  it('returns defaults when nothing is stored', () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
  });

  it('reads stored values', () => {
    const stored = {
      mode: 'source',
      sidebar: false,
      language: 'tr',
      autoSave: true,
      focusMode: true,
      typewriter: true,
      lastFolder: '/w',
      lastFile: '/w/a.md',
      recentFolders: ['/w', '/x'],
      recentFiles: ['/w/a.md'],
      positions: { '/w/a.md': 42 }
    };
    expect(parseSettings(JSON.stringify(stored))).toEqual(stored);
  });

  it.each(['not json', '[]', 'null', '42', '"text"'])('falls back to defaults for %s', (raw) => {
    expect(parseSettings(raw)).toEqual(DEFAULT_SETTINGS);
  });

  it('ignores fields of the wrong type', () => {
    const raw = JSON.stringify({
      mode: 'fancy',
      sidebar: 'yes',
      language: 'xx',
      autoSave: 'yes',
      focusMode: 1,
      typewriter: null,
      lastFolder: 7,
      lastFile: {},
      recentFolders: 'x',
      recentFiles: 3,
      positions: 'no'
    });
    expect(parseSettings(raw)).toEqual(DEFAULT_SETTINGS);
  });

  it('drops invalid recent entries and caps the list', () => {
    const many = Array.from({ length: 9 }, (_, i) => `/f${i}`);
    const parsed = parseSettings(JSON.stringify({ recentFolders: [1, null, ...many] }));
    expect(parsed.recentFolders).toEqual(many.slice(0, MAX_RECENT));
  });
});

describe('addRecent', () => {
  it('puts the folder first and removes an older duplicate', () => {
    expect(addRecent(['/a', '/b'], '/c')).toEqual(['/c', '/a', '/b']);
    expect(addRecent(['/a', '/b'], '/b')).toEqual(['/b', '/a']);
  });

  it('keeps at most the newest few', () => {
    const full = ['/1', '/2', '/3', '/4', '/5'];
    expect(addRecent(full, '/new')).toEqual(['/new', '/1', '/2', '/3', '/4']);
  });
});

describe('stored positions', () => {
  it('keeps only whole, non-negative numbers', () => {
    const parsed = parseSettings(
      JSON.stringify({ positions: { '/a.md': 5, '/b.md': -1, '/c.md': 1.5, '/d.md': 'x', '/e.md': 0 } })
    );
    expect(parsed.positions).toEqual({ '/a.md': 5, '/e.md': 0 });
  });

  it('ignores a positions value that is not an object', () => {
    expect(parseSettings(JSON.stringify({ positions: null })).positions).toEqual({});
  });
});

describe('rememberPosition', () => {
  it('adds or updates a file, moving it to the newest end', () => {
    expect(rememberPosition({ '/a.md': 1, '/b.md': 2 }, '/a.md', 9)).toEqual({ '/b.md': 2, '/a.md': 9 });
    expect(Object.keys(rememberPosition({ '/a.md': 1 }, '/b.md', 2))).toEqual(['/a.md', '/b.md']);
  });

  it('forgets the oldest file beyond the limit', () => {
    let positions: Record<string, number> = {};
    for (let i = 0; i < MAX_POSITIONS + 5; i++) positions = rememberPosition(positions, `/f${i}.md`, i);
    expect(Object.keys(positions)).toHaveLength(MAX_POSITIONS);
    expect(positions['/f0.md']).toBeUndefined();
    expect(positions[`/f${MAX_POSITIONS + 4}.md`]).toBe(MAX_POSITIONS + 4);
  });

  it('lets addRecent use a custom limit', () => {
    expect(addRecent(['/a', '/b', '/c'], '/d', 2)).toEqual(['/d', '/a']);
  });
});
