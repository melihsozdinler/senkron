// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import { buildTree } from '$lib/core/tree';
import FileTree from './FileTree.svelte';

const entries = buildTree('/w', ['/w/a.md', '/w/notes/b.md', '/w/notes/deep/c.md']);

describe('FileTree', () => {
  it('renders folders and files at every depth', () => {
    render(FileTree, { entries, activePath: null, onopen: vi.fn() });
    expect(screen.getByText('notes')).toBeInTheDocument();
    expect(screen.getByText('deep')).toBeInTheDocument();
    for (const name of ['a.md', 'b.md', 'c.md']) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument();
    }
    expect(screen.getAllByRole('tree')).toHaveLength(1);
  });

  it('reports the full path of a clicked file', async () => {
    const onopen = vi.fn();
    render(FileTree, { entries, activePath: null, onopen });
    await fireEvent.click(screen.getByRole('button', { name: 'c.md' }));
    expect(onopen).toHaveBeenCalledWith('/w/notes/deep/c.md');
  });

  it('marks only the active file', () => {
    render(FileTree, { entries, activePath: '/w/notes/b.md', onopen: vi.fn() });
    expect(screen.getByRole('button', { name: 'b.md' })).toHaveClass('active');
    expect(screen.getByRole('button', { name: 'a.md' })).not.toHaveClass('active');
    const selected = screen.getAllByRole('treeitem', { selected: true });
    expect(selected).toHaveLength(1);
  });

  it('renders nothing for an empty list', () => {
    render(FileTree, { entries: [], activePath: null, onopen: vi.fn() });
    expect(screen.queryByRole('button')).toBeNull();
  });
});
