import { describe, expect, it } from 'vitest';
import { addRecent, DEFAULT_SETTINGS, MAX_RECENT, parseSettings } from './settings';

describe('parseSettings', () => {
  it('returns defaults when nothing is stored', () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
  });

  it('reads stored values', () => {
    const stored = {
      mode: 'source',
      sidebar: false,
      language: 'tr',
      lastFolder: '/w',
      recentFolders: ['/w', '/x']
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
      lastFolder: 7,
      recentFolders: 'x'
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
