import { describe, expect, it } from 'vitest';
import {
  addRecent,
  clampSidebar,
  MAX_SIDEBAR_WIDTH,
  MIN_SIDEBAR_WIDTH,
  SIDEBAR_WIDTH,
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
      sidebarWidth: 22.5,
      language: 'tr',
      autoSave: true,
      focusMode: true,
      typewriter: true,
      spellcheck: false,
      exportNotes: true,
      assistant: true,
      shows: 'media',
      toured: true,
      uiScale: 1.25,
      zooms: { '/w/a.md': 1.5 },
      lastFolder: '/w',
      lastFile: '/w/a.md',
      recentFolders: ['/w', '/x'],
      recentFiles: ['/w/a.md'],
      positions: { '/w/a.md': 42 },
      workspaceFiles: { '/w': '/w/a.md' },
      visits: { '/w/a.md': { opens: 3, last: 1000 }, '/w/b.md': { opens: 1, last: 2000 } },
      transitions: { '/w/a.md': { '/w/b.md': 2 } }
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
      sidebarWidth: 'wide',
      language: 'xx',
      autoSave: 'yes',
      focusMode: 1,
      typewriter: null,
      spellcheck: 'no',
      exportNotes: 'yes',
      assistant: 1,
      shows: 'everything',
      toured: 'yes',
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
    const full = ['/1', '/2', '/3', '/4', '/5', '/6', '/7', '/8'];
    expect(addRecent(full, '/new')).toEqual(['/new', '/1', '/2', '/3', '/4', '/5', '/6', '/7']);
    expect(addRecent(full, '/new', 2)).toEqual(['/new', '/1']);
  });
});

describe('stored positions', () => {
  it('keeps only whole, non-negative numbers', () => {
    const parsed = parseSettings(
      JSON.stringify({
        positions: { '/a.md': 5, '/b.md': -1, '/c.md': 1.5, '/d.md': 'x', '/e.md': 0 }
      })
    );
    expect(parsed.positions).toEqual({ '/a.md': 5, '/e.md': 0 });
  });

  it('ignores a positions value that is not an object', () => {
    expect(parseSettings(JSON.stringify({ positions: null })).positions).toEqual({});
  });
});

describe('rememberPosition', () => {
  it('adds or updates a file, moving it to the newest end', () => {
    expect(rememberPosition({ '/a.md': 1, '/b.md': 2 }, '/a.md', 9)).toEqual({
      '/b.md': 2,
      '/a.md': 9
    });
    expect(Object.keys(rememberPosition({ '/a.md': 1 }, '/b.md', 2))).toEqual(['/a.md', '/b.md']);
  });

  it('forgets the oldest file beyond the limit', () => {
    let positions: Record<string, number> = {};
    for (let i = 0; i < MAX_POSITIONS + 5; i++)
      positions = rememberPosition(positions, `/f${i}.md`, i);
    expect(Object.keys(positions)).toHaveLength(MAX_POSITIONS);
    expect(positions['/f0.md']).toBeUndefined();
    expect(positions[`/f${MAX_POSITIONS + 4}.md`]).toBe(MAX_POSITIONS + 4);
  });

  it('lets addRecent use a custom limit', () => {
    expect(addRecent(['/a', '/b', '/c'], '/d', 2)).toEqual(['/d', '/a']);
  });
});

describe('stored history', () => {
  it('drops malformed visits, transitions and workspace documents', () => {
    const parsed = parseSettings(
      JSON.stringify({
        recentFolders: ['/w'],
        workspaceFiles: { '/w': '/w/a.md', '/gone': '/gone/a.md', '/w2': 7 },
        visits: {
          '/w/a.md': { opens: 2, last: 5 },
          '/w/bad.md': { opens: 'many', last: 5 },
          '/w/neg.md': { opens: 1, last: -1 },
          '/w/text.md': 'yes',
          '/w/none.md': null
        },
        transitions: {
          '/w/a.md': { '/w/a.md': 1, '/w/unknown.md': 3, '/w/text.md': 'x' },
          '/w/unknown.md': { '/w/a.md': 2 },
          '/w/odd.md': 5
        }
      })
    );
    expect(parsed.workspaceFiles).toEqual({ '/w': '/w/a.md' });
    expect(parsed.visits).toEqual({ '/w/a.md': { opens: 2, last: 5 } });
    expect(parsed.transitions).toEqual({ '/w/a.md': { '/w/a.md': 1 } });
  });

  it('ignores history of the wrong shape altogether', () => {
    const parsed = parseSettings(
      JSON.stringify({ workspaceFiles: [], visits: 'x', transitions: [1] })
    );
    expect(parsed.workspaceFiles).toEqual({});
    expect(parsed.visits).toEqual({});
    expect(parsed.transitions).toEqual({});
  });
});

describe('stored zoom', () => {
  it('keeps valid scales and drops the rest', () => {
    const parsed = parseSettings(
      JSON.stringify({
        uiScale: 99,
        zooms: { '/a.md': 1.5, '/b.md': 'big', '/c.md': 1, '/d.md': 0.01, '/e.md': -2 }
      })
    );
    expect(parsed.uiScale).toBe(3);
    expect(parsed.zooms).toEqual({ '/a.md': 1.5, '/d.md': 0.5 });
    expect(parseSettings(JSON.stringify({ uiScale: 'x', zooms: [2] })).zooms).toEqual({});
  });
});

describe('clampSidebar', () => {
  it('keeps a width within reach, rounded to a tenth', () => {
    expect(clampSidebar(20.26)).toBe(20.3);
    expect(clampSidebar(2)).toBe(MIN_SIDEBAR_WIDTH);
    expect(clampSidebar(500)).toBe(MAX_SIDEBAR_WIDTH);
  });

  it('falls back to the usual width for anything else', () => {
    for (const value of [undefined, null, 'wide', NaN, Infinity]) {
      expect(clampSidebar(value)).toBe(SIDEBAR_WIDTH);
    }
  });
});
