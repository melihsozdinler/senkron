// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import TagList from './TagList.svelte';

const tags = [
  { tag: 'Plan', count: 2 },
  { tag: 'work/alpha', count: 1 }
];

describe('TagList', () => {
  it('shows every tag with the number of its documents', () => {
    render(TagList, { tags, active: null, onselect: vi.fn() });
    const group = screen.getByRole('group', { name: 'Tags' });
    expect(group).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '#Plan 2' })).toHaveAttribute(
      'aria-pressed',
      'false'
    );
    expect(screen.getByRole('button', { name: '#work/alpha 1' })).toHaveAttribute(
      'title',
      'Documents with this tag: 1'
    );
  });

  it('chooses a tag, and lets go of the one that is chosen', async () => {
    const onselect = vi.fn();
    render(TagList, { tags, active: 'plan', onselect });
    expect(screen.getByRole('button', { name: '#Plan 2' })).toHaveAttribute('aria-pressed', 'true');
    await fireEvent.click(screen.getByRole('button', { name: '#work/alpha 1' }));
    await fireEvent.click(screen.getByRole('button', { name: '#Plan 2' }));
    expect(onselect.mock.calls).toEqual([['work/alpha'], [null]]);
  });
});
