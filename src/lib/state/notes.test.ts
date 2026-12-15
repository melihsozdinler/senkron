import { describe, expect, it } from 'vitest';
import { parseNotes, serializeNotes, type Note } from '$lib/core/notes';
import { MemoryPlatform } from '$lib/platform/memory';
import { FolderNotes, Notes } from './notes.svelte';

const TEXT = 'Hello brave new world';
const SIDECAR = '/w/a.md.notes.json';

const comment: Note = {
  id: 'c1',
  text: 'Which one?',
  created: '2026-12-14T10:00:00.000Z',
  updated: null,
  anchor: { from: 6, to: 11, quote: 'brave', before: 'Hello ', after: ' new world' }
};

function setup(files: Record<string, string> = {}) {
  const platform = new MemoryPlatform({ '/w/a.md': TEXT, ...files });
  const errors: unknown[] = [];
  const notes = new Notes(platform, (error) => errors.push(error));
  const stored = (path = SIDECAR) => parseNotes(platform.files.get(path) ?? 'missing');
  return { platform, notes, errors, stored };
}

describe('opening', () => {
  it('starts without notes when the document has no notes file', async () => {
    const { notes, platform } = setup();
    await notes.open('/w/a.md', () => TEXT);
    expect(notes.items).toEqual([]);
    expect(notes.path).toBe(SIDECAR);
    expect(notes.problem).toBeNull();
    expect(platform.writes).toEqual([]);
  });

  it('reads the notes and finds their text in the document', async () => {
    const { notes, platform } = setup({ [SIDECAR]: serializeNotes([comment]) });
    await notes.open('/w/a.md', () => `# Title\n\n${TEXT}`);
    expect(notes.items).toEqual([{ ...comment, range: { from: 15, to: 20 } }]);
    expect(platform.writes).toEqual([]);
  });

  it('keeps notes in memory for a document without a file', async () => {
    const { notes, platform } = setup();
    await notes.open(null, () => '');
    expect(notes.path).toBeNull();
    expect(notes.add('Remember the title', null, '')).not.toBeNull();
    expect(notes.items).toHaveLength(1);
    expect(platform.writes).toEqual([]);
  });

  it('switches notes off when the file cannot be used, and leaves it alone', async () => {
    const { notes, platform } = setup({ [SIDECAR]: '{"version":7,"notes":[]}' });
    await notes.open('/w/a.md', () => TEXT);
    expect(notes.problem).toBe('Unknown notes format');
    expect(notes.add('A note', null, TEXT)).toBeNull();
    notes.edit('x', 'y', TEXT);
    notes.remove('x', TEXT);
    await notes.settle(TEXT);
    await notes.follow('/w/b.md', TEXT);
    expect(platform.files.get(SIDECAR)).toBe('{"version":7,"notes":[]}');
    expect(platform.writes).toEqual([]);

    // The next document starts afresh.
    await notes.open('/w/other.md', () => '');
    expect(notes.problem).toBeNull();
  });

  it('reports a file that cannot be read', async () => {
    const { notes, platform } = setup({ [SIDECAR]: serializeNotes([comment]) });
    platform.failNext = 'denied';
    await notes.open('/w/a.md', () => TEXT);
    expect(notes.problem).toBe('denied');
    expect(notes.items).toEqual([]);
  });

  it('shows only the notes of the document opened last', async () => {
    const { notes } = setup({
      [SIDECAR]: serializeNotes([comment]),
      '/w/b.md.notes.json': '{'
    });
    const first = notes.open('/w/a.md', () => TEXT);
    const second = notes.open('/w/b.md', () => 'B');
    const third = notes.open('/w/c.md', () => 'C');
    await Promise.all([first, second, third]);
    expect(notes.items).toEqual([]);
    expect(notes.problem).toBeNull();
    expect(notes.path).toBe('/w/c.md.notes.json');
  });

  it('keeps a note written while the file was being read', async () => {
    const { notes, stored } = setup({ [SIDECAR]: serializeNotes([comment]) });
    const opening = notes.open('/w/a.md', () => TEXT);
    notes.add('Quick thought', null, TEXT);
    await opening;
    await notes.settle(TEXT);
    expect(notes.items.map((note) => note.text)).toEqual(['Which one?', 'Quick thought']);
    expect(stored().map((note) => note.text)).toEqual(['Which one?', 'Quick thought']);
  });
});

