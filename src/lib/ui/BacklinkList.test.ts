// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import BacklinkList from './BacklinkList.svelte';

describe('BacklinkList', () => {
  it('says so when nothing links to the document', () => {
    render(BacklinkList, { items: [], onopen: vi.fn() });
    expect(screen.getByRole('region', { name: 'Linked from' })).toHaveTextContent(
      'No other document links here.'
    );
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('lists the documents with their folder and opens the one pressed', async () => {
    const onopen = vi.fn();
    render(BacklinkList, {
      items: [
        { name: 'a.md', path: '/w/a.md', location: '' },
        { name: 'b.md', path: '/w/notes/b.md', location: 'notes' }
      ],
      onopen
    });
    expect(screen.getAllByRole('button').map((button) => button.textContent?.trim())).toEqual([
      'a.md',
      'b.md notes'
    ]);
    await fireEvent.click(screen.getByRole('button', { name: /b\.md/ }));
    expect(onopen).toHaveBeenCalledWith('/w/notes/b.md');
  });
});
