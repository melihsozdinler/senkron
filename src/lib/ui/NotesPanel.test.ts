// @vitest-environment jsdom
import { fireEvent, render, screen, within } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import type { LiveNote } from '$lib/core/notes';
import NotesPanel from './NotesPanel.svelte';

const anchor = (from: number, quote: string) => ({
  from,
  to: from + quote.length,
  quote,
  before: '',
  after: ''
});

const NOTES: LiveNote[] = [
  {
    id: 'late',
    text: 'Second comment',
    created: '2026-12-14T10:00:00.000Z',
    updated: null,
    anchor: anchor(40, 'new world'),
    range: { from: 40, to: 49 }
  },
  {
    id: 'lost',
    text: 'Where did this go?',
    created: '2026-12-14T11:00:00.000Z',
    updated: null,
    anchor: anchor(5, 'removed words'),
    range: null
  },
  {
    id: 'early',
    text: 'First comment',
    created: '2026-12-14T12:00:00.000Z',
    updated: '2026-12-15T09:30:00.000Z',
    anchor: anchor(6, 'brave'),
    range: { from: 6, to: 11 }
  },
  {
    id: 'doc',
    text: 'About the whole thing\nin two lines',
    created: 'not a date',
    updated: null,
    anchor: null,
    range: null
  }
];

function setup(props: Partial<Parameters<typeof render<typeof NotesPanel>>[1]> = {}) {
  const handlers = {
    onadd: vi.fn(),
    onedit: vi.fn(),
    onremove: vi.fn(),
    onresolve: vi.fn(),
    onshow: vi.fn()
  };
  const view = render(NotesPanel, {
    notes: NOTES,
    selected: '',
    active: null,
    file: 'a.md.notes.json',
    problem: false,
    ...handlers,
    ...props
  });
  return { ...handlers, ...view };
}

const cards = () => screen.getAllByRole('listitem');
const box = () => screen.getByRole('textbox', { name: 'Write a note…' });