describe('writing', () => {
  it('stores a comment with the text it is on', async () => {
    const { notes, stored } = setup();
    await notes.open('/w/a.md', () => TEXT);
    const added = notes.add('  Which one?  ', { from: 6, to: 11 }, TEXT);
    await notes.settle(TEXT);
    expect(added).toMatchObject({ text: 'Which one?', range: { from: 6, to: 11 } });
    expect(stored()).toEqual([
      {
        id: added!.id,
        text: 'Which one?',
        created: added!.created,
        updated: null,
        anchor: { from: 6, to: 11, quote: 'brave', before: 'Hello ', after: ' new world' }
      }
    ]);
  });

  it('ignores an empty note', async () => {
    const { notes, platform } = setup();
    await notes.open('/w/a.md', () => TEXT);
    expect(notes.add('   ', null, TEXT)).toBeNull();
    await notes.settle(TEXT);
    expect(platform.writes).toEqual([]);
  });

  it('changes the text of a note', async () => {
    const { notes, stored, platform } = setup({ [SIDECAR]: serializeNotes([comment]) });
    await notes.open('/w/a.md', () => TEXT);
    notes.edit('c1', 'This one.', TEXT);
    notes.edit('c1', '  ', TEXT);
    await notes.settle(TEXT);
    expect(stored()[0].text).toBe('This one.');
    expect(stored()[0].updated).not.toBeNull();
    // The same text again is not a change.
    const writes = platform.writes.length;
    const updated = notes.items[0].updated;
    notes.edit('c1', 'This one.', TEXT);
    await notes.settle(TEXT);
    expect(notes.items[0].updated).toBe(updated);
    expect(platform.writes).toHaveLength(writes);
  });

  it('puts the notes file in the trash with the last note', async () => {
    const { notes, platform } = setup({ [SIDECAR]: serializeNotes([comment]) });
    await notes.open('/w/a.md', () => TEXT);
    notes.remove('c1', TEXT);
    await notes.settle(TEXT);
    expect(notes.items).toEqual([]);
    expect(platform.trashed).toEqual([SIDECAR]);
    expect(platform.files.has(SIDECAR)).toBe(false);
    // Nothing is left to remove a second time.
    await notes.settle(TEXT);
    expect(platform.trashed).toEqual([SIDECAR]);
  });

  it('follows the comments through edits and stores where they are on save', async () => {
    const { notes, stored, platform } = setup({ [SIDECAR]: serializeNotes([comment]) });
    await notes.open('/w/a.md', () => TEXT);
    const first = notes.items;
    notes.move([{ id: 'c1', from: 6, to: 11 }]);
    expect(notes.items).toBe(first);

    notes.move([{ id: 'c1', from: 9, to: 14 }]);
    expect(notes.items[0].range).toEqual({ from: 9, to: 14 });
    expect(platform.writes).toEqual([]);
    await notes.settle(`-- ${TEXT}`);
    expect(stored()[0].anchor).toMatchObject({ from: 9, to: 14, quote: 'brave' });
  });

  it('finds a comment again when its text comes back', async () => {
    const { notes } = setup({ [SIDECAR]: serializeNotes([comment]) });
    await notes.open('/w/a.md', () => TEXT);
    notes.move([]);
    expect(notes.items[0].range).toBeNull();
    await notes.settle('Hello new world');
    expect(notes.items[0].range).toBeNull();
    await notes.settle(`> ${TEXT}`);
    expect(notes.items[0].range).toEqual({ from: 8, to: 13 });
  });

  it('reports a notes file that cannot be written', async () => {
    const { notes, platform, errors } = setup();
    await notes.open('/w/a.md', () => TEXT);
    platform.failNext = 'disk full';
    notes.add('A note', null, TEXT);
    await notes.settle(TEXT);
    expect(errors.map(String)).toEqual(['Error: disk full']);
    // The next change tries again.
    expect(platform.files.has(SIDECAR)).toBe(true);
  });

  it('does not write the notes of one document into the file of the next', async () => {
    const { notes, platform } = setup();
    await notes.open('/w/a.md', () => TEXT);
    notes.add('For A', null, TEXT);
    const opening = notes.open('/w/b.md', () => 'B');
    await opening;
    expect(platform.files.has(SIDECAR)).toBe(false);
    expect(platform.files.has('/w/b.md.notes.json')).toBe(false);
  });
});

