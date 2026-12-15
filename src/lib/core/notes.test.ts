import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  anchorAt,
  attach,
  detach,
  excerpt,
  locate,
  moveNotes,
  notesPath,
  parseNotes,
  reattach,
  serializeNotes,
  sortNotes,
  type LiveNote,
  type Note,
  withOpenNotes,
  withResolved
} from './notes';

const note = (id: string, anchor: Note['anchor'] = null, created = '2026-12-14T10:00:00.000Z') => ({
  id,
  text: `text of ${id}`,
  created,
  updated: null,
  anchor
});

describe('notesPath', () => {
  it('carries the name of the document', () => {
    expect(notesPath('/w/plan.md')).toBe('/w/plan.md.notes.json');
  });
});

describe('anchorAt and locate', () => {
  const text = 'One two three. One two three. One two three.';

  it('remembers the text and what is around it', () => {
    expect(anchorAt('abc def ghi', { from: 4, to: 7 })).toEqual({
      from: 4,
      to: 7,
      quote: 'def',
      before: 'abc ',
      after: ' ghi'
    });
  });

  it('finds the text where it was', () => {
    const anchor = anchorAt(text, { from: 19, to: 22 });
    expect(locate(text, anchor)).toEqual({ from: 19, to: 22 });
  });

  it('follows text that moved', () => {
    const anchor = anchorAt('Intro. The budget is large.', { from: 11, to: 17 });
    expect(locate('A new first line.\nIntro. The budget is large.', anchor)).toEqual({
      from: 29,
      to: 35
    });
  });

  it('prefers the place with the same surroundings', () => {
    const anchor = anchorAt('alpha word beta. gamma word delta.', { from: 23, to: 27 });
    expect(locate('gamma word delta. alpha word beta.', anchor)).toEqual({ from: 6, to: 10 });
  });

  it('prefers the nearest place when the surroundings say nothing', () => {
    const anchor = { from: 20, to: 23, quote: 'two', before: '', after: '' };
    expect(locate(text, anchor)).toEqual({ from: 19, to: 22 });
  });

  it('gives up when the text is gone, or was empty', () => {
    expect(locate('nothing here', anchorAt(text, { from: 4, to: 7 }))).toBeNull();
    expect(locate(text, { from: 2, to: 2, quote: '', before: '', after: '' })).toBeNull();
  });

  it('always finds text that is still there', () => {
    fc.assert(
      fc.property(
        fc.string(),
        fc.string({ minLength: 1 }),
        fc.string(),
        fc.string(),
        (a, quote, b, extra) => {
          const anchor = anchorAt(a + quote + b, { from: a.length, to: a.length + quote.length });
          const changed = extra + a + quote + b;
          const found = locate(changed, anchor);
          expect(found).not.toBeNull();
          expect(changed.slice(found!.from, found!.to)).toBe(quote);
        }
      )
    );
  });
});

describe('live notes', () => {
  const text = 'Hello brave new world';
  const stored = [note('n'), note('c', anchorAt(text, { from: 6, to: 11 }))];

  it('places stored notes in the text', () => {
    expect(attach(stored, `> ${text}`).map((item) => item.range)).toEqual([
      null,
      { from: 8, to: 13 }
    ]);
    expect(attach(stored, 'Hello world').map((item) => item.range)).toEqual([null, null]);
  });

  it('takes over the positions of the editor', () => {
    const live = attach(stored, text);
    const moved = moveNotes(live, [{ id: 'c', from: 9, to: 14 }]);
    expect(moved[1].range).toEqual({ from: 9, to: 14 });
    expect(moved[0]).toBe(live[0]);
    // Nothing changes hands when nothing moved.
    expect(moveNotes(moved, [{ id: 'c', from: 9, to: 14 }])[1]).toBe(moved[1]);
    const lost = moveNotes(moved, []);
    expect(lost[1].range).toBeNull();
    expect(moveNotes(lost, [])[1]).toBe(lost[1]);
  });

  it('finds a lost comment again when its text is back', () => {
    const lost = moveNotes(attach(stored, text), []);
    expect(reattach(lost, 'still gone')[1].range).toBeNull();
    const back = reattach(lost, text);
    expect(back[1].range).toEqual({ from: 6, to: 11 });
    expect(reattach(back, 'brave')[1]).toBe(back[1]);
  });

  it('stores a comment with the text it is on now', () => {
    const live = moveNotes(attach(stored, text), [{ id: 'c', from: 0, to: 5 }]);
    const saved = detach(live, text);
    expect(saved[1].anchor).toMatchObject({ from: 0, to: 5, quote: 'Hello' });
    expect(saved[0]).toEqual(stored[0]);
    expect('range' in saved[0]).toBe(false);
    // A comment that lost its text keeps the last text it had.
    expect(detach(moveNotes(live, []), 'x')[1].anchor).toEqual(stored[1].anchor);
  });

  it('lists document notes first, then comments as they come in the text', () => {
    const live: LiveNote[] = [
      { ...note('lost', anchorAt(text, { from: 0, to: 1 })), range: null },
      { ...note('late', anchorAt(text, { from: 12, to: 15 })), range: { from: 12, to: 15 } },
      { ...note('doc2', null, '2026-12-15T10:00:00.000Z'), range: null },
      { ...note('early', anchorAt(text, { from: 0, to: 5 })), range: { from: 0, to: 5 } },
      { ...note('doc1'), range: null }
    ];
    expect(sortNotes(live).map((item) => item.id)).toEqual([
      'doc1',
      'doc2',
      'early',
      'late',
      'lost'
    ]);
    expect(live[0].id).toBe('lost');
  });
});

