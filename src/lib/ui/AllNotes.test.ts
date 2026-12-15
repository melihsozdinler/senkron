// @vitest-environment jsdom
import { fireEvent, render, screen, within } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import type { DocNotes, Note } from '$lib/core/notes';
import AllNotes from './AllNotes.svelte';

const note = (id: string, text: string, quote: string | null, resolved = false): Note => ({
  id,
  text,
  created: '2026-12-14T10:00:00.000Z',
  updated: null,
  anchor: quote === null ? null : { from: 0, to: quote.length, quote, before: '', after: '' },
  ...(resolved ? { resolved: true as const } : {})
});

const ITEMS: DocNotes[] = [
  { path: '/w/a.md', notes: [note('a1', 'About A', null), note('a2', 'Old', 'done', true)] },
  { path: '/w/sub/deep/b.md', notes: [note('b1', 'Why brave?', 'brave new')] },
  { path: '/w/c.md', notes: [note('c1', 'Settled', null, true)] }
];

function setup(props: Partial<Parameters<typeof render<typeof AllNotes>>[1]> = {}) {
  const onopen = vi.fn();
  render(AllNotes, { items: ITEMS, loading: false, root: '/w', onopen, ...props });
  return { onopen };
}

const sections = () => screen.getAllByRole('region');

describe('AllNotes', () => {
  it('lists the open notes of each document, with where the document is', () => {
    setup();
    expect(sections().map((section) => section.getAttribute('aria-label'))).toEqual([
      'a.md',
      'b.md'
    ]);
    expect(within(sections()[0]).getAllByRole('listitem')).toHaveLength(1);
    expect(sections()[1].querySelector('.place')).toHaveTextContent('sub/deep');
    expect(sections()[0].querySelector('.place')).toBeNull();
    expect(within(sections()[1]).getByText('brave new')).toBeInTheDocument();
  });

  it('opens a document, or a document at one of its notes', async () => {
    const { onopen } = setup();
    await fireEvent.click(within(sections()[1]).getByRole('button', { name: /^b\.md/ }));
    expect(onopen).toHaveBeenLastCalledWith('/w/sub/deep/b.md', null);
    await fireEvent.click(within(sections()[1]).getByRole('button', { name: /Why brave/ }));
    expect(onopen).toHaveBeenLastCalledWith('/w/sub/deep/b.md', ITEMS[1].notes[0]);
  });

  it('shows resolved notes when asked to', async () => {
    setup();
    await fireEvent.click(screen.getByRole('checkbox', { name: 'Show resolved (2)' }));
    expect(sections()).toHaveLength(3);
    expect(within(sections()[0]).getAllByRole('listitem')[1]).toHaveClass('resolved');
  });

  it('says so when there is nothing to list, or not yet', () => {
    const { rerender } = render(AllNotes, {
      items: [],
      loading: true,
      root: null,
      onopen: vi.fn()
    });
    expect(screen.getByText('Reading notes…')).toBeInTheDocument();
    void rerender({ items: [], loading: false });
  });

  it('says that a folder has no notes', () => {
    setup({ items: [] });
    expect(screen.getByText('No notes in this folder yet.')).toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).toBeNull();
  });

  it('shows the whole path of a document outside the folder', () => {
    setup({ items: [{ path: '/else/x.md', notes: [note('x', 'X', null)] }], root: '/w' });
    expect(sections()[0].querySelector('.place')).toHaveTextContent('else');
  });
});
