// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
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

  describe('folders', () => {
    const folder = (name: string) =>
      screen.getByText(name).closest('li[role="treeitem"]') as HTMLElement;
    /** What the browser does when a folder's row is pressed. */
    const toggle = (name: string, open: boolean) => {
      const details = folder(name).querySelector('details') as HTMLDetailsElement;
      details.open = open;
      return fireEvent(details, new Event('toggle'));
    };

    it('shows every folder open, and says so', () => {
      render(FileTree, { entries, activePath: null, onopen: vi.fn() });
      expect(folder('notes')).toHaveAttribute('aria-expanded', 'true');
      expect(folder('deep')).toHaveAttribute('aria-expanded', 'true');
      expect(folder('notes').querySelector('details')).toHaveAttribute('open');
      // A file can be neither open nor closed.
      const file = screen.getByRole('button', { name: 'a.md' }).closest('li') as HTMLElement;
      expect(file).not.toHaveAttribute('aria-expanded');
    });

    it('closes and opens a folder without touching the others', async () => {
      render(FileTree, { entries, activePath: null, onopen: vi.fn() });
      await toggle('deep', false);
      expect(folder('deep')).toHaveAttribute('aria-expanded', 'false');
      expect(folder('notes')).toHaveAttribute('aria-expanded', 'true');
      await toggle('deep', true);
      expect(folder('deep')).toHaveAttribute('aria-expanded', 'true');
    });

    it('keeps a folder closed when the tree is listed again', async () => {
      const view = render(FileTree, { entries, activePath: null, onopen: vi.fn() });
      await toggle('notes', false);
      await view.rerender({
        entries: buildTree('/w', ['/w/a.md', '/w/notes/b.md', '/w/notes/new.md', '/w/z/y.md'])
      });
      expect(folder('notes')).toHaveAttribute('aria-expanded', 'false');
      expect(folder('notes').querySelector('details')).not.toHaveAttribute('open');
      expect(folder('z')).toHaveAttribute('aria-expanded', 'true');
    });

    it('draws a folder and a file differently', () => {
      render(FileTree, { entries, activePath: null, onopen: vi.fn() });
      const icon = (row: Element | null) => row?.querySelector('.kind path')?.getAttribute('d');
      const dir = icon(folder('notes').querySelector('summary'));
      expect(dir).toBeTruthy();
      expect(icon(screen.getByRole('button', { name: 'a.md' }))).not.toBe(dir);
    });
  });

  it('renders nothing for an empty list', () => {
    render(FileTree, { entries: [], activePath: null, onopen: vi.fn() });
    expect(screen.queryByRole('button')).toBeNull();
  });

  describe('actions', () => {
    const open = () => {
      const onaction = vi.fn();
      render(FileTree, { entries, activePath: null, onopen: vi.fn(), onaction });
      return onaction;
    };
    const more = (name: string) => screen.getByRole('button', { name: `Actions for ${name}` });
    const items = () => screen.getAllByRole('menuitem').map((item) => item.textContent?.trim());

    it('are not offered unless somebody handles them', async () => {
      render(FileTree, { entries, activePath: null, onopen: vi.fn() });
      expect(screen.queryByRole('button', { name: /Actions for/ })).toBeNull();
      const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
      screen.getByRole('button', { name: 'a.md' }).dispatchEvent(event);
      expect(event.defaultPrevented).toBe(false);
      await fireEvent.keyDown(screen.getByRole('button', { name: 'a.md' }), { key: 'F2' });
      expect(screen.queryByRole('menu')).toBeNull();
    });

    it('offers renaming and removing for a file, and creating for a folder', async () => {
      const onaction = open();
      await fireEvent.click(more('a.md'));
      expect(screen.getByRole('menu', { name: 'Actions for a.md' })).toBeInTheDocument();
      expect(items()).toEqual(['Rename', 'Move to…', 'Move to trash']);
      expect(more('a.md')).toHaveAttribute('aria-expanded', 'true');
      await waitFor(() => expect(screen.getByRole('menuitem', { name: 'Rename' })).toHaveFocus());

      // Opening another closes the first, at whatever depth.
      await fireEvent.click(more('deep'));
      expect(screen.getAllByRole('menu')).toHaveLength(1);
      expect(items()).toEqual(['New file', 'New folder', 'Rename', 'Move to…', 'Move to trash']);

      await fireEvent.click(screen.getByRole('menuitem', { name: 'New folder' }));
      expect(onaction).toHaveBeenCalledWith(
        'newFolder',
        expect.objectContaining({ path: '/w/notes/deep', kind: 'dir' })
      );
      expect(screen.queryByRole('menu')).toBeNull();
    });

    it('closes the menu with its button, Escape or a click elsewhere', async () => {
      const onaction = open();
      await fireEvent.click(more('a.md'));
      await fireEvent.click(more('a.md'));
      expect(screen.queryByRole('menu')).toBeNull();

      await fireEvent.click(more('b.md'));
      await fireEvent.keyDown(window, { key: 'a' });
      await fireEvent.click(screen.getByRole('menu'));
      expect(screen.getByRole('menu')).toBeInTheDocument();
      await fireEvent.keyDown(window, { key: 'Escape' });
      expect(screen.queryByRole('menu')).toBeNull();

      await fireEvent.click(more('b.md'));
      await fireEvent.click(document.body);
      expect(screen.queryByRole('menu')).toBeNull();
      expect(onaction).not.toHaveBeenCalled();
    });

    it('opens from a right click and is walked with the arrow keys', async () => {
      const onaction = open();
      const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
      screen.getByText('notes').dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
      const menu = await screen.findByRole('menu', { name: 'Actions for notes' });
      const item = (name: string) => screen.getByRole('menuitem', { name });
      await waitFor(() => expect(item('New file')).toHaveFocus());

      await fireEvent.keyDown(menu, { key: 'ArrowUp' });
      expect(item('Move to trash')).toHaveFocus();
      await fireEvent.keyDown(menu, { key: 'ArrowDown' });
      await fireEvent.keyDown(menu, { key: 'ArrowDown' });
      expect(item('New folder')).toHaveFocus();
      await fireEvent.keyDown(menu, { key: 'x' });
      expect(item('New folder')).toHaveFocus();

      await fireEvent.contextMenu(screen.getByRole('button', { name: 'c.md' }));
      expect(await screen.findByRole('menu', { name: 'Actions for c.md' })).toBeInTheDocument();
      await fireEvent.click(item('Move to trash'));
      expect(onaction).toHaveBeenCalledWith('trash', expect.objectContaining({ name: 'c.md' }));
    });

    it('renames with F2', async () => {
      const onaction = open();
      await fireEvent.keyDown(screen.getByRole('button', { name: 'b.md' }), { key: 'Enter' });
      expect(onaction).not.toHaveBeenCalled();
      await fireEvent.keyDown(screen.getByRole('button', { name: 'b.md' }), { key: 'F2' });
      await fireEvent.keyDown(screen.getByText('notes'), { key: 'F2' });
      expect(onaction.mock.calls.map(([action, entry]) => [action, entry.name])).toEqual([
        ['rename', 'b.md'],
        ['rename', 'notes']
      ]);
    });
  });

  describe('dragging', () => {
    const row = (name: string) => screen.getByText(name).closest('button, summary') as HTMLElement;
    const item = (name: string) => screen.getByText(name).closest('li') as HTMLElement;
    const open = () => {
      const onmove = vi.fn();
      render(FileTree, { entries, activePath: null, onopen: vi.fn(), root: '/w', onmove });
      return onmove;
    };
    /** Fires a drag event and says whether the row may be dropped there. */
    const over = async (target: HTMLElement) => {
      const event = new Event('dragover', { bubbles: true, cancelable: true });
      target.dispatchEvent(event);
      await Promise.resolve();
      return event.defaultPrevented;
    };

    it('is off unless somebody handles a move', async () => {
      render(FileTree, { entries, activePath: null, onopen: vi.fn() });
      expect(row('a.md')).not.toHaveAttribute('draggable');
      await fireEvent.dragStart(row('a.md'));
      expect(await over(item('notes'))).toBe(false);
    });

    it('drops a file into the folder it is held over', async () => {
      const onmove = open();
      expect(row('a.md')).toHaveAttribute('draggable', 'true');
      await fireEvent.dragStart(row('a.md'));
      expect(await over(row('c.md'))).toBe(true);
      await waitFor(() => expect(item('deep')).toHaveClass('over'));
      expect(item('notes')).not.toHaveClass('over');
      await fireEvent.drop(row('c.md'));
      expect(onmove).toHaveBeenCalledWith(
        expect.objectContaining({ path: '/w/a.md' }),
        '/w/notes/deep'
      );
      expect(item('deep')).not.toHaveClass('over');
    });

    it('drops onto the open folder outside every other folder', async () => {
      const onmove = open();
      await fireEvent.dragStart(row('c.md'));
      expect(await over(screen.getByRole('tree'))).toBe(true);
      await waitFor(() => expect(screen.getByRole('tree')).toHaveClass('over'));
      await fireEvent.drop(screen.getByRole('tree'));
      expect(onmove).toHaveBeenCalledWith(
        expect.objectContaining({ path: '/w/notes/deep/c.md' }),
        '/w'
      );
    });

    it('refuses the folder a row is already in, and a folder into itself', async () => {
      const onmove = open();
      await fireEvent.dragStart(row('b.md'));
      expect(await over(item('notes'))).toBe(false);
      await fireEvent.drop(item('notes'));
      await fireEvent.dragEnd(row('b.md'));

      await fireEvent.dragStart(row('notes'));
      expect(await over(item('deep'))).toBe(false);
      await fireEvent.drop(item('deep'));
      expect(onmove).not.toHaveBeenCalled();
    });

    it('forgets the row when the drag ends elsewhere', async () => {
      const onmove = open();
      await fireEvent.dragStart(row('a.md'));
      await over(item('notes'));
      await fireEvent.dragEnd(row('a.md'));
      expect(item('notes')).not.toHaveClass('over');
      await fireEvent.drop(item('notes'));
      expect(onmove).not.toHaveBeenCalled();
    });
  });
});
