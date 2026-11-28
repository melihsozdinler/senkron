// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import { MemoryPlatform, type MemoryOptions } from '$lib/platform/memory';

vi.mock('$lib/editor/Editor.svelte', async () => await import('../../test/EditorStub.svelte'));

import App from './App.svelte';

function setup(options: MemoryOptions = {}, files?: Record<string, string>) {
  const platform = new MemoryPlatform(
    files ?? { '/w/a.md': '# A\n', '/w/notes/b.md': '# B\r\n' },
    { folder: '/w', file: '/w/a.md', ...options }
  );
  render(App, { platform });
  return platform;
}

const editor = () => screen.getByLabelText('Markdown editor') as HTMLTextAreaElement;
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const shortcut = (key: string, extra: KeyboardEventInit = {}) =>
  fireEvent.keyDown(window, { key, metaKey: true, ...extra });

describe('App', () => {
  it('starts empty with Save disabled', () => {
    const platform = setup();
    expect(screen.getByText('Open a Markdown file or start a new one.')).toBeInTheDocument();
    expect(screen.getByText('Open a folder to browse its Markdown files.')).toBeInTheDocument();
    expect(screen.getByText('No document')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    expect(platform.title).toBe('Senkron');
  });

  it('opens a folder and a file from the sidebar', async () => {
    const platform = setup();
    await click('Open Folder');
    expect(await screen.findByRole('heading', { name: 'w' })).toBeInTheDocument();
    expect(screen.getByText('2 Markdown files')).toBeInTheDocument();

    await click('b.md');
    await waitFor(() => expect(editor().value).toBe('# B\n'));
    expect(screen.getByTestId('doc-name')).toHaveTextContent('b.md');
    expect(screen.getByTestId('doc-state')).toHaveTextContent('Saved');
    expect(screen.getByTestId('doc-format')).toHaveTextContent('UTF-8 · CRLF');
    await waitFor(() => expect(platform.title).toBe('b.md — Senkron'));
  });

  it('says so when the folder has no Markdown files', async () => {
    setup({}, { '/w/picture.png': '' });
    await click('Open Folder');
    expect(await screen.findByText('No Markdown files in this folder.')).toBeInTheDocument();
  });

  it('tracks unsaved changes and saves with the button', async () => {
    const platform = setup();
    await click('Open File');
    await waitFor(() => expect(editor().value).toBe('# A\n'));

    await fireEvent.input(editor(), { target: { value: '# A\n\nmore\n' } });
    expect(screen.getByTestId('doc-state')).toHaveTextContent('Unsaved changes');
    await waitFor(() => expect(platform.title).toBe('● a.md — Senkron'));

    await click('Save');
    await waitFor(() => expect(screen.getByTestId('doc-state')).toHaveTextContent('Saved'));
    expect(platform.files.get('/w/a.md')).toBe('# A\n\nmore\n');
  });

  it('supports keyboard shortcuts for new, open, save and save as', async () => {
    const platform = setup({ savePath: '/w/copy.md' });
    await shortcut('n');
    await waitFor(() => expect(screen.getByTestId('doc-name')).toHaveTextContent('Untitled.md'));

    await shortcut('o');
    await waitFor(() => expect(screen.getByTestId('doc-name')).toHaveTextContent('a.md'));

    await fireEvent.input(editor(), { target: { value: 'changed' } });
    await shortcut('s');
    await waitFor(() => expect(platform.files.get('/w/a.md')).toBe('changed'));

    await shortcut('S', { shiftKey: true });
    await waitFor(() => expect(platform.files.get('/w/copy.md')).toBe('changed'));

    await shortcut('O', { shiftKey: true });
    expect(await screen.findByRole('heading', { name: 'w' })).toBeInTheDocument();
  });

  it('switches between live preview and source', async () => {
    setup();
    await click('Open File');
    await waitFor(() => expect(editor().dataset.mode).toBe('live'));
    const toggle = screen.getByRole('button', { name: 'Source' });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');

    await fireEvent.click(toggle);
    expect(editor().dataset.mode).toBe('source');
    expect(toggle).toHaveAttribute('aria-pressed', 'true');

    await shortcut('e');
    expect(editor().dataset.mode).toBe('live');
  });

  it('resolves images relative to the open document', async () => {
    setup();
    await click('Open File');
    await waitFor(() => expect(editor().dataset.image).toBe('asset://localhost/w/pic.png'));
    await click('New');
    await waitFor(() => expect(editor().dataset.image).toBe(''));
  });

  it('ignores unrelated keys', async () => {
    const platform = setup();
    await fireEvent.keyDown(window, { key: 's' });
    await shortcut('s', { altKey: true });
    await shortcut('x');
    await shortcut('N', { shiftKey: true });
    expect(platform.writes).toEqual([]);
    expect(screen.getByText('No document')).toBeInTheDocument();
  });

  it('shows errors and lets the user dismiss them', async () => {
    const platform = setup();
    platform.failNext = 'permission denied';
    await click('Open File');
    expect(await screen.findByRole('alert')).toHaveTextContent('permission denied');
    await click('Dismiss error');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('warns about mixed line endings', async () => {
    setup({}, { '/w/a.md': 'a\r\nb\n' });
    await click('Open File');
    expect(await screen.findByText('Mixed line endings')).toBeInTheDocument();
  });

  it('asks before the window closes with unsaved changes', async () => {
    const platform = setup({ confirm: () => false });
    expect(await platform.requestClose()).toBe(true);
    await click('New');
    await waitFor(() => expect(editor()).toBeInTheDocument());
    await fireEvent.input(editor(), { target: { value: 'draft' } });
    expect(await platform.requestClose()).toBe(false);
    expect(platform.confirmations).toHaveLength(1);
  });
});