describe('NotesPanel', () => {
  it('lists document notes first, then comments as they come in the text', () => {
    setup();
    expect(cards().map((card) => card.dataset.note)).toEqual(['doc', 'early', 'late', 'lost']);
    expect(within(cards()[0]).getByText(/About the whole thing/)).toBeInTheDocument();
    expect(within(cards()[1]).getByRole('button', { name: 'brave' })).toBeInTheDocument();
    expect(screen.getByTestId('notes-file')).toHaveTextContent(
      'Kept in a.md.notes.json, next to the document'
    );
  });

  it('says when a comment lost its text, and shows the text it was on', () => {
    setup();
    const lost = cards()[3];
    expect(within(lost).getByText('removed words')).toBeInTheDocument();
    expect(
      within(lost).getByText('The commented text is no longer in the document')
    ).toBeInTheDocument();
    expect(within(lost).queryByRole('button', { name: 'removed words' })).toBeNull();
  });

  it('dates a note by its last change, and leaves out a date it cannot read', () => {
    setup();
    const times = cards().map((card) => card.querySelector('time') as HTMLTimeElement);
    expect(times[1]).toHaveAttribute('datetime', '2026-12-15T09:30:00.000Z');
    expect(times[1].textContent).toContain('2026');
    expect(times[0].textContent).toBe('');
  });

  it('marks the comment the cursor is in', () => {
    setup({ active: 'early' });
    expect(cards()[1]).toHaveClass('active');
    expect(cards()[2]).not.toHaveClass('active');
  });

  it('asks to show the text of a comment', async () => {
    const { onshow } = setup();
    await fireEvent.click(screen.getByRole('button', { name: 'new world' }));
    expect(onshow).toHaveBeenCalledWith(NOTES[0]);
  });

  it('adds a note about the document', async () => {
    const { onadd } = setup({ notes: [] });
    expect(screen.getByText(/No notes yet/)).toBeInTheDocument();
    const add = screen.getByRole('button', { name: 'Add note' });
    expect(add).toBeDisabled();
    await fireEvent.input(box(), { target: { value: '   ' } });
    expect(add).toBeDisabled();
    await fireEvent.submit(add.closest('form') as HTMLFormElement);
    expect(onadd).not.toHaveBeenCalled();

    await fireEvent.input(box(), { target: { value: 'Check the numbers' } });
    await fireEvent.click(add);
    expect(onadd).toHaveBeenCalledWith('Check the numbers');
    expect(box()).toHaveValue('');
  });

  it('offers a comment when text is selected, and shows that text', async () => {
    const { onadd } = setup({ selected: 'brave\nnew  world' });
    expect(screen.getByTestId('note-selection')).toHaveTextContent('brave new world');
    expect(screen.queryByRole('button', { name: 'Add note' })).toBeNull();
    await fireEvent.input(box(), { target: { value: 'Too bold' } });
    // Cmd/Ctrl+Enter sends it, plain Enter is a line break.
    const form = box().closest('form') as HTMLFormElement;
    form.requestSubmit = () => void fireEvent.submit(form);
    await fireEvent.keyDown(box(), { key: 'Enter' });
    expect(onadd).not.toHaveBeenCalled();
    await fireEvent.keyDown(box(), { key: 'Enter', ctrlKey: true });
    expect(onadd).toHaveBeenCalledWith('Too bold');
    expect(screen.getByRole('button', { name: 'Comment on selection' })).toBeDisabled();
  });

  it('rewrites a note', async () => {
    const { onedit } = setup();
    const card = cards()[1];
    await fireEvent.click(within(card).getByRole('button', { name: 'Edit' }));
    const edit = within(card).getByRole('textbox', { name: 'Edit' });
    expect(edit).toHaveValue('First comment');
    const save = within(card).getByRole('button', { name: 'Save' });
    await fireEvent.input(edit, { target: { value: ' ' } });
    expect(save).toBeDisabled();
    await fireEvent.submit(edit.closest('form') as HTMLFormElement);
    expect(onedit).not.toHaveBeenCalled();

    await fireEvent.input(edit, { target: { value: 'Better words' } });
    await fireEvent.click(save);
    expect(onedit).toHaveBeenCalledWith('early', 'Better words');
    expect(within(card).queryByRole('textbox')).toBeNull();
  });

  it('leaves a note as it was when the edit is cancelled', async () => {
    const { onedit } = setup();
    const card = cards()[0];
    await fireEvent.click(within(card).getByRole('button', { name: 'Edit' }));
    await fireEvent.click(within(card).getByRole('button', { name: 'Cancel' }));
    expect(within(card).queryByRole('textbox')).toBeNull();

    await fireEvent.click(within(card).getByRole('button', { name: 'Edit' }));
    // Escape in the box for a new note does nothing to the edit.
    await fireEvent.keyDown(box(), { key: 'Escape' });
    expect(within(card).getByRole('textbox')).toBeInTheDocument();
    await fireEvent.keyDown(within(card).getByRole('textbox'), { key: 'Escape' });
    expect(within(card).queryByRole('textbox')).toBeNull();
    expect(onedit).not.toHaveBeenCalled();
  });

  it('asks to delete a note', async () => {
    const { onremove } = setup();
    await fireEvent.click(within(cards()[2]).getByRole('button', { name: 'Delete' }));
    expect(onremove).toHaveBeenCalledWith('late');
  });

  it('says where the notes go for a document without a file', () => {
    setup({ notes: [], file: null });
    expect(screen.getByTestId('notes-file')).toHaveTextContent(
      'Notes are kept in a file next to the document once it is saved.'
    );
  });

  it('shows only the reason when the notes file cannot be used', () => {
    setup({ problem: true });
    expect(screen.getByRole('alert')).toHaveTextContent(
      'The notes file a.md.notes.json could not be read, so notes are switched off for this document.'
    );
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryAllByRole('listitem')).toEqual([]);
  });

  it('takes the focus when asked', async () => {
    const { rerender } = setup({ focusRequest: 0 });
    expect(box()).not.toHaveFocus();
    await rerender({ focusRequest: 1 });
    expect(box()).toHaveFocus();
  });
});

describe('resolved notes', () => {
  const withResolved = NOTES.map((note) =>
    note.id === 'early' ? { ...note, resolved: true as const } : note
  );

  it('asks to resolve a note', async () => {
    const { onresolve } = setup();
    expect(screen.queryByRole('checkbox')).toBeNull();
    await fireEvent.click(within(cards()[1]).getByRole('button', { name: 'Mark as resolved' }));
    expect(onresolve).toHaveBeenCalledWith('early', true);
  });

  it('keeps resolved notes out of the way until asked for, and can reopen them', async () => {
    const { onresolve } = setup({ notes: withResolved });
    expect(cards().map((card) => card.dataset.note)).toEqual(['doc', 'late', 'lost']);
    await fireEvent.click(screen.getByRole('checkbox', { name: 'Show resolved (1)' }));
    expect(cards().map((card) => card.dataset.note)).toEqual(['doc', 'early', 'late', 'lost']);
    expect(cards()[1]).toHaveClass('resolved');
    const reopen = within(cards()[1]).getByRole('button', { name: 'Reopen' });
    expect(reopen).toHaveAttribute('aria-pressed', 'true');
    await fireEvent.click(reopen);
    expect(onresolve).toHaveBeenCalledWith('early', false);
  });

  it('has no resolve button without a handler', () => {
    setup({ onresolve: undefined });
    expect(screen.queryByRole('button', { name: 'Mark as resolved' })).toBeNull();
  });
});