describe('the notes file', () => {
  const notes = [
    note('a'),
    {
      ...note('b', { from: 1, to: 4, quote: 'ell', before: 'h', after: 'o' }),
      updated: '2026-12-15T08:00:00.000Z'
    }
  ];

  it('is read back as it was written', () => {
    const raw = serializeNotes(notes);
    expect(raw.endsWith('}\n')).toBe(true);
    expect(parseNotes(raw)).toEqual(notes);
  });

  it('fills in what an older or hand-written file leaves out', () => {
    const raw = JSON.stringify({
      version: 1,
      notes: [{ id: 'a', text: 't', created: 'c', anchor: { from: 0, to: 1, quote: 'x' } }]
    });
    expect(parseNotes(raw)).toEqual([
      {
        id: 'a',
        text: 't',
        created: 'c',
        updated: null,
        anchor: { from: 0, to: 1, quote: 'x', before: '', after: '' }
      }
    ]);
  });

  it.each([
    ['not JSON', '{'],
    ['a list', '[]'],
    ['a newer version', '{"version":2,"notes":[]}'],
    ['notes that are not a list', '{"version":1,"notes":{}}'],
    ['a note that is not an object', '{"version":1,"notes":[1]}'],
    ['a note without text', '{"version":1,"notes":[{"id":"a","created":"c"}]}'],
    [
      'a broken anchor',
      '{"version":1,"notes":[{"id":"a","text":"t","created":"c","anchor":{"from":3,"to":1,"quote":"x"}}]}'
    ],
    [
      'an anchor that is not an object',
      '{"version":1,"notes":[{"id":"a","text":"t","created":"c","anchor":5}]}'
    ]
  ])('refuses %s', (_, raw) => {
    expect(() => parseNotes(raw)).toThrow();
  });
});

describe('excerpt', () => {
  it('flattens and shortens the commented text', () => {
    expect(excerpt('  two\n\nlines ')).toBe('two lines');
    expect(excerpt('abcdefghij', 6)).toBe('abcde…');
    expect(excerpt('abc def ghi', 9)).toBe('abc def…');
  });
});

describe('resolved notes', () => {
  const note = {
    id: 'n',
    text: 'Done?',
    created: '2026-12-14T10:00:00.000Z',
    updated: null,
    anchor: null
  };

  it('are stored with a flag that open notes do not carry', () => {
    const resolved = withResolved(note, true);
    expect(resolved).toEqual({ ...note, resolved: true });
    expect(parseNotes(serializeNotes([resolved, note]))).toEqual([resolved, note]);
    expect(serializeNotes([withResolved(resolved, false)])).toBe(serializeNotes([note]));
  });

  it('are read as open when the flag is anything but true', () => {
    const raw = JSON.stringify({ version: 1, notes: [{ ...note, resolved: 'yes' }] });
    expect(parseNotes(raw)).toEqual([note]);
  });
});

describe('withOpenNotes', () => {
  const note = (id: string) => ({
    id,
    text: id,
    created: '2026-12-14T10:00:00.000Z',
    updated: null,
    anchor: null
  });
  const folder = [
    { path: '/w/b.md', notes: [note('b1')] },
    { path: '/w/a.md', notes: [note('a1')] }
  ];

  it('lists the documents by path, with the open one as it is now', () => {
    expect(withOpenNotes(folder, '/w/a.md', [note('a1'), note('a2')])).toEqual([
      { path: '/w/a.md', notes: [note('a1'), note('a2')] },
      folder[0]
    ]);
    expect(withOpenNotes(folder, '/w/c.md', [note('c1')]).map((doc) => doc.path)).toEqual([
      '/w/a.md',
      '/w/b.md',
      '/w/c.md'
    ]);
  });

  it('leaves out documents without notes', () => {
    expect(withOpenNotes(folder, '/w/a.md', [])).toEqual([folder[0]]);
    expect(withOpenNotes(folder, null, []).map((doc) => doc.path)).toEqual(['/w/a.md', '/w/b.md']);
  });
});
