import { describe, expect, it } from 'vitest';
import {
  forgetVisit,
  MAX_FOLLOWERS,
  pruneTransitions,
  recordTransition,
  recordVisit,
  suggest,
  suggestionScore,
  type SuggestInput,
  type Visits
} from './suggest';

const DAY = 24 * 60 * 60 * 1000;
const NOW = 100 * DAY;

const input = (overrides: Partial<SuggestInput>): SuggestInput => ({
  visits: {},
  transitions: {},
  after: null,
  exclude: null,
  folder: null,
  now: NOW,
  ...overrides
});

describe('recordVisit', () => {
  it('counts openings and remembers the latest', () => {
    let visits: Visits = {};
    visits = recordVisit(visits, '/a.md', 10);
    visits = recordVisit(visits, '/b.md', 20);
    visits = recordVisit(visits, '/a.md', 30);
    expect(visits).toEqual({ '/a.md': { opens: 2, last: 30 }, '/b.md': { opens: 1, last: 20 } });
  });

  it('forgets the documents left alone the longest beyond the limit', () => {
    let visits: Visits = {};
    for (const [index, name] of ['a', 'b', 'c'].entries())
      visits = recordVisit(visits, name, index, 2);
    expect(Object.keys(visits).sort()).toEqual(['b', 'c']);
    visits = recordVisit(visits, 'b', 9, 2);
    visits = recordVisit(visits, 'd', 10, 2);
    expect(Object.keys(visits).sort()).toEqual(['b', 'd']);
  });

  it('does not change what it was given', () => {
    const visits: Visits = { a: { opens: 1, last: 1 } };
    recordVisit(visits, 'a', 2);
    expect(visits).toEqual({ a: { opens: 1, last: 1 } });
  });
});

describe('recordTransition', () => {
  it('counts what was opened after what', () => {
    let transitions = recordTransition({}, 'a', 'b');
    transitions = recordTransition(transitions, 'a', 'b');
    transitions = recordTransition(transitions, 'a', 'c');
    transitions = recordTransition(transitions, 'b', 'a');
    expect(transitions).toEqual({ a: { b: 2, c: 1 }, b: { a: 1 } });
  });

  it('ignores a document following itself', () => {
    const transitions = { a: { b: 1 } };
    expect(recordTransition(transitions, 'a', 'a')).toBe(transitions);
  });

  it('keeps only the commonest followers', () => {
    let transitions = {};
    for (let i = 0; i < MAX_FOLLOWERS + 3; i++) {
      transitions = recordTransition(transitions, 'a', `f${i}`);
      if (i < 2) transitions = recordTransition(transitions, 'a', `f${i}`);
    }
    const followers = (transitions as Record<string, Record<string, number>>).a;
    expect(Object.keys(followers)).toHaveLength(MAX_FOLLOWERS);
    expect(followers.f0).toBe(2);
    expect(followers.f1).toBe(2);
  });
});

describe('forgetting', () => {
  it('removes a document and what was known around it', () => {
    const visits = forgetVisit({ a: { opens: 1, last: 1 }, b: { opens: 1, last: 2 } }, 'a');
    expect(visits).toEqual({ b: { opens: 1, last: 2 } });
    const transitions = { a: { b: 1 }, b: { a: 2, c: 1 }, c: { a: 1 } };
    expect(pruneTransitions(transitions, { ...visits, c: { opens: 1, last: 3 } })).toEqual({
      b: { c: 1 }
    });
  });
});

describe('suggest', () => {
  it('has nothing to offer without history', () => {
    expect(suggest(input({}))).toEqual([]);
    expect(suggestionScore('/a.md', input({}))).toBe(0);
  });

  it('prefers what is opened often', () => {
    const visits = { often: { opens: 9, last: NOW - DAY }, once: { opens: 1, last: NOW - DAY } };
    expect(suggest(input({ visits }))).toEqual(['often', 'once']);
  });

  it('prefers what was opened lately, halving the weight every week', () => {
    const visits = {
      old: { opens: 3, last: NOW - 30 * DAY },
      fresh: { opens: 3, last: NOW - DAY }
    };
    expect(suggest(input({ visits }))).toEqual(['fresh', 'old']);
    const today = suggestionScore('a', input({ visits: { a: { opens: 3, last: NOW } } }));
    const lastWeek = suggestionScore(
      'a',
      input({ visits: { a: { opens: 3, last: NOW - 7 * DAY } } })
    );
    expect(lastWeek).toBeCloseTo(today / 2);
    // A clock that went backwards does not make a document more attractive.
    expect(suggestionScore('a', input({ visits: { a: { opens: 3, last: NOW + DAY } } }))).toBe(
      today
    );
  });

  it('lets an old favourite beat a single recent opening', () => {
    const visits = {
      favourite: { opens: 40, last: NOW - 10 * DAY },
      glance: { opens: 1, last: NOW }
    };
    expect(suggest(input({ visits }))[0]).toBe('favourite');
  });

  it('ranks what usually follows the current document first', () => {
    const visits = {
      '/n/plan.md': { opens: 2, last: NOW - 5 * DAY },
      '/n/log.md': { opens: 3, last: NOW - DAY },
      '/n/todo.md': { opens: 2, last: NOW - 5 * DAY }
    };
    const transitions = { '/n/todo.md': { '/n/plan.md': 4, '/n/log.md': 1 } };
    expect(suggest(input({ visits, transitions }))[0]).toBe('/n/log.md');
    expect(
      suggest(input({ visits, transitions, after: '/n/todo.md', exclude: '/n/todo.md' }))
    ).toEqual(['/n/plan.md', '/n/log.md']);
    // A document nothing is known to follow changes nothing.
    expect(suggest(input({ visits, transitions, after: '/n/log.md' }))[0]).toBe('/n/log.md');
  });

  it('favours the open workspace when the rest is equal', () => {
    const visits = {
      '/other/a.md': { opens: 2, last: NOW },
      '/here/b.md': { opens: 2, last: NOW }
    };
    expect(suggest(input({ visits }))).toEqual(['/here/b.md', '/other/a.md']);
    expect(suggest(input({ visits, folder: '/other' }))).toEqual(['/other/a.md', '/here/b.md']);
  });

  it('breaks ties by the latest opening, leaves out the excluded and respects the limit', () => {
    const visits: Visits = {};
    for (let i = 0; i < 6; i++) visits[`f${i}`] = { opens: 1, last: NOW };
    expect(suggest(input({ visits }))).toEqual(['f0', 'f1', 'f2']);
    expect(suggest(input({ visits, exclude: 'f1', limit: 2 }))).toEqual(['f0', 'f2']);
    expect(suggest(input({ visits, limit: 10 }))).toHaveLength(6);
  });
});