describe('following the document', () => {
  it('writes the notes once the document has a file', async () => {
    const { notes, stored } = setup();
    await notes.open(null, () => '');
    notes.add('Remember the title', null, '');
    await notes.follow('/w/new.md', 'text');
    expect(notes.path).toBe('/w/new.md.notes.json');
    expect(stored('/w/new.md.notes.json').map((note) => note.text)).toEqual(['Remember the title']);
  });

  it('stays with a renamed document without writing again', async () => {
    const { notes, platform } = setup({ [SIDECAR]: serializeNotes([comment]) });
    await notes.open('/w/a.md', () => TEXT);
    await platform.renameEntry(SIDECAR, '/w/b.md.notes.json');
    await notes.follow('/w/b.md', TEXT);
    await notes.follow('/w/b.md', TEXT);
    expect(platform.writes).toEqual([]);
    notes.edit('c1', 'Changed', TEXT);
    await notes.settle(TEXT);
    expect(platform.writes.map((write) => write.path)).toEqual(['/w/b.md.notes.json']);
  });

  it('replaces the notes of a document that was written over', async () => {
    const other = serializeNotes([{ ...comment, id: 'old', text: 'Old' }]);
    const { notes, platform, stored } = setup({
      [SIDECAR]: serializeNotes([comment]),
      '/w/b.md.notes.json': other,
      '/w/c.md.notes.json': other
    });
    await notes.open('/w/a.md', () => TEXT);
    await notes.follow('/w/b.md', TEXT);
    expect(stored('/w/b.md.notes.json').map((note) => note.id)).toEqual(['c1']);
    // The first file is still the notes of the first document.
    expect(stored().map((note) => note.id)).toEqual(['c1']);

    notes.remove('c1', TEXT);
    await notes.settle(TEXT);
    await notes.follow('/w/c.md', TEXT);
    expect(platform.trashed).toEqual(['/w/b.md.notes.json', '/w/c.md.notes.json']);
  });

  it('reports what goes wrong on the way', async () => {
    const { notes, platform, errors } = setup();
    await notes.open(null, () => '');
    notes.add('A note', null, '');
    platform.failNext = 'denied';
    await notes.follow('/w/new.md', '');
    expect(errors.map(String)).toEqual(['Error: denied']);
  });

  it('is dropped when another document was opened meanwhile', async () => {
    const { notes, platform } = setup();
    await notes.open(null, () => '');
    notes.add('A note', null, '');
    const following = notes.follow('/w/new.md', '');
    await notes.open('/w/a.md', () => TEXT);
    await following;
    expect(platform.writes).toEqual([]);
  });
});

describe('resolving', () => {
  it('marks a note as dealt with in the notes file, and opens it again', async () => {
    const { notes, stored } = setup({ [SIDECAR]: serializeNotes([comment]) });
    await notes.open('/w/a.md', () => TEXT);
    notes.resolve('c1', true, TEXT);
    await notes.settle(TEXT);
    expect(notes.items[0].resolved).toBe(true);
    expect(stored()[0]).toMatchObject({ id: 'c1', resolved: true });

    const before = notes.items;
    notes.resolve('c1', true, TEXT);
    expect(notes.items[0]).toBe(before[0]);

    notes.resolve('c1', false, TEXT);
    await notes.settle(TEXT);
    expect(stored()).toEqual([comment]);
  });

  it('does nothing while the notes file cannot be used', async () => {
    const { notes, platform } = setup({ [SIDECAR]: 'broken' });
    await notes.open('/w/a.md', () => TEXT);
    notes.resolve('c1', true, TEXT);
    await notes.settle(TEXT);
    expect(platform.files.get(SIDECAR)).toBe('broken');
  });
});

describe('ready', () => {
  it('settles once the notes of the document were read', async () => {
    const { notes } = setup({ [SIDECAR]: serializeNotes([comment]) });
    void notes.open('/w/a.md', () => TEXT);
    expect(notes.items).toEqual([]);
    await notes.ready;
    expect(notes.items).toHaveLength(1);
    void notes.open(null, () => '');
    await notes.ready;
    expect(notes.items).toEqual([]);
  });
});

describe('FolderNotes', () => {
  const files = {
    '/w/b.md': 'B',
    '/w/sub/c.md': 'C',
    '/w/bad.md': 'X',
    [SIDECAR]: serializeNotes([comment]),
    '/w/sub/c.md.notes.json': serializeNotes([{ ...comment, id: 'c2' }]),
    '/w/bad.md.notes.json': 'not json',
    '/w/b.md.notes.json': serializeNotes([])
  };
  const paths = ['/w/a.md', '/w/b.md', '/w/bad.md', '/w/sub/c.md'];

  it('reads the notes of every document that has some, skipping files it cannot read', async () => {
    const { platform } = setup(files);
    const folder = new FolderNotes(platform);
    const reading = folder.load(paths);
    expect(folder.loading).toBe(true);
    await reading;
    expect(folder.loading).toBe(false);
    expect(folder.items.map((doc) => [doc.path, doc.notes.map((note) => note.id)])).toEqual([
      ['/w/a.md', ['c1']],
      ['/w/sub/c.md', ['c2']]
    ]);
  });

  it('shows only what the latest reading found', async () => {
    const { platform } = setup(files);
    const folder = new FolderNotes(platform);
    const first = folder.load(paths);
    const second = folder.load(['/w/sub/c.md']);
    await Promise.all([first, second]);
    expect(folder.items.map((doc) => doc.path)).toEqual(['/w/sub/c.md']);
    expect(folder.loading).toBe(false);
  });

  it('forgets everything when cleared, also while reading', async () => {
    const { platform } = setup(files);
    const folder = new FolderNotes(platform);
    await folder.load(paths);
    const reading = folder.load(paths);
    folder.clear();
    await reading;
    expect(folder.items).toEqual([]);
    expect(folder.loading).toBe(false);
  });
});
