// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import { SETTINGS_KEY } from '$lib/core/settings';
import { MemoryPlatform, type MemoryOptions } from '$lib/platform/memory';

vi.mock('$lib/editor/Editor.svelte', async () => await import('../../test/EditorStub.svelte'));
vi.mock('$lib/editor/preview/widgets', () => ({
  renderDiagram: async () => '<svg><text>diagram</text></svg>'
}));

import App from './App.svelte';
import type { ImageCodec } from './image-codec';

function setup(
  options: MemoryOptions = {},
  files?: Record<string, string>,
  settings?: Record<string, unknown>
) {
  const platform = new MemoryPlatform(files ?? { '/w/a.md': '# A\n', '/w/notes/b.md': '# B\r\n' }, {
    folder: '/w',
    file: '/w/a.md',
    ...options
  });
  if (settings) platform.writeSetting(SETTINGS_KEY, JSON.stringify(settings));
  render(App, { platform });
  return platform;
}

const savedSettings = (platform: MemoryPlatform) =>
  JSON.parse(platform.readSetting(SETTINGS_KEY) ?? '{}');

const editor = () => screen.getByLabelText('Markdown editor') as HTMLTextAreaElement;
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const shortcut = (key: string, extra: KeyboardEventInit = {}) =>
  fireEvent.keyDown(window, { key, ctrlKey: true, ...extra });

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
    const source = screen.getByRole('button', { name: 'Source' });
    const preview = screen.getByRole('button', { name: 'Preview' });
    expect(source).toHaveAttribute('aria-pressed', 'false');
    expect(preview).toHaveAttribute('aria-pressed', 'true');

    await fireEvent.click(source);
    expect(editor().dataset.mode).toBe('source');
    expect(source).toHaveAttribute('aria-pressed', 'true');

    await shortcut('e');
    expect(editor().dataset.mode).toBe('live');
    await shortcut('e');
    expect(editor().dataset.mode).toBe('source');
    await fireEvent.click(preview);
    expect(editor().dataset.mode).toBe('live');
  });

  it('shows word and character counts', async () => {
    setup();
    await click('Open File');
    await waitFor(() =>
      expect(screen.getByTestId('doc-stats')).toHaveTextContent('1 word · 3 characters')
    );
    await fireEvent.input(editor(), { target: { value: 'two words' } });
    expect(screen.getByTestId('doc-stats')).toHaveTextContent('2 words · 9 characters');
  });

  it('starts documents from the welcome screen', async () => {
    const platform = setup();
    await click('Blank document Ctrl+N');
    await waitFor(() => expect(screen.getByTestId('doc-name')).toHaveTextContent('Untitled.md'));
    expect(screen.queryByText('Open a Markdown file or start a new one.')).toBeNull();
    expect(platform.title).toBe('Untitled.md — Senkron');
  });

  it('opens files and folders from the welcome screen', async () => {
    setup();
    await click('Open a folder Ctrl+Shift+O');
    expect(await screen.findByRole('heading', { name: 'w' })).toBeInTheDocument();
    await click('Open a file Ctrl+O');
    await waitFor(() => expect(screen.getByTestId('doc-name')).toHaveTextContent('a.md'));
  });

  it('hides and shows the sidebar', async () => {
    setup();
    const toggle = screen.getByRole('button', { name: 'Toggle sidebar' });
    expect(screen.getByRole('navigation', { name: 'Files' })).toBeInTheDocument();
    await fireEvent.click(toggle);
    expect(screen.queryByRole('navigation', { name: 'Files' })).toBeNull();
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await shortcut('\\');
    expect(screen.getByRole('navigation', { name: 'Files' })).toBeInTheDocument();
  });

  it('filters the file list', async () => {
    setup();
    await click('Open Folder');
    const filter = await screen.findByRole('searchbox', { name: 'Filter files' });
    await fireEvent.input(filter, { target: { value: 'b.' } });
    expect(screen.getByRole('button', { name: 'b.md' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'a.md' })).toBeNull();

    await fireEvent.input(filter, { target: { value: 'zzz' } });
    expect(screen.getByText('No files match “zzz”.')).toBeInTheDocument();
  });

  it('remembers the folder, mode and sidebar between sessions', async () => {
    const platform = setup();
    await click('Open Folder');
    await screen.findByRole('heading', { name: 'w' });
    await click('Source');
    await click('Toggle sidebar');
    await waitFor(() =>
      expect(savedSettings(platform)).toMatchObject({
        mode: 'source',
        sidebar: false,
        language: null,
        lastFolder: '/w',
        lastFile: null,
        recentFolders: ['/w']
      })
    );
  });

  describe('sidebar tabs', () => {
    const FILES = {
      '/w/a.md': '# Alpha\n\nintro\n\n## Beta\n\nneedle here\n',
      '/w/notes/b.md': 'second NEEDLE\n'
    };
    const tabButton = (name: string) => screen.getByRole('tab', { name });

    it('shows the outline of the open document and jumps to a heading', async () => {
      setup({}, FILES);
      await fireEvent.click(tabButton('Outline'));
      expect(screen.getByText('Open a document to see its outline.')).toBeInTheDocument();

      await click('Open File');
      const beta = await screen.findByRole('button', { name: 'Beta' });
      expect(screen.getByRole('button', { name: 'Alpha' })).toHaveAttribute(
        'aria-current',
        'location'
      );
      await fireEvent.click(beta);
      expect(editor().dataset.went).toBe(String(FILES['/w/a.md'].indexOf('## Beta')));
      expect(beta).toHaveAttribute('aria-current', 'location');
      expect(screen.getByRole('button', { name: 'Alpha' })).not.toHaveAttribute('aria-current');
    });

    it('says when a document has no headings', async () => {
      setup({}, { '/w/a.md': 'plain' });
      await click('Open File');
      await fireEvent.click(tabButton('Outline'));
      expect(await screen.findByText('No headings in this document.')).toBeInTheDocument();
    });

    it('searches the folder and opens a result at the match', async () => {
      setup({}, FILES);
      await fireEvent.click(tabButton('Search'));
      expect(screen.getByText('Open a folder to search it.')).toBeInTheDocument();

      await click('Open Folder');
      const box = await screen.findByRole('searchbox', { name: 'Search in folder' });
      await fireEvent.input(box, { target: { value: 'needle' } });
      expect(await screen.findByText('2 matches')).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'b.md' })).toBeInTheDocument();

      await fireEvent.click(screen.getByTitle('a.md:7'));
      await waitFor(() => expect(screen.getByTestId('doc-name')).toHaveTextContent('a.md'));
      await waitFor(() =>
        expect(editor().dataset.went).toBe(String(FILES['/w/a.md'].indexOf('needle')))
      );
    });

    it('reports a search without results and clears with the query', async () => {
      setup({}, FILES);
      await click('Open Folder');
      await fireEvent.click(tabButton('Search'));
      const box = await screen.findByRole('searchbox', { name: 'Search in folder' });
      await fireEvent.input(box, { target: { value: 'zzz' } });
      expect(await screen.findByText('No results for “zzz”.')).toBeInTheDocument();
      await fireEvent.input(box, { target: { value: '' } });
      await waitFor(() => expect(screen.queryByText('No results for “zzz”.')).toBeNull());
    });

    it('opens the search tab with its shortcut, even when the sidebar is hidden', async () => {
      setup({}, FILES);
      await click('Open Folder');
      await click('Toggle sidebar');
      await shortcut('F', { shiftKey: true });
      const box = await screen.findByRole('searchbox', { name: 'Search in folder' });
      await waitFor(() => expect(box).toHaveFocus());
      expect(tabButton('Search')).toHaveAttribute('aria-selected', 'true');
      await fireEvent.click(tabButton('Files'));
      expect(screen.getByRole('searchbox', { name: 'Filter files' })).toBeInTheDocument();
    });
  });

  describe('quick open', () => {
    const FILES = { '/w/Welcome.md': 'w', '/w/notes/Ideas.md': 'i', '/w/notes/Todo.md': 't' };
    const box = () => screen.getByRole('combobox', { name: 'Go to file' });
    const items = () => within(screen.getByRole('listbox')).getAllByRole('option');
    const options = () => items().map((option) => option.textContent?.trim());

    it('asks for a folder first', async () => {
      setup({}, FILES);
      await shortcut('p');
      expect(screen.getByText('Open a folder first.')).toBeInTheDocument();
      await fireEvent.keyDown(box(), { key: 'Escape' });
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('filters files as you type and opens the chosen one', async () => {
      setup({}, FILES);
      await click('Open Folder');
      await screen.findByRole('heading', { name: 'w' });
      await shortcut('p');
      await waitFor(() => expect(box()).toHaveFocus());
      expect(options()).toHaveLength(3);

      await fireEvent.input(box(), { target: { value: 'ide' } });
      expect(options()).toEqual(['Ideas.md notes']);
      await fireEvent.keyDown(box(), { key: 'Enter' });
      await waitFor(() => expect(screen.getByTestId('doc-name')).toHaveTextContent('Ideas.md'));
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('moves through the list with the arrow keys and lists recent files first', async () => {
      setup({}, FILES);
      await click('Open Folder');
      await click('Todo.md');
      await waitFor(() => expect(screen.getByTestId('doc-name')).toHaveTextContent('Todo.md'));
      await shortcut('p');
      expect(options()[0]).toBe('Todo.md notes');

      await fireEvent.keyDown(box(), { key: 'ArrowDown' });
      expect(items()[1]).toHaveAttribute('aria-selected', 'true');
      await fireEvent.keyDown(box(), { key: 'ArrowUp' });
      await fireEvent.keyDown(box(), { key: 'ArrowUp' });
      expect(items()[2]).toHaveAttribute('aria-selected', 'true');
      await fireEvent.keyDown(box(), { key: 'Enter' });
      await waitFor(() => expect(screen.getByTestId('doc-name')).toHaveTextContent('Welcome.md'));
    });

    it('says when nothing matches, and closes on a click outside or a second shortcut', async () => {
      setup({}, FILES);
      await click('Open Folder');
      await shortcut('p');
      await fireEvent.input(box(), { target: { value: 'zzz' } });
      expect(screen.getByText('No matching files.')).toBeInTheDocument();
      await fireEvent.keyDown(box(), { key: 'ArrowDown' });
      await fireEvent.keyDown(box(), { key: 'Enter' });
      expect(screen.getByRole('dialog')).toBeInTheDocument();

      await shortcut('p');
      expect(screen.queryByRole('dialog')).toBeNull();
      await shortcut('p');
      await fireEvent.click(screen.getByRole('dialog').parentElement as HTMLElement);
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('opens the file that is clicked', async () => {
      setup({}, FILES);
      await click('Open Folder');
      await shortcut('p');
      const option = items()[1];
      await fireEvent.mouseMove(option);
      expect(option).toHaveAttribute('aria-selected', 'true');
      await fireEvent.click(option);
      await waitFor(() => expect(screen.getByTestId('doc-name')).toHaveTextContent('Todo.md'));
    });
  });

  describe('view options', () => {
    const toggle = async (name: RegExp) => {
      await click('View');
      await fireEvent.click(screen.getByRole('menuitemcheckbox', { name }));
    };

    it('checks spelling unless it is turned off, and remembers that', async () => {
      const platform = setup();
      await click('Open File');
      await waitFor(() => expect(editor().dataset.spellcheck).toBe('true'));
      await toggle(/Check spelling/);
      expect(editor().dataset.spellcheck).toBe('false');
      await waitFor(() => expect(savedSettings(platform)).toMatchObject({ spellcheck: false }));
    });

    it('keeps spelling off when it was turned off before', async () => {
      setup({}, undefined, { spellcheck: false });
      await click('Open File');
      await waitFor(() => expect(editor().dataset.spellcheck).toBe('false'));
    });

    it('turns focus and typewriter mode on and off and remembers them', async () => {
      const platform = setup();
      await click('Open File');
      await waitFor(() => expect(editor().dataset.focus).toBe('false'));

      await toggle(/Focus mode/);
      expect(editor().dataset.focus).toBe('true');
      expect(screen.getByRole('menuitemcheckbox', { name: /Focus mode/ })).toHaveAttribute(
        'aria-checked',
        'true'
      );
      await fireEvent.click(screen.getByRole('menuitemcheckbox', { name: /Typewriter mode/ }));
      expect(editor().dataset.typewriter).toBe('true');
      await waitFor(() =>
        expect(savedSettings(platform)).toMatchObject({ focusMode: true, typewriter: true })
      );

      await fireEvent.keyDown(window, { key: 'Escape' });
      expect(screen.queryByRole('menu')).toBeNull();
      await toggle(/Focus mode/);
      expect(editor().dataset.focus).toBe('false');
      await fireEvent.click(document.body);
      expect(screen.queryByRole('menu')).toBeNull();
    });

    it('does not save by itself unless auto-save is on', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      try {
        const platform = setup();
        await click('Open File');
        await waitFor(() => expect(editor().value).toBe('# A\n'));
        await fireEvent.input(editor(), { target: { value: 'changed' } });
        await vi.advanceTimersByTimeAsync(5000);
        expect(platform.writes).toEqual([]);
        expect(screen.getByTestId('doc-state')).toHaveTextContent('Unsaved changes');
      } finally {
        vi.useRealTimers();
      }
    });

    it('saves a short while after the last change when auto-save is on', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      try {
        const platform = setup({}, undefined, { autoSave: true });
        await click('Open File');
        await waitFor(() => expect(editor().value).toBe('# A\n'));

        await fireEvent.input(editor(), { target: { value: 'one' } });
        await vi.advanceTimersByTimeAsync(1000);
        await fireEvent.input(editor(), { target: { value: 'one two' } });
        await vi.advanceTimersByTimeAsync(1000);
        // Still typing: the countdown restarted, so nothing has been written.
        expect(platform.writes).toEqual([]);

        await vi.advanceTimersByTimeAsync(600);
        await waitFor(() => expect(platform.files.get('/w/a.md')).toBe('one two'));
        expect(platform.writes).toHaveLength(1);
        expect(screen.getByTestId('doc-state')).toHaveTextContent('Saved');
      } finally {
        vi.useRealTimers();
      }
    });

    it('never auto-saves a document that has no file yet', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      try {
        const platform = setup({}, undefined, { autoSave: true });
        await click('New');
        await waitFor(() => expect(editor()).toBeInTheDocument());
        await fireEvent.input(editor(), { target: { value: 'draft' } });
        await vi.advanceTimersByTimeAsync(5000);
        expect(platform.saveDialogs).toEqual([]);
        expect(platform.writes).toEqual([]);
      } finally {
        vi.useRealTimers();
      }
    });
  });

  describe('session', () => {
    it('reopens the last file at the remembered position', async () => {
      setup({}, undefined, {
        lastFolder: '/w',
        lastFile: '/w/notes/b.md',
        positions: { '/w/notes/b.md': 3 }
      });
      await waitFor(() => expect(screen.getByTestId('doc-name')).toHaveTextContent('b.md'));
      expect(editor().dataset.cursor).toBe('3');
      expect(screen.getByRole('heading', { name: 'w' })).toBeInTheDocument();
    });

    it('starts empty when the last file is gone', async () => {
      const platform = setup({}, undefined, { lastFile: '/w/deleted.md' });
      await waitFor(() => expect(savedSettings(platform).lastFile).toBeNull());
      expect(screen.queryByRole('alert')).toBeNull();
      expect(screen.getByText('No document')).toBeInTheDocument();
    });

    it('remembers the file, the recent files and where the cursor rested', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      try {
        const platform = setup();
        await click('Open File');
        await waitFor(() => expect(editor().value).toBe('# A\n'));
        editor().setSelectionRange(2, 2);
        await fireEvent.select(editor());
        await vi.advanceTimersByTimeAsync(500);
        await waitFor(() =>
          expect(savedSettings(platform)).toMatchObject({
            lastFile: '/w/a.md',
            recentFiles: ['/w/a.md'],
            positions: { '/w/a.md': 2 }
          })
        );
      } finally {
        vi.useRealTimers();
      }
    });
  });

  describe('images', () => {
    const drop = (target: HTMLElement, files: File[]) =>
      fireEvent.drop(target, { dataTransfer: { files } });
    const image = () =>
      new File([new Uint8Array([1, 2, 3])], 'My Photo.png', { type: 'image/png' });

    it('stores a dropped image next to the document and inserts a reference', async () => {
      const platform = setup();
      await click('Open File');
      await waitFor(() => expect(editor().value).toBe('# A\n'));
      await drop(editor(), [image()]);
      await waitFor(() =>
        expect(editor().dataset.inserted).toBe('![My-Photo](assets/My-Photo.png)')
      );
      expect(platform.binaries.get('/w/assets/My-Photo.png')).toEqual(new Uint8Array([1, 2, 3]));
    });

    it('asks to save first when the document has no file', async () => {
      const platform = setup();
      await click('New');
      await waitFor(() => expect(editor()).toBeInTheDocument());
      await drop(editor(), [image()]);
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Save the document before adding images.'
      );
      expect(platform.binaries.size).toBe(0);
    });
  });

  describe('image tools', () => {
    const decoded = { source: {} as CanvasImageSource, width: 200, height: 100, close: vi.fn() };
    const codec = (): ImageCodec => ({
      formats: async () => ['png', 'jpeg'],
      decode: async () => decoded,
      encode: async (_image, _crop, size) => new Uint8Array(size.width)
    });
    const start = async (options: MemoryOptions = {}) => {
      URL.createObjectURL ??= () => 'blob:image';
      const platform = new MemoryPlatform(
        { '/w/a.md': '![p](pic.png)\n', '/w/b.md': '# B\n' },
        { folder: '/w', file: '/w/a.md', ...options }
      );
      platform.binaries.set('/w/pic.png', new Uint8Array([1, 2, 3]));
      render(App, { platform, imageCodec: codec() });
      await click('Open File');
      await waitFor(() => expect(editor().value).toBe('![p](pic.png)\n'));
      return platform;
    };
    const editButton = () => screen.getByRole('button', { name: 'Edit image in editor' });
    const aim = (target: string) =>
      fireEvent.input(screen.getByLabelText('Image target'), { target: { value: target } });
    const dialog = () => screen.findByRole('dialog', { name: 'Edit image' });

    it('offers the tools for images stored on this computer only', async () => {
      await start();
      expect(editButton().dataset.editable).toBe('true');
      await aim('https://example.com/pic.png');
      expect(editButton().dataset.editable).toBe('false');
      await aim('logo.svg');
      expect(editButton().dataset.editable).toBe('false');
    });

    it('saves a copy beside the original and hands the editor its target', async () => {
      const platform = await start();
      await fireEvent.click(editButton());
      const tools = within(await dialog());
      await tools.findByTestId('crop-frame');
      await fireEvent.click(tools.getByRole('button', { name: '50%' }));
      await fireEvent.click(tools.getByRole('button', { name: 'Save a copy' }));

      await waitFor(() => expect(editButton().dataset.edited).toBe('pic-2.png'));
      expect(screen.queryByRole('dialog', { name: 'Edit image' })).toBeNull();
      expect(platform.binaries.get('/w/pic-2.png')).toEqual(new Uint8Array(100));
      expect(platform.binaries.get('/w/pic.png')).toEqual(new Uint8Array([1, 2, 3]));
    });

    it('changes nothing when the tools are closed', async () => {
      const platform = await start();
      await fireEvent.click(editButton());
      await fireEvent.click(within(await dialog()).getByRole('button', { name: 'Cancel' }));
      await waitFor(() => expect(editButton().dataset.edited).toBe('null'));
      expect(screen.queryByRole('dialog', { name: 'Edit image' })).toBeNull();
      expect(platform.binaries.size).toBe(1);
    });

    it('opens one image at a time', async () => {
      await start();
      await fireEvent.click(editButton());
      await dialog();
      await fireEvent.click(editButton());
      await waitFor(() => expect(editButton().dataset.edited).toBe('null'));
      expect(screen.getAllByRole('dialog', { name: 'Edit image' })).toHaveLength(1);
    });

    it('reports an image that cannot be read', async () => {
      await start();
      await aim('missing.png');
      await fireEvent.click(editButton());
      expect(await screen.findByRole('alert')).toHaveTextContent('No such file');
      expect(editButton().dataset.edited).toBe('null');
      expect(screen.queryByRole('dialog', { name: 'Edit image' })).toBeNull();
    });

    it('reports a copy that cannot be stored and closes the tools', async () => {
      const platform = await start();
      await fireEvent.click(editButton());
      const tools = within(await dialog());
      await tools.findByTestId('crop-frame');
      platform.failNext = 'disk full';
      await fireEvent.click(tools.getByRole('button', { name: 'Save a copy' }));
      await waitFor(() => expect(editButton().dataset.edited).toBe('null'));
      expect(screen.getByRole('alert')).toHaveTextContent('disk full');
      expect(platform.binaries.size).toBe(1);
    });

    it('closes the tools when another document is opened', async () => {
      const platform = await start();
      await fireEvent.click(editButton());
      await dialog();
      platform.options.file = '/w/b.md';
      await click('Open File');
      await waitFor(() => expect(editor().value).toBe('# B\n'));
      expect(screen.queryByRole('dialog', { name: 'Edit image' })).toBeNull();
    });

    it('drops an image that finished loading after its document was left', async () => {
      const platform = await start();
      let finish = () => {};
      const read = platform.readBinaryFile.bind(platform);
      platform.readBinaryFile = (path) =>
        new Promise((resolve) => (finish = () => resolve(read(path))));
      await fireEvent.click(editButton());
      platform.options.file = '/w/b.md';
      await click('Open File');
      await waitFor(() => expect(editor().value).toBe('# B\n'));
      finish();
      await waitFor(() => expect(editButton().dataset.edited).toBe('null'));
      expect(screen.queryByRole('dialog', { name: 'Edit image' })).toBeNull();
    });

    it('has nothing to edit without a document', async () => {
      render(App, { platform: new MemoryPlatform(), imageCodec: codec() });
      expect(screen.queryByRole('button', { name: 'Edit image in editor' })).toBeNull();
    });
  });

  describe('copying a code block', () => {
    const copyButton = () => screen.getByRole('button', { name: 'Copy code in editor' });
    const start = async () => {
      const platform = new MemoryPlatform({ '/w/a.md': 'text\n' }, { file: '/w/a.md' });
      render(App, { platform });
      await click('Open File');
      await waitFor(() => expect(editor().value).toBe('text\n'));
      return platform;
    };

    it('puts the code on the clipboard as plain text', async () => {
      const platform = await start();
      await fireEvent.click(copyButton());
      await waitFor(() => expect(copyButton().dataset.copied).toBe('yes'));
      expect(platform.clipboard).toEqual({ html: null, text: 'let a = 1;' });
    });

    it('reports a clipboard that cannot be written and tells the editor', async () => {
      const platform = await start();
      platform.failNext = 'clipboard is busy';
      await fireEvent.click(copyButton());
      expect(await screen.findByRole('alert')).toHaveTextContent('clipboard is busy');
      await waitFor(() => expect(copyButton().dataset.copied).toBe('failed'));
    });
  });

  describe('language', () => {
    const picker = () => screen.getByTestId('language') as HTMLSelectElement;

    it('follows the system language until one is chosen', () => {
      vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['tr-TR', 'en-US']);
      const platform = setup();
      expect(picker().value).toBe('tr');
      expect(screen.getByRole('button', { name: 'Kaydet' })).toBeInTheDocument();
      expect(screen.getByText('Belge yok')).toBeInTheDocument();
      expect(document.documentElement.lang).toBe('tr');
      expect(savedSettings(platform).language ?? null).toBeNull();
      vi.restoreAllMocks();
    });

    it('switches every text when another language is picked and remembers it', async () => {
      const platform = setup();
      expect(picker().value).toBe('en');
      await fireEvent.change(picker(), { target: { value: 'tr' } });

      expect(screen.getByRole('button', { name: 'Kaydet' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Dışa aktar' })).toBeInTheDocument();
      expect(
        screen.getByText('Bir Markdown dosyası açın ya da yeni bir belgeye başlayın.')
      ).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
      await waitFor(() => expect(savedSettings(platform).language).toBe('tr'));

      await click('Dosya Aç');
      await waitFor(() =>
        expect(screen.getByTestId('doc-stats')).toHaveTextContent('1 kelime · 3 karakter')
      );
      expect(screen.getByTestId('doc-state')).toHaveTextContent('Kaydedildi');
    });

    it('starts in the stored language whatever the system says', () => {
      setup({}, undefined, { language: 'tr' });
      expect(picker().value).toBe('tr');
      expect(screen.getByRole('button', { name: 'Kaydet' })).toBeInTheDocument();
    });

    it('lays the interface out right to left for a language written that way', async () => {
      setup();
      expect(document.documentElement.dir).toBe('ltr');
      await fireEvent.change(picker(), { target: { value: 'ar' } });
      expect(document.documentElement.dir).toBe('rtl');
      expect(document.documentElement.lang).toBe('ar');
      await fireEvent.change(picker(), { target: { value: 'ja' } });
      expect(document.documentElement.dir).toBe('ltr');
    });

    it('asks to discard changes in the chosen language', async () => {
      const platform = setup({ confirm: () => false }, undefined, { language: 'tr' });
      await click('Yeni');
      await waitFor(() => expect(editor()).toBeInTheDocument());
      await fireEvent.input(editor(), { target: { value: 'taslak' } });
      await click('Yeni');
      await waitFor(() =>
        expect(platform.confirmations).toEqual([
          'Kaydedilmemiş değişiklikleriniz var. Vazgeçilsin mi?'
        ])
      );
    });

    it('confirms exports in the chosen language', async () => {
      setup({}, undefined, { language: 'tr' });
      await click('Dosya Aç');
      await waitFor(() => expect(screen.getByRole('button', { name: 'Dışa aktar' })).toBeEnabled());
      await click('Dışa aktar');
      await fireEvent.click(screen.getByRole('menuitem', { name: /HTML dosyası/ }));
      expect(await screen.findByRole('status')).toHaveTextContent('a.html dışa aktarıldı');
    });
  });

  it('restores the last session on launch', async () => {
    setup({}, undefined, {
      mode: 'source',
      sidebar: true,
      lastFolder: '/w',
      recentFolders: ['/w']
    });
    expect(await screen.findByRole('heading', { name: 'w' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Source' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('forgets a last folder that no longer exists without complaining', async () => {
    const platform = new MemoryPlatform({}, {});
    platform.listTree = async () => {
      throw new Error('gone');
    };
    platform.writeSetting(SETTINGS_KEY, JSON.stringify({ lastFolder: '/gone' }));
    render(App, { platform });
    await waitFor(() => expect(savedSettings(platform).lastFolder).toBeNull());
    expect(screen.queryByRole('alert')).toBeNull();
  });

  describe('start page', () => {
    const DAY = 24 * 60 * 60 * 1000;
    const FILES = {
      '/w/a.md': '# A\n',
      '/w/notes/b.md': '# B\n',
      '/x/c.md': '# C\n',
      '/x/d.md': '# D\n'
    };
    const section = (name: string) =>
      screen.getByRole('heading', { name }).closest('section') as HTMLElement;
    const names = (name: string) =>
      within(section(name))
        .getAllByRole('button')
        .map((button) => button.querySelector('.label')?.textContent)
        .filter(Boolean);

    it('lists workspaces and opens them', async () => {
      setup({ folder: null }, undefined, { recentFolders: ['/w', '/old'] });
      expect(names('Workspaces')).toEqual(['w', 'old', 'New workspace…']);
      await fireEvent.click(screen.getByTitle('/w'));
      expect(await screen.findByRole('heading', { name: 'w' })).toBeInTheDocument();
    });

    it('shows no documents before any was opened', () => {
      setup();
      expect(screen.queryByRole('heading', { name: 'Suggested' })).toBeNull();
      expect(screen.queryByRole('heading', { name: 'Recent documents' })).toBeNull();
      expect(names('Workspaces')).toEqual(['New workspace…']);
    });

    it('suggests documents from the history and lists the other recent ones', async () => {
      const now = Date.now();
      setup({}, FILES, {
        recentFolders: ['/w', '/x'],
        recentFiles: ['/x/d.md', '/w/a.md', '/w/notes/b.md', '/x/c.md'],
        visits: {
          '/x/d.md': { opens: 1, last: now },
          '/w/a.md': { opens: 30, last: now - DAY },
          '/w/notes/b.md': { opens: 1, last: now - 40 * DAY },
          '/x/c.md': { opens: 1, last: now - 30 * DAY }
        },
        // After d.md the user nearly always goes to c.md.
        transitions: { '/x/d.md': { '/x/c.md': 9, '/w/a.md': 1 } }
      });
      await waitFor(() => expect(names('Suggested')).toEqual(['a.md', 'c.md', 'd.md']));
      expect(names('Recent documents')).toEqual(['b.md']);

      // Opening one also opens the workspace it belongs to.
      await fireEvent.click(within(section('Suggested')).getByTitle('/x/c.md'));
      await waitFor(() => expect(editor()).toHaveValue('# C\n'));
      expect(await screen.findByRole('heading', { name: 'x' })).toBeInTheDocument();
    });

    it('learns from what is opened and comes back with the start page button', async () => {
      const platform = setup({}, FILES, { sidebar: true, lastFolder: '/w', recentFolders: ['/w'] });
      await fireEvent.click(await screen.findByRole('button', { name: 'a.md' }));
      await waitFor(() => expect(editor()).toHaveValue('# A\n'));
      await fireEvent.click(screen.getByText('notes'));
      await fireEvent.click(screen.getByRole('button', { name: 'b.md' }));
      await waitFor(() => expect(editor()).toHaveValue('# B\n'));

      await waitFor(() =>
        expect(savedSettings(platform).transitions).toEqual({ '/w/a.md': { '/w/notes/b.md': 1 } })
      );
      const stored = savedSettings(platform);
      expect(stored.visits['/w/a.md'].opens).toBe(1);
      expect(stored.visits['/w/notes/b.md'].opens).toBe(1);
      expect(stored.workspaceFiles).toEqual({ '/w': '/w/notes/b.md' });

      await click('Start page');
      await waitFor(() => expect(names('Suggested')).toEqual(['b.md', 'a.md']));
      expect(screen.getByRole('button', { name: 'Start page' })).toBeDisabled();
      expect(savedSettings(platform).lastFile).toBeNull();
    });

    it('does not count the document brought back at launch', async () => {
      const platform = setup({}, FILES, {
        lastFolder: '/w',
        lastFile: '/w/a.md',
        recentFolders: ['/w']
      });
      await waitFor(() => expect(editor()).toHaveValue('# A\n'));
      // The stored settings are rewritten once the session is restored.
      await waitFor(() => expect(savedSettings(platform).mode).toBe('live'));
      expect(savedSettings(platform).visits).toEqual({});
    });

    it('keeps unsaved text when the start page is refused', async () => {
      setup({ confirm: () => false });
      await click('New');
      await waitFor(() => expect(editor()).toBeInTheDocument());
      await fireEvent.input(editor(), { target: { value: 'draft' } });
      await click('Start page');
      await Promise.resolve();
      expect(editor()).toHaveValue('draft');
    });

    it('stops offering a document that is gone', async () => {
      const platform = setup({}, FILES, {
        recentFiles: ['/w/gone.md', '/w/a.md'],
        visits: {
          '/w/gone.md': { opens: 5, last: Date.now() },
          '/w/a.md': { opens: 1, last: Date.now() }
        },
        transitions: { '/w/a.md': { '/w/gone.md': 2 } }
      });
      await fireEvent.click(await screen.findByTitle('/w/gone.md'));
      expect(await screen.findByRole('alert')).toHaveTextContent('No such file');
      await waitFor(() => expect(screen.queryByTitle('/w/gone.md')).toBeNull());
      await waitFor(() => expect(savedSettings(platform).visits['/w/gone.md']).toBeUndefined());
      expect(savedSettings(platform).transitions).toEqual({});
      expect(names('Suggested')).toEqual(['a.md']);
    });

    it('stops offering a document, and forgets them all when asked', async () => {
      const now = Date.now();
      const platform = setup({ folder: null }, FILES, {
        recentFolders: ['/w', '/x'],
        recentFiles: ['/x/d.md', '/w/a.md', '/w/notes/b.md', '/x/c.md'],
        positions: { '/w/a.md': 2 },
        visits: { '/w/a.md': { opens: 30, last: now }, '/x/c.md': { opens: 1, last: now } },
        transitions: { '/w/a.md': { '/x/c.md': 3 } }
      });
      await waitFor(() => expect(names('Suggested')).toContain('a.md'));
      await click('Remove from the list: a.md');
      await waitFor(() => expect(savedSettings(platform).recentFiles).not.toContain('/w/a.md'));
      expect(names('Suggested')).not.toContain('a.md');
      expect(savedSettings(platform).visits).toEqual({ '/x/c.md': { opens: 1, last: now } });
      expect(savedSettings(platform).transitions).toEqual({});
      expect(platform.files.has('/w/a.md')).toBe(true);

      await click('Clear recent documents');
      expect(screen.queryByRole('heading', { name: 'Suggested' })).toBeNull();
      expect(screen.queryByRole('heading', { name: 'Recent documents' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Clear recent documents' })).toBeNull();
      await waitFor(() => expect(savedSettings(platform).recentFiles).toEqual([]));
      expect(savedSettings(platform)).toMatchObject({ visits: {}, positions: {}, transitions: {} });
      expect(names('Workspaces')).toEqual(['w', 'x', 'New workspace…']);
    });

    it('removes a workspace from the list', async () => {
      const platform = setup({ folder: null }, FILES, {
        recentFolders: ['/w', '/x'],
        workspaceFiles: { '/w': '/w/a.md', '/x': '/x/c.md' }
      });
      await click('Remove from the list: w');
      expect(names('Workspaces')).toEqual(['x', 'New workspace…']);
      await waitFor(() => expect(savedSettings(platform).recentFolders).toEqual(['/x']));
      expect(savedSettings(platform).workspaceFiles).toEqual({ '/x': '/x/c.md' });
    });

    it('creates a workspace folder and starts a document in it', async () => {
      const platform = setup({ folder: '/home' }, FILES);
      await click('New workspace…');
      const name = screen.getByRole('textbox', { name: 'Workspace name' });
      expect(name).toHaveFocus();
      expect(screen.getByRole('button', { name: 'Create' })).toBeDisabled();
      await fireEvent.input(name, { target: { value: 'a/b' } });
      expect(screen.getByRole('button', { name: 'Create' })).toBeDisabled();
      await fireEvent.input(name, { target: { value: 'My Book' } });
      await click('Create');

      await waitFor(() => expect(editor()).toHaveValue(''));
      expect([...platform.folders]).toEqual(['/home/My Book']);
      expect(screen.getByRole('heading', { name: 'My Book' })).toBeInTheDocument();
      await waitFor(() => expect(savedSettings(platform).recentFolders).toEqual(['/home/My Book']));
      // A new document is saved into the workspace by default.
      await fireEvent.input(editor(), { target: { value: 'Chapter one' } });
      await click('Save');
      await waitFor(() =>
        expect(platform.files.get('/home/My Book/Untitled.md')).toBe('Chapter one')
      );
    });

    it('leaves things alone when naming or placing a workspace is cancelled', async () => {
      const platform = setup({ folder: null }, FILES);
      await click('New workspace…');
      await fireEvent.keyDown(screen.getByRole('textbox', { name: 'Workspace name' }), {
        key: 'Escape'
      });
      expect(screen.queryByRole('textbox', { name: 'Workspace name' })).toBeNull();

      await click('New workspace…');
      await fireEvent.input(screen.getByRole('textbox', { name: 'Workspace name' }), {
        target: { value: 'Book' }
      });
      await fireEvent.submit(
        screen.getByRole('textbox', { name: 'Workspace name' }).closest('form')!
      );
      await Promise.resolve();
      expect(platform.folders.size).toBe(0);
      expect(screen.getByRole('button', { name: 'New workspace…' })).toBeInTheDocument();
    });

    it('reports a workspace folder that cannot be created', async () => {
      const platform = setup({ folder: '/home' }, FILES);
      platform.createFolder = async () => {
        throw new Error('read-only disk');
      };
      await click('New workspace…');
      await fireEvent.input(screen.getByRole('textbox', { name: 'Workspace name' }), {
        target: { value: 'Book' }
      });
      await click('Create');
      expect(await screen.findByRole('alert')).toHaveTextContent('read-only disk');
    });

    it('switches workspace from the sidebar and returns to its last document', async () => {
      setup({}, FILES, {
        sidebar: true,
        lastFolder: '/w',
        lastFile: '/w/a.md',
        recentFolders: ['/w', '/x'],
        workspaceFiles: { '/w': '/w/a.md', '/x': '/x/d.md' }
      });
      await waitFor(() => expect(editor()).toHaveValue('# A\n'));
      const switcher = screen.getByRole('combobox', { name: 'Workspaces' }) as HTMLSelectElement;
      expect(switcher.value).toBe('/w');
      await fireEvent.change(switcher, { target: { value: '/x' } });
      await waitFor(() => expect(editor()).toHaveValue('# D\n'));
      expect(screen.getByRole('heading', { name: 'x' })).toBeInTheDocument();
    });

    it('keeps unsaved work, and a document already in the workspace, when switching', async () => {
      setup({}, FILES, {
        sidebar: true,
        lastFolder: '/w',
        lastFile: '/w/a.md',
        recentFolders: ['/w', '/x'],
        workspaceFiles: { '/x': '/x/d.md', '/w': '/w/notes/b.md' }
      });
      await waitFor(() => expect(editor()).toHaveValue('# A\n'));
      const switcher = () => screen.getByRole('combobox', { name: 'Workspaces' });
      await fireEvent.input(editor(), { target: { value: 'unsaved' } });
      await fireEvent.change(switcher(), { target: { value: '/x' } });
      expect(await screen.findByRole('heading', { name: 'x' })).toBeInTheDocument();
      // Let the switch finish before going on.
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(editor()).toHaveValue('unsaved');

      await fireEvent.input(editor(), { target: { value: '# A\n' } });
      await fireEvent.change(switcher(), { target: { value: '/w' } });
      expect(await screen.findByRole('heading', { name: 'w' })).toBeInTheDocument();
      // a.md is already a document of /w, so it stays instead of b.md.
      expect(editor()).toHaveValue('# A\n');
    });
  });

  describe('menu', () => {
    const FILES = {
      '/w/a.md': '# A\n\nSome **bold** text.\n',
      '/w/notes/b.md': '# B\n',
      '/x/c.md': '# C\n'
    };
    const openMenu = () => click('Menu');
    const item = (name: string | RegExp) => screen.getByRole('menuitem', { name });
    const choose = async (name: string | RegExp) => {
      await openMenu();
      await fireEvent.click(item(name));
    };

    it('lists the commands, disabling those that need a document', async () => {
      setup({}, FILES);
      await openMenu();
      const labels = screen
        .getAllByRole('menuitem')
        .map((entry) => entry.querySelector('.label')?.textContent);
      expect(labels).toEqual([
        'New document',
        'Open a file',
        'Open a folder',
        'New workspace…',
        'Start page',
        'Save',
        'Save as…',
        'Version history…',
        'Copy Markdown source',
        'Copy as rich text',
        'Zoom in',
        'Zoom out',
        'Actual size',
        'Compare',
        'Toggle sidebar',
        'Take the tour'
      ]);
      for (const name of [
        'Start page',
        'Save',
        'Save as…',
        'Version history…',
        'Copy Markdown source',
        'Copy as rich text',
        'Zoom in',
        'Zoom out',
        'Actual size',
        'Compare'
      ]) {
        expect(item(name)).toBeDisabled();
      }
      expect(item('New document')).toHaveTextContent('Ctrl+N');

      await fireEvent.keyDown(window, { key: 'Escape' });
      expect(screen.queryByRole('menu', { name: 'Menu' })).toBeNull();
    });

    it('runs a command and closes', async () => {
      const platform = setup({}, FILES);
      await choose('Open a file');
      await waitFor(() => expect(editor()).toHaveValue(FILES['/w/a.md']));
      expect(screen.queryByRole('menu', { name: 'Menu' })).toBeNull();

      await fireEvent.input(editor(), { target: { value: 'changed\n' } });
      await choose('Save');
      await waitFor(() => expect(platform.files.get('/w/a.md')).toBe('changed\n'));
      platform.options.savePath = '/w/copy.md';
      await choose('Save as…');
      await waitFor(() => expect(platform.files.get('/w/copy.md')).toBe('changed\n'));
      await choose('Start page');
      await waitFor(() =>
        expect(screen.getByText('Open a Markdown file or start a new one.')).toBeInTheDocument()
      );
    });

    it('moves through the items with the keyboard, skipping disabled ones', async () => {
      setup({}, FILES);
      await openMenu();
      const press = (key: string) => fireEvent.keyDown(window, { key });
      await press('ArrowDown');
      expect(item('New document')).toHaveFocus();
      await press('ArrowUp');
      expect(item('Take the tour')).toHaveFocus();
      await press('Home');
      expect(item('New document')).toHaveFocus();
      await press('End');
      expect(item('Take the tour')).toHaveFocus();
      await press('ArrowDown');
      expect(item('New document')).toHaveFocus();
      for (let i = 0; i < 4; i++) await press('ArrowDown');
      // Everything between needs a document, so it is skipped.
      expect(item('Toggle sidebar')).toHaveFocus();
      await press('x');
      expect(item('Toggle sidebar')).toHaveFocus();
    });

    it('closes when clicking elsewhere', async () => {
      setup({}, FILES);
      await openMenu();
      await fireEvent.click(document.body);
      expect(screen.queryByRole('menu', { name: 'Menu' })).toBeNull();
    });

    it('copies the Markdown source or the formatted document', async () => {
      const platform = setup({}, FILES);
      await choose('Open a file');
      await waitFor(() => expect(editor()).toHaveValue(FILES['/w/a.md']));
      await fireEvent.input(editor(), {
        target: { value: '# A\n\nSome **bold** text, edited.\n' }
      });

      await choose('Copy Markdown source');
      await waitFor(() =>
        expect(platform.clipboard).toEqual({
          html: null,
          text: '# A\n\nSome **bold** text, edited.\n'
        })
      );
      expect(await screen.findByRole('status')).toHaveTextContent('Markdown copied');

      await choose('Copy as rich text');
      await waitFor(() => expect(platform.clipboard?.html).toContain('<strong>bold</strong>'));
      expect(platform.clipboard?.text).not.toContain('**');
    });

    it('reports a clipboard that cannot be written', async () => {
      const platform = setup({}, FILES);
      await choose('Open a file');
      await waitFor(() => expect(editor()).toBeInTheDocument());
      platform.failNext = 'clipboard is busy';
      await choose('Copy Markdown source');
      expect(await screen.findByRole('alert')).toHaveTextContent('clipboard is busy');
    });

    it('offers recent documents, best suggestion first, without the open one', async () => {
      const now = Date.now();
      setup({}, FILES, {
        recentFolders: ['/w', '/x'],
        recentFiles: ['/w/a.md', '/w/notes/b.md', '/x/c.md'],
        visits: { '/x/c.md': { opens: 20, last: now }, '/w/a.md': { opens: 1, last: now } }
      });
      await openMenu();
      const recent = within(screen.getByRole('group', { name: 'Recent documents' }));
      expect(
        recent
          .getAllByRole('menuitem')
          .map((entry) => entry.textContent?.replace(/\s+/g, ' ').trim())
      ).toEqual(['c.md /x', 'a.md /w', 'b.md /w/notes']);
      await fireEvent.click(recent.getByRole('menuitem', { name: /c\.md/ }));
      await waitFor(() => expect(editor()).toHaveValue('# C\n'));
      expect(await screen.findByRole('heading', { name: 'x' })).toBeInTheDocument();

      await openMenu();
      expect(screen.queryByRole('menuitem', { name: /c\.md/ })).toBeNull();
    });

    it('clears the recent documents from the menu, keeping the open one', async () => {
      const platform = setup({}, FILES, {
        recentFolders: ['/w'],
        recentFiles: ['/w/notes/b.md', '/x/c.md']
      });
      await click('Open File');
      await waitFor(() => expect(editor()).toBeInTheDocument());
      await choose('Clear recent documents');
      await waitFor(() => expect(savedSettings(platform).recentFiles).toEqual(['/w/a.md']));
      await openMenu();
      expect(screen.queryByRole('group', { name: 'Recent documents' })).toBeNull();
      expect(screen.queryByRole('menuitem', { name: 'Clear recent documents' })).toBeNull();
    });

    describe('in the menu bar', () => {
      const bar = (platform: MemoryPlatform, id: string) =>
        platform.menus.find((menu) => menu.id === id)!.items;

      it('shows the same commands under File, Edit, View and Help', async () => {
        const platform = setup({}, FILES, { recentFiles: ['/w/notes/b.md'] });
        await waitFor(() => expect(platform.menus).toHaveLength(4));
        expect(platform.menus.map((menu) => menu.title)).toEqual(['File', 'Edit', 'View', 'Help']);
        const file = bar(platform, 'file');
        expect(file[0]).toEqual({
          id: 'new',
          label: 'New document',
          keys: 'CmdOrCtrl+N',
          enabled: true,
          items: []
        });
        expect(file.find((item) => item.id === 'save')?.enabled).toBe(false);
        const recent = file.find((item) => item.label === 'Recent documents');
        expect(recent?.items.map((item) => item.label)).toEqual(['b.md']);
        expect(file.some((item) => item.id === 'clear-recent')).toBe(true);
        expect(bar(platform, 'edit').map((item) => item.id)).toEqual([
          'copy-source',
          'copy-visual'
        ]);
        expect(bar(platform, 'view').map((item) => item.keys)).toContain('CmdOrCtrl+=');
        expect(bar(platform, 'help').map((item) => item.label)).toEqual(['Take the tour']);

        // It follows the document: saving becomes possible once one is open.
        await click('Open File');
        await waitFor(() =>
          expect(bar(platform, 'file').find((item) => item.id === 'save')?.enabled).toBe(true)
        );
      });

      it('runs what is chosen there, but not a shortcut for the second time', async () => {
        const platform = setup({}, FILES, { recentFiles: ['/x/c.md'], recentFolders: ['/x'] });
        await waitFor(() => expect(platform.menus).toHaveLength(4));
        platform.chooseMenu('nothing');
        platform.chooseMenu('save');
        platform.chooseMenu('recent:/x/c.md');
        await waitFor(() => expect(editor()).toHaveValue('# C\n'));

        const shown = savedSettings(platform).sidebar;
        platform.chooseMenu('sidebar');
        await waitFor(() => expect(savedSettings(platform).sidebar).toBe(!shown));
        // The keys were handled in the window; the menu bar reporting them changes nothing.
        await shortcut('\\');
        platform.chooseMenu('sidebar');
        await waitFor(() => expect(savedSettings(platform).sidebar).toBe(shown));
        await new Promise((resolve) => setTimeout(resolve, 20));
        expect(savedSettings(platform).sidebar).toBe(shown);
      });
    });

    it('creates a workspace from a dialog while a document is open', async () => {
      const platform = setup({ folder: '/home' }, FILES);
      await click('New');
      await waitFor(() => expect(editor()).toBeInTheDocument());
      await choose('New workspace…');
      const dialog = screen.getByRole('dialog', { name: 'New workspace' });
      const name = within(dialog).getByRole('textbox', { name: 'Workspace name' });
      expect(name).toHaveFocus();
      expect(within(dialog).getByRole('button', { name: 'Create' })).toBeDisabled();
      await fireEvent.submit(name.closest('form')!);
      expect(platform.folders.size).toBe(0);

      await fireEvent.input(name, { target: { value: 'Novel' } });
      await fireEvent.click(within(dialog).getByRole('button', { name: 'Create' }));
      await waitFor(() => expect([...platform.folders]).toEqual(['/home/Novel']));
      expect(screen.queryByRole('dialog', { name: 'New workspace' })).toBeNull();
      expect(await screen.findByRole('heading', { name: 'Novel' })).toBeInTheDocument();
    });

    it('closes the workspace dialog with Escape or a click outside', async () => {
      const platform = setup({}, FILES);
      await choose('New workspace…');
      await fireEvent.keyDown(screen.getByRole('dialog', { name: 'New workspace' }), {
        key: 'Escape'
      });
      expect(screen.queryByRole('dialog', { name: 'New workspace' })).toBeNull();
      await choose('New workspace…');
      const dialog = screen.getByRole('dialog', { name: 'New workspace' });
      await fireEvent.keyDown(dialog, { key: 'a' });
      await fireEvent.click(dialog);
      expect(screen.getByRole('dialog', { name: 'New workspace' })).toBeInTheDocument();
      await fireEvent.click(dialog.parentElement!);
      expect(screen.queryByRole('dialog', { name: 'New workspace' })).toBeNull();
      expect(platform.folders.size).toBe(0);
    });
  });

  describe('links between documents and tags', () => {
    const FILES = {
      '/w/a.md': '# A\n\nSee [[b]] and [c](notes/c.md#second-part). #draft\n',
      '/w/b.md': '# B\n\n#draft #Work/alpha\n',
      '/w/notes/c.md': '# C\n\n## Second part\n\nBack to [[a]].\n'
    };
    const follow = async (kind: string, target: string) => {
      await fireEvent.input(screen.getByLabelText('Link target'), { target: { value: target } });
      await click(`Follow ${kind} in editor`);
    };
    const tree = () =>
      within(screen.getByRole('tree'))
        .getAllByRole('treeitem')
        .map((item) =>
          item.querySelector(':scope > .file, :scope > details > summary')?.textContent?.trim()
        );

    async function opened(file = 'a.md') {
      const platform = setup({}, FILES);
      await click('Open Folder');
      await click(file);
      await waitFor(() => expect(editor()).toBeInTheDocument());
      return platform;
    }

    it('gives the editor the documents and tags to offer', async () => {
      await opened();
      const field = screen.getByLabelText('Link target');
      expect(field).toHaveAttribute('data-files', 'c.md,a.md,b.md');
      await waitFor(() => expect(field).toHaveAttribute('data-tags', 'draft,Work/alpha'));
    });

    it('follows a document link to its document and heading', async () => {
      await opened();
      await follow('wiki', 'B');
      await waitFor(() => expect(screen.getByTestId('doc-name')).toHaveTextContent('b.md'));
      await follow('wiki', 'notes/c#Second part');
      await waitFor(() => expect(screen.getByTestId('doc-name')).toHaveTextContent('c.md'));
      await waitFor(() => expect(editor()).toHaveAttribute('data-went', '5'));
    });

    it('follows a link to a document, and to a heading of the same one', async () => {
      await opened();
      await follow('link', '<notes/c.md#second-part>');
      await waitFor(() => expect(screen.getByTestId('doc-name')).toHaveTextContent('c.md'));
      await waitFor(() => expect(editor()).toHaveAttribute('data-went', '5'));
      await follow('link', '#c');
      await waitFor(() => expect(editor()).toHaveAttribute('data-went', '0'));
      await follow('wiki', '#Second part');
      await waitFor(() => expect(editor()).toHaveAttribute('data-went', '5'));
    });

    it('stays where it is for the web, other files and headings that are not there', async () => {
      const platform = await opened();
      for (const target of ['https://a.example/x.md', 'pic.png', 'gone.md', '#nowhere']) {
        await follow('link', target);
      }
      await follow('wiki', 'b#nowhere');
      await waitFor(() => expect(screen.getByTestId('doc-name')).toHaveTextContent('b.md'));
      expect(editor()).toHaveAttribute('data-went', '-1');
      expect([...platform.files.keys()]).toEqual(Object.keys(FILES));
    });

    it('starts the document a link asks for when there is none', async () => {
      const platform = await opened('c.md');
      await follow('wiki', 'Fresh idea');
      await waitFor(() =>
        expect(screen.getByTestId('doc-name')).toHaveTextContent('Fresh idea.md')
      );
      expect(platform.files.get('/w/notes/Fresh idea.md')).toBe('');
      // A name that could not be a file's is left alone.
      await follow('wiki', 'no/such');
      expect([...platform.files.keys()].filter((path) => path.includes('such'))).toEqual([]);
    });

    it('lists the documents that link to the open one', async () => {
      await opened();
      await fireEvent.click(screen.getByRole('tab', { name: 'Outline' }));
      const linked = await screen.findByRole('region', { name: 'Linked from' });
      await waitFor(() =>
        expect(within(linked).getByRole('button')).toHaveTextContent('c.md notes')
      );
      await fireEvent.click(within(linked).getByRole('button'));
      await waitFor(() => expect(screen.getByTestId('doc-name')).toHaveTextContent('c.md'));
      await waitFor(() =>
        expect(screen.getByRole('region', { name: 'Linked from' })).toHaveTextContent('a.md')
      );
    });

    it('learns of a new link when the document is saved', async () => {
      await opened('b.md');
      await fireEvent.click(screen.getByRole('tab', { name: 'Outline' }));
      const linked = await screen.findByRole('region', { name: 'Linked from' });
      await waitFor(() => expect(linked).toHaveTextContent('a.md'));
      await fireEvent.input(editor(), { target: { value: 'Now see [[c]].' } });
      await click('Save');
      await fireEvent.click(screen.getByRole('tab', { name: 'Files' }));
      await click('c.md');
      await fireEvent.click(screen.getByRole('tab', { name: 'Outline' }));
      await waitFor(() =>
        expect(
          within(screen.getByRole('region', { name: 'Linked from' }))
            .getAllByRole('button')
            .map((button) => button.textContent?.trim())
        ).toEqual(['a.md', 'b.md'])
      );
    });

    it('has no such list for a document outside a folder or without a file', async () => {
      setup({}, FILES);
      await click('New');
      await fireEvent.click(screen.getByRole('tab', { name: 'Outline' }));
      expect(screen.queryByRole('region', { name: 'Linked from' })).toBeNull();
      await follow('wiki', 'Nothing');
      await follow('link', 'a.md');
      expect(screen.getByTestId('doc-name')).toHaveTextContent('Untitled.md');
    });

    it('narrows the file list to a tag, from the list or from the text', async () => {
      await opened();
      const draft = await screen.findByRole('button', { name: '#draft 2' });
      expect(tree()).toEqual(['notes', 'c.md', 'a.md', 'b.md']);
      await fireEvent.click(draft);
      expect(tree()).toEqual(['a.md', 'b.md']);
      await fireEvent.input(screen.getByRole('searchbox', { name: 'Filter files' }), {
        target: { value: 'zzz' }
      });
      expect(screen.getByText('No files match “#draft zzz”.')).toBeInTheDocument();
      await fireEvent.input(screen.getByRole('searchbox', { name: 'Filter files' }), {
        target: { value: '' }
      });
      await fireEvent.click(screen.getByRole('button', { name: '#draft 2' }));
      expect(tree()).toHaveLength(4);

      await fireEvent.click(screen.getByRole('tab', { name: 'Outline' }));
      await follow('tag', 'work');
      expect(screen.getByRole('tab', { name: 'Files' })).toHaveAttribute('aria-selected', 'true');
      expect(tree()).toEqual(['b.md']);
    });

    it('reads the documents again after links were rewritten', async () => {
      const platform = await opened('b.md');
      await fireEvent.click(screen.getByRole('tab', { name: 'Outline' }));
      await waitFor(() =>
        expect(screen.getByRole('region', { name: 'Linked from' })).toHaveTextContent('a.md')
      );
      await fireEvent.click(screen.getByRole('tab', { name: 'Files' }));
      await click('Actions for b.md');
      await fireEvent.click(screen.getByRole('menuitem', { name: 'Rename' }));
      const dialog = screen.getByRole('dialog', { name: 'Rename' });
      await fireEvent.input(within(dialog).getByRole('textbox'), { target: { value: 'done' } });
      await fireEvent.click(within(dialog).getByRole('button', { name: 'Rename' }));
      await waitFor(() => expect(platform.files.get('/w/a.md')).toContain('[[done]]'));
      await fireEvent.click(screen.getByRole('tab', { name: 'Outline' }));
      await waitFor(() =>
        expect(screen.getByRole('region', { name: 'Linked from' })).toHaveTextContent('a.md')
      );
    });
  });

  describe('files in the sidebar', () => {
    const FILES = { '/w/a.md': '# A\n', '/w/notes/b.md': '# B\n' };

    async function opened(options: MemoryOptions = {}, settings?: Record<string, unknown>) {
      const platform = setup(options, FILES, settings);
      await click('Open Folder');
      await screen.findByRole('button', { name: 'a.md' });
      return platform;
    }

    async function act(entry: string, action: string) {
      await click(`Actions for ${entry}`);
      await fireEvent.click(screen.getByRole('menuitem', { name: action }));
    }

    async function name(title: string, label: string, value: string, button = 'Create') {
      const dialog = screen.getByRole('dialog', { name: title });
      await fireEvent.input(within(dialog).getByRole('textbox', { name: label }), {
        target: { value }
      });
      await fireEvent.click(within(dialog).getByRole('button', { name: button }));
    }

    const tree = () =>
      within(screen.getByRole('tree'))
        .getAllByRole('treeitem')
        .map((item) =>
          item.querySelector(':scope > .file, :scope > details > summary')?.textContent?.trim()
        );

    it('creates a document in the folder and opens it', async () => {
      const platform = await opened();
      await click('New file');
      const dialog = screen.getByRole('dialog', { name: 'New file' });
      const field = within(dialog).getByRole('textbox', { name: 'File name' });
      expect(field).toHaveFocus();
      await fireEvent.input(field, { target: { value: '.hidden' } });
      expect(within(dialog).getByRole('button', { name: 'Create' })).toBeDisabled();

      await name('New file', 'File name', 'Plan');
      await waitFor(() => expect(screen.getByTestId('doc-name')).toHaveTextContent('Plan.md'));
      expect(platform.files.get('/w/Plan.md')).toBe('');
      expect(tree()).toEqual(['notes', 'b.md', 'a.md', 'Plan.md']);
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('creates a folder and a document inside it', async () => {
      const platform = await opened();
      await click('New folder');
      await name('New folder', 'Folder name', 'drafts');
      await waitFor(() => expect(tree()).toEqual(['drafts', 'notes', 'b.md', 'a.md']));

      await act('drafts', 'New folder');
      await name('New folder', 'Folder name', 'old');
      await waitFor(() => expect(platform.folders.has('/w/drafts/old')).toBe(true));

      await act('drafts', 'New file');
      await name('New file', 'File name', 'one.md');
      await waitFor(() => expect(editor()).toBeInTheDocument());
      expect(platform.files.has('/w/drafts/one.md')).toBe(true);
      expect(tree()).toEqual(['drafts', 'old', 'one.md', 'notes', 'b.md', 'a.md']);
    });

    it('says so when the name is taken', async () => {
      const platform = await opened();
      await click('New file');
      await name('New file', 'File name', 'a');
      expect(await screen.findByRole('alert')).toHaveTextContent('/w/a.md already exists');
      expect(platform.files.get('/w/a.md')).toBe('# A\n');
    });

    it('moves a document to another folder and fixes the links that lead to it', async () => {
      const platform = setup(
        {},
        { '/w/a.md': 'See [b](notes/b.md).\n', '/w/notes/b.md': '# B\n', '/w/done/c.md': '' },
        { recentFiles: ['/w/notes/b.md'] }
      );
      await click('Open Folder');
      await click('a.md');
      await waitFor(() => expect(editor()).toHaveValue('See [b](notes/b.md).\n'));
      await act('b.md', 'Move to…');
      const dialog = screen.getByRole('dialog', { name: 'Actions for b.md' });
      const folders = within(dialog).getByRole('combobox', { name: 'Folder to move it to' });
      expect([...folders.querySelectorAll('option')].map((option) => option.textContent)).toEqual([
        'w',
        'done'
      ]);
      await fireEvent.change(folders, { target: { value: '/w/done' } });
      await fireEvent.click(within(dialog).getByRole('button', { name: 'Move' }));

      await waitFor(() => expect(platform.files.has('/w/done/b.md')).toBe(true));
      await waitFor(() => expect(editor()).toHaveValue('See [b](done/b.md).\n'));
      expect(platform.files.get('/w/a.md')).toBe('See [b](done/b.md).\n');
      expect(screen.getByTestId('doc-state')).toHaveTextContent('Saved');
      expect(await screen.findByRole('status')).toHaveTextContent(
        'Documents with updated links: 1'
      );
      expect(screen.queryByRole('dialog')).toBeNull();
      await waitFor(() =>
        expect(savedSettings(platform).recentFiles).toEqual(['/w/a.md', '/w/done/b.md'])
      );
    });

    it('renames the open document and remembers it by its new name', async () => {
      const platform = await opened({}, { recentFiles: ['/w/notes/b.md', '/w/a.md'] });
      await click('a.md');
      await waitFor(() => expect(editor()).toHaveValue('# A\n'));
      await act('a.md', 'Rename');
      const dialog = screen.getByRole('dialog', { name: 'Rename' });
      const field = within(dialog).getByRole('textbox', { name: 'File name' }) as HTMLInputElement;
      expect(field).toHaveValue('a.md');
      // Only the name is selected, so typing leaves the extension.
      expect([field.selectionStart, field.selectionEnd]).toEqual([0, 1]);

      await name('Rename', 'File name', 'first', 'Rename');
      await waitFor(() => expect(screen.getByTestId('doc-name')).toHaveTextContent('first.md'));
      expect(platform.files.has('/w/a.md')).toBe(false);
      expect(editor()).toHaveValue('# A\n');
      await waitFor(() => expect(platform.title).toBe('first.md — Senkron'));
      await waitFor(() =>
        expect(savedSettings(platform).recentFiles).toEqual(['/w/first.md', '/w/notes/b.md'])
      );
    });

    it('takes the notes of the open document along when it is renamed or removed', async () => {
      const platform = await opened();
      await click('a.md');
      await waitFor(() => expect(editor()).toHaveValue('# A\n'));
      await fireEvent.click(screen.getByRole('tab', { name: 'Notes' }));
      await fireEvent.input(screen.getByRole('textbox', { name: 'Write a note…' }), {
        target: { value: 'Keep me' }
      });
      await click('Add note');
      await waitFor(() => expect(platform.files.has('/w/a.md.notes.json')).toBe(true));
      const written = platform.files.get('/w/a.md.notes.json');

      await fireEvent.click(screen.getByRole('tab', { name: 'Files' }));
      await act('a.md', 'Rename');
      await name('Rename', 'File name', 'first', 'Rename');
      await waitFor(() => expect(screen.getByTestId('doc-name')).toHaveTextContent('first.md'));
      await waitFor(() => expect(platform.files.get('/w/first.md.notes.json')).toBe(written));
      expect(platform.files.has('/w/a.md.notes.json')).toBe(false);
      expect(screen.queryByRole('alert')).toBeNull();
      expect(screen.getByTestId('notes-count')).toHaveTextContent('1');

      await screen.findByRole('button', { name: 'Actions for first.md' });
      await act('first.md', 'Move to trash');
      await waitFor(() =>
        expect(platform.trashed).toEqual(['/w/first.md', '/w/first.md.notes.json'])
      );
      expect(screen.queryByRole('alert')).toBeNull();
      expect([...platform.files.keys()]).toEqual(['/w/notes/b.md']);
    });

    it('renames a folder, or leaves it when the name does not change', async () => {
      const platform = await opened({}, { recentFiles: ['/w/notes/b.md', '/w/a.md'] });
      await act('notes', 'Rename');
      const dialog = screen.getByRole('dialog', { name: 'Rename' });
      const field = within(dialog).getByRole('textbox', {
        name: 'Folder name'
      }) as HTMLInputElement;
      expect([field.selectionStart, field.selectionEnd]).toEqual([0, 5]);
      await fireEvent.click(within(dialog).getByRole('button', { name: 'Rename' }));
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(platform.files.has('/w/notes/b.md')).toBe(true);

      await fireEvent.keyDown(screen.getByText('notes'), { key: 'F2' });
      await name('Rename', 'Folder name', 'ideas', 'Rename');
      await waitFor(() => expect(tree()).toEqual(['ideas', 'b.md', 'a.md']));
      await waitFor(() =>
        expect(savedSettings(platform).recentFiles).toEqual(['/w/ideas/b.md', '/w/a.md'])
      );
    });

    it('moves the open document to the trash and stops offering it', async () => {
      const platform = await opened({}, { recentFiles: ['/w/notes/b.md', '/w/a.md'] });
      await click('b.md');
      await waitFor(() => expect(editor()).toHaveValue('# B\n'));
      await act('notes', 'Move to trash');
      await waitFor(() => expect(platform.trashed).toEqual(['/w/notes']));
      expect(platform.confirmations).toEqual([
        'Move the folder “notes” and everything in it to the trash?'
      ]);
      await waitFor(() => expect(screen.queryByLabelText('Markdown editor')).toBeNull());
      await waitFor(() => expect(tree()).toEqual(['a.md']));
      await waitFor(() => expect(savedSettings(platform).recentFiles).toEqual(['/w/a.md']));
    });

    it('keeps the file when the answer is no', async () => {
      const platform = await opened({ confirm: () => false });
      await act('a.md', 'Move to trash');
      await waitFor(() => expect(platform.confirmations).toEqual(['Move “a.md” to the trash?']));
      expect(platform.trashed).toEqual([]);
      expect(tree()).toEqual(['notes', 'b.md', 'a.md']);
    });

    it('closes the name dialog without doing anything', async () => {
      const platform = await opened();
      await act('a.md', 'Rename');
      await fireEvent.keyDown(screen.getByRole('dialog', { name: 'Rename' }), { key: 'Escape' });
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(platform.files.has('/w/a.md')).toBe(true);
    });
  });

  describe('zoom', () => {
    const FILES = { '/w/a.md': '# A\n', '/w/notes/b.md': '# B\n' };
    const page = () => document.querySelector('.document') as HTMLElement;
    const picker = () => screen.getByTestId('zoom') as HTMLSelectElement;
    const scale = () => page().dataset.zoom;
    const interfaceScale = () => (document.querySelector('.app') as HTMLElement).dataset.scale;

    async function open(platform: MemoryPlatform, path: string) {
      platform.options.file = path;
      await click('Open File');
      await waitFor(() => expect(editor()).toHaveValue(FILES[path as keyof typeof FILES]));
    }

    it('scales only the document, stepping with the keyboard', async () => {
      const platform = setup({}, FILES);
      expect(screen.queryByTestId('zoom')).toBeNull();
      await open(platform, '/w/a.md');
      expect(scale()).toBe('1');
      expect(picker().selectedOptions[0].textContent).toBe('100%');
      await shortcut('=');
      expect(scale()).toBe('1.1');
      await shortcut('+', { shiftKey: true });
      expect(scale()).toBe('1.25');
      expect(page().style.getPropertyValue('--zoom')).toBe('1.25');
      expect(picker().selectedOptions[0].textContent).toBe('125%');
      // The interface around the document keeps its size.
      expect(interfaceScale()).toBe('1');
      await shortcut('-');
      await shortcut('-');
      await shortcut('-');
      expect(scale()).toBe('0.9');
      await shortcut('0');
      expect(scale()).toBe('1');
    });

    it('zooms from the menu and to a chosen scale', async () => {
      const platform = setup({}, FILES);
      await click('Menu');
      expect(screen.getByRole('menuitem', { name: 'Zoom in' })).toBeDisabled();
      await fireEvent.keyDown(window, { key: 'Escape' });
      await open(platform, '/w/a.md');
      const choose = async (name: string) => {
        await click('Menu');
        await fireEvent.click(screen.getByRole('menuitem', { name }));
      };
      await choose('Zoom in');
      expect(scale()).toBe('1.1');
      await choose('Zoom out');
      await choose('Zoom out');
      expect(scale()).toBe('0.9');
      await choose('Actual size');
      expect(scale()).toBe('1');

      await fireEvent.change(picker(), { target: { value: '2' } });
      expect(scale()).toBe('2');
      expect([...picker().options].map((option) => option.textContent)).toContain('67%');
    });

    it('remembers the scale of each document', async () => {
      const platform = setup({}, FILES);
      await open(platform, '/w/a.md');
      await fireEvent.change(picker(), { target: { value: '1.5' } });
      await waitFor(() => expect(savedSettings(platform).zooms).toEqual({ '/w/a.md': 1.5 }));

      await open(platform, '/w/notes/b.md');
      expect(scale()).toBe('1');
      await shortcut('-');
      expect(scale()).toBe('0.9');
      await waitFor(() =>
        expect(savedSettings(platform).zooms).toEqual({ '/w/a.md': 1.5, '/w/notes/b.md': 0.9 })
      );

      await open(platform, '/w/a.md');
      expect(scale()).toBe('1.5');
      // Back at the actual size, a document is no longer listed.
      await shortcut('0');
      await waitFor(() => expect(savedSettings(platform).zooms).toEqual({ '/w/notes/b.md': 0.9 }));
    });

    it('restores a stored scale, even an unusual one', async () => {
      setup({}, FILES, { lastFile: '/w/a.md', zooms: { '/w/a.md': 1.33 } });
      await waitFor(() => expect(editor()).toHaveValue('# A\n'));
      expect(scale()).toBe('1.33');
      expect(picker().selectedOptions[0].textContent).toBe('133%');
    });

    it('keeps the scale of a new document when it is saved, and not for the next one', async () => {
      const platform = setup({}, FILES);
      await click('New');
      await waitFor(() => expect(editor()).toBeInTheDocument());
      await shortcut('=');
      await shortcut('=');
      expect(scale()).toBe('1.25');
      await fireEvent.input(editor(), { target: { value: 'draft' } });
      platform.options.savePath = '/w/draft.md';
      await click('Save');
      await waitFor(() => expect(savedSettings(platform).zooms).toEqual({ '/w/draft.md': 1.25 }));
      expect(scale()).toBe('1.25');

      await click('New');
      await waitFor(() => expect(editor()).toHaveValue(''));
      expect(scale()).toBe('1');
      await shortcut('=');
      await open(platform, '/w/a.md');
      // The unsaved document's scale does not leak into the file opened after it.
      expect(scale()).toBe('1');
      expect(savedSettings(platform).zooms).toEqual({ '/w/draft.md': 1.25 });
    });

    it('sizes the interface separately, from the view menu', async () => {
      const platform = setup({}, FILES, { uiScale: 1.1 });
      expect(interfaceScale()).toBe('1.1');
      await open(platform, '/w/a.md');
      await click('View');
      const control = screen.getByTestId('ui-scale') as HTMLSelectElement;
      expect(control.selectedOptions[0].textContent).toBe('110%');
      expect(screen.getByText('Interface size')).toBeInTheDocument();
      await fireEvent.change(control, { target: { value: '1.25' } });
      expect(interfaceScale()).toBe('1.25');
      expect(scale()).toBe('1');
      await waitFor(() => expect(savedSettings(platform).uiScale).toBe(1.25));
      expect(savedSettings(platform).zooms).toEqual({});
    });
  });

  describe('version history', () => {
    const menu = async (name: string) => {
      await click('Menu');
      await fireEvent.click(screen.getByRole('menuitem', { name }));
    };

    async function edited() {
      const platform = setup();
      await click('Open File');
      await waitFor(() => expect(editor()).toHaveValue('# A\n'));
      await fireEvent.input(editor(), { target: { value: '# A\n\nsecond\n' } });
      await click('Save');
      await waitFor(() => expect(platform.versions.get('/w/a.md')).toHaveLength(2));
      return platform;
    }

    it('is not offered for a document without a file', async () => {
      setup();
      await click('New');
      await click('Menu');
      expect(screen.getByRole('menuitem', { name: 'Version history…' })).toBeDisabled();
    });

    it('lists the versions, compares with one and puts it back', async () => {
      const platform = await edited();
      await menu('Version history…');
      const dialog = await screen.findByRole('dialog', { name: 'Version history' });
      const versions = await within(dialog).findAllByRole('button');
      expect(versions.map((button) => button.textContent?.trim()).pop()).toBe(
        'Delete all versions'
      );
      expect(versions).toHaveLength(3);
      await fireEvent.click(versions[1]);
      expect(screen.queryByRole('dialog', { name: 'Version history' })).toBeNull();

      const diff = await screen.findByRole('dialog', { name: 'Compare' });
      expect(within(diff).getByTestId('diff-stats')).toHaveTextContent('+2 −0');
      await fireEvent.click(within(diff).getByRole('button', { name: 'Restore this version' }));
      await waitFor(() => expect(editor()).toHaveValue('# A\n'));
      expect(screen.queryByRole('dialog', { name: 'Compare' })).toBeNull();
      expect(screen.getByTestId('doc-state')).toHaveTextContent('Unsaved changes');
      expect(screen.getByRole('status')).toHaveTextContent('Version restored. Save to keep it.');
      expect(platform.files.get('/w/a.md')).toBe('# A\n\nsecond\n');
    });

    it('does not offer to put back a version that is the same, or another file', async () => {
      await edited();
      await menu('Version history…');
      const dialog = await screen.findByRole('dialog', { name: 'Version history' });
      await fireEvent.click((await within(dialog).findAllByRole('button'))[0]);
      const diff = await screen.findByRole('dialog', { name: 'Compare' });
      expect(within(diff).getByRole('button', { name: 'Restore this version' })).toBeDisabled();
      await fireEvent.click(within(diff).getByRole('button', { name: 'Close comparison' }));
      await click('Compare');
      expect(await screen.findByRole('dialog', { name: 'Compare' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Restore this version' })).toBeNull();
    });

    it('deletes all versions once the user is sure', async () => {
      const answers = [false, true, true];
      const asked: string[] = [];
      const platform = setup({
        confirm: (message) => {
          asked.push(message);
          return answers.shift() ?? true;
        }
      });
      await click('Open File');
      await waitFor(() => expect(editor()).toHaveValue('# A\n'));
      await menu('Version history…');
      const dialog = await screen.findByRole('dialog', { name: 'Version history' });
      const clear = await within(dialog).findByRole('button', { name: 'Delete all versions' });

      await fireEvent.click(clear);
      await waitFor(() => expect(asked).toHaveLength(1));
      expect(asked[0]).toBe('Delete every earlier version of “a.md”? This cannot be undone.');
      expect(platform.versions.get('/w/a.md')).toHaveLength(1);

      platform.failNext = 'history is locked';
      await fireEvent.click(clear);
      expect(await screen.findByRole('alert')).toHaveTextContent('history is locked');

      await fireEvent.click(clear);
      await waitFor(() => expect(platform.versions.has('/w/a.md')).toBe(false));
      expect(await within(dialog).findByText(/No earlier versions yet/)).toBeInTheDocument();
      expect(within(dialog).queryByRole('button')).toBeNull();
    });

    it('says so when the versions cannot be read', async () => {
      const platform = await edited();
      platform.failNext = 'history is locked';
      await menu('Version history…');
      expect(await screen.findByRole('alert')).toHaveTextContent('history is locked');
      expect(screen.queryByRole('dialog', { name: 'Version history' })).toBeNull();

      await menu('Version history…');
      const dialog = await screen.findByRole('dialog', { name: 'Version history' });
      const versions = await within(dialog).findAllByRole('button');
      platform.failNext = 'version is gone';
      await fireEvent.click(versions[0]);
      await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('version is gone'));
      expect(screen.queryByRole('dialog', { name: 'Compare' })).toBeNull();
    });

    it('closes with the document it belongs to', async () => {
      await edited();
      await menu('Version history…');
      await screen.findByRole('dialog', { name: 'Version history' });
      await shortcut('n');
      await waitFor(() =>
        expect(screen.queryByRole('dialog', { name: 'Version history' })).toBeNull()
      );
    });
  });

  describe('comparing', () => {
    const FILES = { '/w/a.md': 'one\ntwo\nthree\n', '/w/b.md': 'one\n2\nthree\nfour\n' };
    const compareButton = () => screen.getByRole('button', { name: 'Compare' });
    const rows = (kind: string) =>
      [
        ...document.querySelectorAll(`.text[data-kind="${kind}"], tr[data-kind="${kind}"] > .text`)
      ].map((cell) => cell.textContent?.trim());

    async function openA(options: MemoryOptions = {}) {
      const platform = setup(options, FILES);
      expect(compareButton()).toBeDisabled();
      await click('Open File');
      await waitFor(() => expect(editor()).toHaveValue(FILES['/w/a.md']));
      return platform;
    }

    it('shows what was typed since the file was saved', async () => {
      await openA();
      await click('Compare');
      expect(await screen.findByText('No differences.')).toBeInTheDocument();
      expect(screen.getByTestId('diff-stats')).toHaveTextContent('+0 −0');
      await click('Close comparison');
      expect(screen.queryByRole('dialog', { name: 'Compare' })).toBeNull();

      await fireEvent.input(editor(), { target: { value: 'one\ntwo words\nthree\nfour\n' } });
      await shortcut('d');
      expect(await screen.findByTestId('diff-other')).toHaveTextContent('a.md');
      expect(screen.getByTestId('diff-stats')).toHaveTextContent('+2 −1');
      expect(rows('removed')).toEqual(['two']);
      expect(rows('added')).toEqual(['two words', 'four']);
      expect(document.querySelector('[data-kind="added"] mark')).toHaveTextContent('words');
      expect(compareButton()).toHaveAttribute('aria-pressed', 'true');

      await fireEvent.keyDown(window, { key: 'Escape' });
      expect(screen.queryByRole('dialog', { name: 'Compare' })).toBeNull();
      await shortcut('d');
      expect(await screen.findByRole('dialog', { name: 'Compare' })).toBeInTheDocument();
      await shortcut('d');
      expect(screen.queryByRole('dialog', { name: 'Compare' })).toBeNull();
    });

    it('compares with another file and leaves the document as it is', async () => {
      const platform = await openA();
      await click('Compare');
      platform.options.file = '/w/b.md';
      await click('With another file…');
      await waitFor(() => expect(screen.getByTestId('diff-other')).toHaveTextContent('b.md'));
      expect(rows('removed')).toEqual(['2', 'four']);
      expect(rows('added')).toEqual(['two']);
      expect(editor()).toHaveValue(FILES['/w/a.md']);
      expect(screen.getByTestId('doc-name')).toHaveTextContent('a.md');

      // Cancelling the picker keeps the comparison that is shown.
      platform.options.file = null;
      await click('With another file…');
      await Promise.resolve();
      expect(screen.getByTestId('diff-other')).toHaveTextContent('b.md');
    });

    it('asks for a file when the document was never saved', async () => {
      const platform = setup({}, FILES);
      await click('New');
      await waitFor(() => expect(editor()).toBeInTheDocument());
      await fireEvent.input(editor(), { target: { value: 'one\n' } });
      platform.options.file = '/w/b.md';
      await click('Compare');
      expect(await screen.findByTestId('diff-other')).toHaveTextContent('b.md');
      expect(screen.getByTestId('diff-stats')).toHaveTextContent('+0 −3');
    });

    it('hides long unchanged stretches', async () => {
      const long = Array.from({ length: 30 }, (_, i) => `line ${i + 1}`).join('\n') + '\n';
      setup({}, { '/w/a.md': long });
      await click('Open File');
      await waitFor(() => expect(editor()).toHaveValue(long));
      await fireEvent.input(editor(), {
        target: { value: long.replace('line 15\n', 'changed\n') }
      });
      await click('Compare');
      expect(await screen.findByText('Unchanged lines: 11')).toBeInTheDocument();
      expect(screen.getByText('Unchanged lines: 12')).toBeInTheDocument();
      // Three lines of context on each side of the change, in both columns.
      expect(rows('same')).toHaveLength(12);
      await click('Inline');
      expect(rows('same')).toHaveLength(6);
      expect(screen.getByText('Unchanged lines: 11')).toBeInTheDocument();
    });

    it('lays the two versions side by side, or in one column', async () => {
      await openA();
      await fireEvent.input(editor(), { target: { value: 'one\ntwo words\nthree\nfour\n' } });
      await click('Compare');
      const table = () => document.querySelector('.diff table') as HTMLElement;
      await waitFor(() => expect(table()).toHaveAttribute('data-layout', 'split'));
      const side = (name: string) =>
        [...document.querySelectorAll(`td[data-side="${name}"]`)].map(
          (cell) => `${cell.getAttribute('data-kind')}:${cell.textContent?.trim()}`
        );
      expect(side('left')).toEqual(['same:one', 'removed:two', 'same:three', 'empty:']);
      expect(side('right')).toEqual(['same:one', 'added:two words', 'same:three', 'added:four']);
      expect(screen.getByRole('button', { name: 'Side by side' })).toHaveAttribute(
        'aria-pressed',
        'true'
      );

      await click('Inline');
      expect(table()).toHaveAttribute('data-layout', 'inline');
      expect(document.querySelectorAll('td[data-side]')).toHaveLength(0);
      expect(rows('removed')).toEqual(['two']);
      await click('Side by side');
      expect(side('left')).toHaveLength(4);
    });

    it('compares the rendered documents block by block', async () => {
      const FILES = { '/w/a.md': '# Title\n\nA **bold** claim.\n\n- one\n- two\n' };
      setup({}, FILES);
      await click('Open File');
      await waitFor(() => expect(editor()).toHaveValue(FILES['/w/a.md']));
      await fireEvent.input(editor(), {
        target: { value: '# Title\n\nA *modest* claim.\n\n- one\n- two\n\nNew ending.\n' }
      });
      await click('Compare');
      const dialog = await screen.findByRole('dialog', { name: 'Compare' });
      await fireEvent.click(within(dialog).getByRole('button', { name: 'Preview' }));
      expect(document.querySelector('.diff table')).toHaveAttribute('data-content', 'visual');
      // Blocks, not lines: one paragraph replaced, one added.
      expect(screen.getByTestId('diff-stats')).toHaveTextContent('+2 −1');

      await waitFor(() =>
        expect(dialog.querySelector('td[data-kind="removed"] strong')).toHaveTextContent('bold')
      );
      expect(dialog.querySelector('td[data-kind="added"] em')).toHaveTextContent('modest');
      expect(dialog.querySelector('td[data-kind="same"] h1')).toHaveTextContent('Title');
      expect(dialog.querySelectorAll('td[data-side="right"][data-kind="added"]')).toHaveLength(2);
      expect(dialog.textContent).not.toContain('**');

      await fireEvent.click(within(dialog).getByRole('button', { name: 'Inline' }));
      await waitFor(() =>
        expect(dialog.querySelector('tr[data-kind="added"] em')).toHaveTextContent('modest')
      );
      await fireEvent.click(within(dialog).getByRole('button', { name: 'Source' }));
      expect(rows('removed')).toEqual(['A **bold** claim.']);
    });

    it('does not follow links in the rendered comparison', async () => {
      const FILES = { '/w/a.md': 'See [the site](https://example.com) and [notes](other.md).\n' };
      setup({}, FILES);
      await click('Open File');
      await waitFor(() => expect(editor()).toHaveValue(FILES['/w/a.md']));
      await fireEvent.input(editor(), { target: { value: FILES['/w/a.md'] + '\nMore.\n' } });
      await click('Compare');
      const dialog = await screen.findByRole('dialog', { name: 'Compare' });
      await fireEvent.click(within(dialog).getByRole('button', { name: 'Preview' }));
      const link = await within(dialog).findAllByRole('link', { name: 'the site' });
      // fireEvent returns false when the default action was prevented.
      expect(await fireEvent.click(link[0])).toBe(false);
      expect(await fireEvent.click(within(dialog).getAllByRole('link', { name: 'notes' })[0])).toBe(
        false
      );
      expect(await fireEvent.click(within(dialog).getByRole('button', { name: 'Source' }))).toBe(
        true
      );
    });

    it('reports a file that cannot be read and closes when another document opens', async () => {
      const platform = await openA();
      platform.files.delete('/w/a.md');
      await click('Compare');
      expect(await screen.findByRole('alert')).toHaveTextContent('No such file');
      expect(screen.queryByRole('dialog', { name: 'Compare' })).toBeNull();

      platform.files.set('/w/a.md', FILES['/w/a.md']);
      await click('Compare');
      expect(await screen.findByRole('dialog', { name: 'Compare' })).toBeInTheDocument();
      expect(screen.queryByRole('alert')).toBeNull();
      await click('New');
      await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Compare' })).toBeNull());
    });
  });

  describe('cloud storage', () => {
    const cloud = [
      { provider: 'icloud' as const, account: null, path: '/w' },
      { provider: 'google-drive' as const, account: 'ada@example.com', path: '/drive' }
    ];

    it('lists the synced folders on the welcome screen and opens them', async () => {
      setup({ folder: null, cloud });
      expect(await screen.findByRole('heading', { name: 'Cloud folders' })).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: /Google Drive.*ada@example\.com/ })
      ).toBeInTheDocument();
      await fireEvent.click(screen.getByRole('button', { name: /iCloud Drive/ }));
      expect(await screen.findByRole('heading', { name: 'w' })).toBeInTheDocument();
      expect(screen.getByTestId('root-cloud')).toHaveAttribute('title', 'iCloud Drive');
    });

    it('shows no section without synced folders, or when they cannot be listed', async () => {
      const platform = new MemoryPlatform({}, {});
      platform.cloudFolders = async () => {
        throw new Error('no home folder');
      };
      render(App, { platform });
      await Promise.resolve();
      expect(screen.queryByRole('heading', { name: 'Cloud folders' })).toBeNull();
      expect(screen.queryByRole('alert')).toBeNull();
    });

    it('marks only folders inside cloud storage', async () => {
      setup({ cloud: [cloud[1]] });
      await click('Open Folder');
      expect(await screen.findByRole('heading', { name: 'w' })).toBeInTheDocument();
      expect(screen.queryByTestId('root-cloud')).toBeNull();
    });

    it('reloads a file that was synced while the window was away', async () => {
      const platform = setup();
      await click('Open File');
      await waitFor(() => expect(editor()).toHaveValue('# A\n'));
      await fireEvent.focus(window);
      expect(screen.queryByRole('status')).toBeNull();

      platform.files.set('/w/a.md', '# From the phone\n');
      await fireEvent.focus(window);
      await waitFor(() => expect(editor()).toHaveValue('# From the phone\n'));
      expect(await screen.findByRole('status')).toHaveTextContent(
        'Reloaded: the file changed on disk'
      );
      expect(screen.getByTestId('doc-state')).toHaveTextContent('Saved');
    });

    it('keeps unsaved text, shows the conflict and asks before overwriting', async () => {
      const platform = setup({ confirm: () => false });
      await click('Open File');
      await waitFor(() => expect(editor()).toHaveValue('# A\n'));
      await fireEvent.input(editor(), { target: { value: '# Mine\n' } });
      platform.files.set('/w/a.md', '# Theirs\n');
      await fireEvent.focus(window);

      expect(await screen.findByTestId('doc-conflict')).toHaveTextContent('Changed on disk');
      expect(editor()).toHaveValue('# Mine\n');
      await click('Save');
      await waitFor(() => expect(platform.confirmations).toHaveLength(1));
      expect(platform.confirmations[0]).toMatch(/changed by another program/);
      expect(platform.files.get('/w/a.md')).toBe('# Theirs\n');

      platform.options.confirm = () => true;
      await click('Save');
      await waitFor(() => expect(platform.files.get('/w/a.md')).toBe('# Mine\n'));
      await waitFor(() => expect(screen.queryByTestId('doc-conflict')).toBeNull());
    });
  });

  it('removes a recent folder that cannot be opened', async () => {
    const platform = setup({ folder: null }, undefined, { recentFolders: ['/w'] });
    platform.listTree = async () => {
      throw new Error('folder is gone');
    };
    await fireEvent.click(screen.getByTitle('/w'));
    expect(await screen.findByRole('alert')).toHaveTextContent('folder is gone');
    await waitFor(() => expect(screen.queryByTitle('/w')).toBeNull());
  });

  it('resolves images relative to the open document', async () => {
    setup();
    await click('Open File');
    await waitFor(() => expect(editor().dataset.image).toBe('asset://localhost/w/pic.png'));
    await click('New');
    await waitFor(() => expect(editor().dataset.image).toBe(''));
  });

  describe('export', () => {
    const openMenu = async () => {
      await click('Open File');
      await waitFor(() => expect(screen.getByRole('button', { name: 'Export' })).toBeEnabled());
      await click('Export');
    };
    const choose = (label: RegExp) =>
      fireEvent.click(screen.getByRole('menuitem', { name: label }));

    it('is unavailable without a document', () => {
      setup();
      expect(screen.getByRole('button', { name: 'Export' })).toBeDisabled();
    });

    it('saves a Word document and confirms it', async () => {
      const platform = setup();
      await openMenu();
      expect(
        screen.getAllByRole('menuitem').map((item) => item.querySelector('.label')?.textContent)
      ).toEqual([
        'HTML file…',
        'Word document…',
        'PDF or print…',
        'Plain text…',
        'Copy as rich text'
      ]);
      await choose(/Word document/);
      expect(await screen.findByRole('status')).toHaveTextContent('Exported a.docx');
      const bytes = platform.binaries.get('/w/a.docx') as Uint8Array;
      // A Word file is a ZIP archive.
      expect([...bytes.subarray(0, 4)]).toEqual([0x50, 0x4b, 3, 4]);
      expect(platform.saveDialogs.at(-1)).toMatchObject({ suggestedName: 'a.docx', kind: 'docx' });
    });

    it('saves a self-contained HTML file and confirms it', async () => {
      const platform = setup();
      await openMenu();
      await choose(/HTML file/);
      expect(await screen.findByRole('status')).toHaveTextContent('Exported a.html');
      expect(platform.files.get('/w/a.html')).toContain('<h1>A</h1>');
      expect(screen.queryByRole('menu')).toBeNull();
    });

    it('saves plain text', async () => {
      const platform = setup();
      await openMenu();
      await choose(/Plain text/);
      await waitFor(() => expect(platform.files.get('/w/a.txt')).toBe('A\n'));
    });

    it('copies rich text', async () => {
      const platform = setup();
      await openMenu();
      await choose(/Copy as rich text/);
      expect(await screen.findByRole('status')).toHaveTextContent('Copied as rich text');
      expect(platform.clipboard?.html).toContain('<h1>A</h1>');
    });

    it('prints the rendered document, with diagrams drawn', async () => {
      const platform = setup({}, { '/w/a.md': '# A\n\n```mermaid\ngraph TD\n```\n' });
      await openMenu();
      await choose(/PDF or print/);
      await waitFor(() => expect(platform.printed).toBe(1));
      const printRoot = document.getElementById('print-root');
      expect(printRoot?.querySelector('h1')).toHaveTextContent('A');
      expect(printRoot?.querySelector('figure.diagram svg')).not.toBeNull();
      expect(screen.queryByRole('status')).toBeNull();
    });

    it('says nothing when the save dialog is cancelled', async () => {
      const platform = setup({ savePath: null });
      await openMenu();
      await choose(/HTML file/);
      await waitFor(() => expect(platform.saveDialogs).toHaveLength(1));
      expect(screen.queryByRole('status')).toBeNull();
      expect(screen.queryByRole('alert')).toBeNull();
    });

    it('reports a failed export', async () => {
      const platform = setup();
      await openMenu();
      platform.failNext = 'disk full';
      await choose(/HTML file/);
      expect(await screen.findByRole('alert')).toHaveTextContent('disk full');
    });

    it('closes the menu with Escape or a click elsewhere and supports arrow keys', async () => {
      setup();
      await openMenu();
      const menu = screen.getByRole('menu');
      await fireEvent.keyDown(menu, { key: 'ArrowDown' });
      expect(screen.getByRole('menuitem', { name: /HTML file/ })).toHaveFocus();
      await fireEvent.keyDown(menu, { key: 'ArrowUp' });
      expect(screen.getByRole('menuitem', { name: /Copy as rich text/ })).toHaveFocus();
      await fireEvent.keyDown(menu, { key: 'a' });
      await fireEvent.keyDown(menu, { key: 'Escape' });
      expect(screen.queryByRole('menu')).toBeNull();
      expect(screen.getByRole('button', { name: 'Export' })).toHaveFocus();

      await click('Export');
      await fireEvent.click(document.body);
      expect(screen.queryByRole('menu')).toBeNull();
      await fireEvent.keyDown(screen.getByRole('button', { name: 'Export' }), { key: 'Escape' });
    });
  });

  it('ignores unrelated keys', async () => {
    const platform = setup();
    await fireEvent.keyDown(window, { key: 's' });
    await shortcut('s', { altKey: true });
    await fireEvent.keyDown(window, { key: 's', metaKey: true });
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

  describe('assistant', () => {
    const tabAssistant = () => screen.getByRole('tab', { name: 'Assistant' });
    const box = () => screen.getByRole('textbox', { name: 'Message the assistant…' });
    const ask = async (text: string) => {
      await fireEvent.input(box(), { target: { value: text } });
      await click('Send');
    };
    /** Opens the folder and a.md, and the assistant's tab, with `answer` standing in for Claude Code. */
    const start = async (answer?: MemoryOptions['assistant'], settings?: object) => {
      const platform = setup({ assistant: answer }, undefined, settings as Record<string, unknown>);
      await click('Open Folder');
      await fireEvent.click(await screen.findByRole('button', { name: 'a.md' }));
      await waitFor(() => expect(editor().value).toBe('# A\n'));
      await fireEvent.click(tabAssistant());
      return platform;
    };

    it('is off until the user turns it on, and nothing is looked for before', async () => {
      const platform = await start(() => ({ text: 'x', session: null }));
      const find = vi.spyOn(platform, 'findAssistant');
      expect(screen.getByText(/are sent to Anthropic by Claude Code/)).toBeInTheDocument();
      expect(screen.queryByRole('textbox', { name: 'Message the assistant…' })).toBeNull();
      expect(find).not.toHaveBeenCalled();

      await click('Turn on the assistant');
      await waitFor(() => expect(box()).toBeInTheDocument());
      expect(find).toHaveBeenCalledTimes(1);
      await waitFor(() => expect(savedSettings(platform)).toMatchObject({ assistant: true }));

      await click('Turn off the assistant');
      expect(screen.getByRole('button', { name: 'Turn on the assistant' })).toBeInTheDocument();
      await waitFor(() => expect(savedSettings(platform)).toMatchObject({ assistant: false }));
    });

    it('says when Claude Code is not installed', async () => {
      await start(undefined, { assistant: true });
      expect(await screen.findByRole('alert')).toHaveTextContent('Claude Code was not found');
    });

    it('saves the document, lets the assistant change it and shows the result', async () => {
      const asked: { folder: string; prompt: string; before: string | undefined }[] = [];
      const platform = await start(
        ({ folder, prompt }, files) => {
          asked.push({ folder, prompt, before: files.files.get('/w/a.md') });
          files.files.set('/w/a.md', '# A, improved\n');
          files.files.set('/w/summary.md', '# Summary\n');
          return { text: 'I rewrote the title.', session: 'abc-12345' };
        },
        { assistant: true }
      );
      await waitFor(() => expect(box()).toBeInTheDocument());
      await fireEvent.input(editor(), { target: { value: '# A\n\nUnsaved line\n' } });
      await ask('Improve the title');

      expect(await screen.findByText('I rewrote the title.')).toBeInTheDocument();
      // The assistant worked on what the editor held, not on an older file.
      expect(asked).toEqual([
        {
          folder: '/w',
          prompt: 'The document open in the editor is "a.md".\n\nImprove the title',
          before: '# A\n\nUnsaved line\n'
        }
      ]);
      await waitFor(() => expect(editor().value).toBe('# A, improved\n'));
      expect(screen.getByTestId('doc-state')).toHaveTextContent('Saved');
      // What was there before can be had back from the version history.
      expect(
        (platform.versions.get('/w/a.md') ?? []).some(
          (version) => version.kept && version.contents === '# A\n\nUnsaved line\n'
        )
      ).toBe(true);
      // A file the assistant made shows up among the files.
      await fireEvent.click(screen.getByRole('tab', { name: 'Files' }));
      expect(await screen.findByRole('button', { name: 'summary.md' })).toBeInTheDocument();
    });

    it('shows a failure in the conversation and can start over', async () => {
      await start(
        () => {
          throw new Error('Not logged in');
        },
        { assistant: true }
      );
      await waitFor(() => expect(box()).toBeInTheDocument());
      await ask('Hello');
      expect(await screen.findByRole('alert')).toHaveTextContent('Not logged in');
      await click('New conversation');
      expect(screen.queryByText('Hello')).toBeNull();
    });

    it('stops an answer that is awaited', async () => {
      await start(() => new Promise(() => {}), { assistant: true });
      await waitFor(() => expect(box()).toBeInTheDocument());
      await ask('Take your time');
      await click('Stop');
      expect(await screen.findByRole('alert')).toHaveTextContent('Stopped');
      expect(screen.getByRole('button', { name: 'Send' })).toBeInTheDocument();
    });

    it('asks for a folder', async () => {
      setup({ assistant: () => ({ text: 'x', session: null }) }, undefined, { assistant: true });
      await fireEvent.click(tabAssistant());
      expect(
        await screen.findByText('Open a folder for the assistant to work in.')
      ).toBeInTheDocument();
    });
  });

  describe('notes and comments', () => {
    const TEXT = 'Hello brave new world\n';
    const SIDECAR = '/w/a.md.notes.json';
    const tabNotes = () => screen.getByRole('tab', { name: 'Notes' });
    const box = () => screen.getByRole('textbox', { name: 'Write a note…' });
    const stored = (platform: MemoryPlatform, path = SIDECAR) =>
      JSON.parse(platform.files.get(path) ?? '{"notes":"missing"}').notes;
    const select = async (from: number, to: number) => {
      editor().setSelectionRange(from, to);
      await fireEvent.select(editor());
    };
    const write = async (text: string, button: string) => {
      await fireEvent.input(box(), { target: { value: text } });
      await click(button);
    };
    const start = async (files: Record<string, string> = {}, options: MemoryOptions = {}) => {
      const platform = new MemoryPlatform(
        { '/w/a.md': TEXT, ...files },
        { folder: '/w', file: '/w/a.md', ...options }
      );
      render(App, { platform });
      await click('Open File');
      await waitFor(() => expect(editor().value).toBe(TEXT));
      await fireEvent.click(tabNotes());
      return platform;
    };
    const existing = JSON.stringify({
      version: 1,
      notes: [
        {
          id: 'c1',
          text: 'Which one?',
          created: '2026-12-14T10:00:00.000Z',
          updated: null,
          anchor: { from: 6, to: 11, quote: 'brave', before: 'Hello ', after: ' new world' }
        }
      ]
    });

    it('takes the notes along in an export only when asked to', async () => {
      const platform = await start({ [SIDECAR]: existing });
      await waitFor(() => expect(screen.getByTestId('notes-count')).toHaveTextContent('1'));
      await click('Export');
      const option = screen.getByRole('menuitemcheckbox', { name: /Include notes and comments/ });
      expect(option).toHaveAttribute('aria-checked', 'false');
      await fireEvent.click(screen.getByRole('menuitem', { name: /HTML file/ }));
      await waitFor(() => expect(platform.files.has('/w/a.html')).toBe(true));
      expect(platform.files.get('/w/a.html')).not.toContain('Which one?');

      await click('Export');
      await fireEvent.click(
        screen.getByRole('menuitemcheckbox', { name: /Include notes and comments/ })
      );
      expect(
        screen.getByRole('menuitemcheckbox', { name: /Include notes and comments/ })
      ).toHaveAttribute('aria-checked', 'true');
      await waitFor(() => expect(savedSettings(platform)).toMatchObject({ exportNotes: true }));
      platform.files.delete('/w/a.html');
      await fireEvent.click(screen.getByRole('menuitem', { name: /HTML file/ }));
      await waitFor(() => expect(platform.files.has('/w/a.html')).toBe(true));
      const html = platform.files.get('/w/a.html') ?? '';
      expect(html).toContain('<mark class="note">brave</mark>');
      expect(html).toContain('<h2>Notes</h2>');
      expect(html).toContain('Which one?');
    });

    it('resolves a comment: it leaves the count, the export and stays faint in the editor', async () => {
      const platform = await start({ [SIDECAR]: existing });
      await waitFor(() => expect(screen.getByTestId('notes-count')).toHaveTextContent('1'));
      await click('Mark as resolved');
      await waitFor(() => expect(stored(platform)[0]).toMatchObject({ resolved: true }));
      expect(screen.queryByTestId('notes-count')).toBeNull();
      expect(screen.queryByText('Which one?')).toBeNull();
      await click('Export');
      expect(screen.queryByRole('menuitemcheckbox')).toBeNull();
      await click('Export');

      await fireEvent.click(screen.getByRole('checkbox', { name: 'Show resolved (1)' }));
      await click('Reopen');
      await waitFor(() => expect(stored(platform)[0].resolved).toBeUndefined());
      expect(screen.getByTestId('notes-count')).toHaveTextContent('1');
    });

    it('lists the notes of the whole folder and opens a document at a note', async () => {
      const other = JSON.stringify({
        version: 1,
        notes: [
          {
            id: 'o1',
            text: 'Check the second',
            created: '2026-12-14T10:00:00.000Z',
            updated: null,
            anchor: { from: 0, to: 6, quote: 'second', before: 'The ', after: ' file' }
          }
        ]
      });
      await start({
        [SIDECAR]: existing,
        '/w/sub/b.md': 'The second file\n',
        '/w/sub/b.md.notes.json': other
      });
      await click('Open Folder');
      await click('All documents');
      const b = await screen.findByRole('region', { name: 'b.md' });
      expect(screen.getByRole('region', { name: 'a.md' })).toHaveTextContent('Which one?');
      await fireEvent.click(within(b).getByRole('button', { name: /Check the second/ }));
      await waitFor(() => expect(editor().value).toBe('The second file\n'));
      await waitFor(() => expect(editor().dataset.selected).toBe('4-10'));
      await click('This document');
      expect(screen.getByText('Check the second')).toBeInTheDocument();
    });

    it('does not offer to export notes when there are none', async () => {
      await start();
      await click('Export');
      expect(screen.queryByRole('menuitemcheckbox')).toBeNull();
    });

    it('asks for a document first', async () => {
      setup();
      await fireEvent.click(tabNotes());
      expect(screen.getByText('Open a document to see its notes.')).toBeInTheDocument();
    });

    it('keeps a note about the document in a file named after it', async () => {
      const platform = await start();
      expect(screen.getByText(/No notes yet/)).toBeInTheDocument();
      await write('Check the numbers', 'Add note');
      await waitFor(() => expect(stored(platform)).toHaveLength(1));
      expect(stored(platform)[0]).toMatchObject({ text: 'Check the numbers', anchor: null });
      expect(screen.getByTestId('notes-count')).toHaveTextContent('1');
      expect(screen.getByTestId('notes-file')).toHaveTextContent('a.md.notes.json');
      // The document itself is not touched.
      expect(platform.files.get('/w/a.md')).toBe(TEXT);
      expect(screen.getByTestId('doc-state')).toHaveTextContent('Saved');
    });

    it('comments on the selected text and marks it in the editor', async () => {
      const platform = await start();
      await select(6, 11);
      expect(screen.getByTestId('note-selection')).toHaveTextContent('brave');
      await write('Which one?', 'Comment on selection');
      await waitFor(() => expect(stored(platform)).toHaveLength(1));
      expect(stored(platform)[0].anchor).toMatchObject({ from: 6, to: 11, quote: 'brave' });
      expect(editor().dataset.notes).toBe('6-11');

      // The card leads back to the text, and lights up while the cursor is in it.
      const card = screen.getByRole('listitem');
      expect(card).toHaveClass('active');
      await select(0, 0);
      expect(card).not.toHaveClass('active');
      await fireEvent.click(screen.getByRole('button', { name: 'brave' }));
      expect(editor().dataset.selected).toBe('6-11');
    });

    it('shows the notes a document already has', async () => {
      const platform = await start({ [SIDECAR]: existing });
      expect(await screen.findByText('Which one?')).toBeInTheDocument();
      expect(editor().dataset.notes).toBe('6-11');
      expect(platform.writes).toEqual([]);
    });

    it('follows a comment through edits and stores its place when the document is saved', async () => {
      const platform = await start({ [SIDECAR]: existing });
      await screen.findByText('Which one?');
      await fireEvent.input(editor(), { target: { value: `> ${TEXT}` } });
      await click('Shift comments in editor');
      expect(editor().dataset.notes).toBe('8-13');
      expect(platform.writes).toEqual([]);

      await click('Save');
      await waitFor(() => expect(stored(platform)[0].anchor.from).toBe(8));
      expect(stored(platform)[0].anchor.quote).toBe('brave');
    });

    it('keeps a comment whose text was deleted, and finds it again on save', async () => {
      await start({ [SIDECAR]: existing });
      await screen.findByText('Which one?');
      await click('Delete commented text in editor');
      expect(
        screen.getByText('The commented text is no longer in the document')
      ).toBeInTheDocument();
      expect(editor().dataset.notes).toBe('');

      await fireEvent.input(editor(), { target: { value: `Oh. ${TEXT}` } });
      await click('Save');
      await waitFor(() => expect(editor().dataset.notes).toBe('10-15'));
    });

    it('rewrites and deletes a note, asking before it is gone', async () => {
      let agree = false;
      const platform = await start({ [SIDECAR]: existing }, { confirm: () => agree });
      await screen.findByText('Which one?');
      await click('Edit');
      await fireEvent.input(screen.getByRole('textbox', { name: 'Edit' }), {
        target: { value: 'This one.' }
      });
      await fireEvent.click(
        within(screen.getByRole('listitem')).getByRole('button', { name: 'Save' })
      );
      await waitFor(() => expect(stored(platform)[0].text).toBe('This one.'));

      await click('Delete');
      await waitFor(() => expect(platform.confirmations).toEqual(['Delete this note?']));
      expect(screen.getByText('This one.')).toBeInTheDocument();

      agree = true;
      await click('Delete');
      await waitFor(() => expect(platform.trashed).toEqual([SIDECAR]));
      expect(screen.queryByText('This one.')).toBeNull();
      expect(screen.queryByTestId('notes-count')).toBeNull();
    });

    it('reports a question that could not be asked', async () => {
      await start(
        { [SIDECAR]: existing },
        {
          confirm: () => {
            throw new Error('no dialog');
          }
        }
      );
      await screen.findByText('Which one?');
      await click('Delete');
      expect(await screen.findByRole('alert')).toHaveTextContent('no dialog');
      expect(screen.getByText('Which one?')).toBeInTheDocument();
    });

    it('holds the notes of a new document until it has a file', async () => {
      const platform = setup({ savePath: '/w/new.md' });
      await click('New');
      await fireEvent.click(tabNotes());
      expect(screen.getByTestId('notes-file')).toHaveTextContent('once it is saved');
      await write('Remember the title', 'Add note');
      expect(screen.getByText('Remember the title')).toBeInTheDocument();
      expect(platform.writes).toEqual([]);

      await fireEvent.input(editor(), { target: { value: 'text' } });
      await click('Save');
      await waitFor(() => expect(stored(platform, '/w/new.md.notes.json')).toHaveLength(1));
      expect(screen.getByTestId('notes-file')).toHaveTextContent('new.md.notes.json');
    });

    it('shows each document its own notes', async () => {
      const platform = await start({ [SIDECAR]: existing, '/w/b.md': 'B\n' });
      await screen.findByText('Which one?');
      platform.options.file = '/w/b.md';
      await click('Open File');
      await waitFor(() => expect(editor().value).toBe('B\n'));
      expect(screen.queryByText('Which one?')).toBeNull();
      expect(screen.getByText(/No notes yet/)).toBeInTheDocument();
      expect(editor().dataset.notes).toBe('');
    });

    it('switches notes off for a notes file it cannot read', async () => {
      const platform = await start({ [SIDECAR]: 'not json' });
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'The notes file a.md.notes.json could not be read'
      );
      expect(screen.queryByRole('textbox', { name: 'Write a note…' })).toBeNull();
      expect(platform.files.get(SIDECAR)).toBe('not json');
    });

    it('opens the notes with the keyboard, ready to write', async () => {
      const platform = new MemoryPlatform({ '/w/a.md': TEXT }, { file: '/w/a.md' });
      platform.writeSetting(SETTINGS_KEY, JSON.stringify({ sidebar: false }));
      render(App, { platform });
      await click('Open File');
      await waitFor(() => expect(editor().value).toBe(TEXT));
      await shortcut('N', { shiftKey: true });
      await waitFor(() => expect(box()).toHaveFocus());
      expect(tabNotes()).toHaveAttribute('aria-selected', 'true');
    });
  });

  describe('tour', () => {
    const tourDialog = () => screen.queryByRole('dialog', { name: 'A short tour of Senkron' });
    const launch = (settings?: Record<string, unknown>) => {
      const platform = new MemoryPlatform({ '/w/a.md': '# A\n' }, { folder: '/w' });
      if (settings) platform.writeSetting(SETTINGS_KEY, JSON.stringify(settings));
      render(App, { platform, firstTour: true });
      return platform;
    };

    it('opens on a first launch and not again once it was left', async () => {
      const platform = launch();
      expect(tourDialog()).toHaveTextContent('Welcome to Senkron');
      await click('Skip');
      expect(tourDialog()).toBeNull();
      await waitFor(() => expect(savedSettings(platform).toured).toBe(true));
    });

    it('stays away after it was shown once', () => {
      launch({ toured: true });
      expect(tourDialog()).toBeNull();
    });

    it('does not open by itself where the app is not asked to', () => {
      setup();
      expect(tourDialog()).toBeNull();
    });

    it('opens again from the menu and ends on the last step', async () => {
      const platform = setup();
      await click('Menu');
      await fireEvent.click(screen.getByRole('menuitem', { name: 'Take the tour' }));
      expect(tourDialog()).toHaveTextContent('Step 1 of 6');
      for (let step = 1; step < 6; step++) await click('Next');
      expect(tourDialog()).toHaveTextContent('Yours, and private');
      await click('Start writing');
      expect(tourDialog()).toBeNull();
      await waitFor(() => expect(savedSettings(platform).toured).toBe(true));
    });
  });

  describe('sidebar width', () => {
    const edge = () => screen.getByRole('separator', { name: 'Resize sidebar' });
    const width = () => Number(edge().getAttribute('aria-valuenow'));

    it('follows a drag of its edge, within limits, and is remembered', async () => {
      const platform = setup();
      expect(width()).toBe(15);
      await fireEvent.pointerMove(edge(), { clientX: 400 });
      expect(width()).toBe(15);

      await fireEvent.pointerDown(edge(), { clientX: 240, pointerId: 1 });
      await fireEvent.pointerMove(edge(), { clientX: 320 });
      expect(width()).toBe(20);
      await fireEvent.pointerMove(edge(), { clientX: 2000 });
      expect(width()).toBe(36);
      await fireEvent.pointerMove(edge(), { clientX: 0 });
      expect(width()).toBe(12);
      await fireEvent.pointerMove(edge(), { clientX: 272 });
      await fireEvent.pointerUp(edge());
      await fireEvent.pointerMove(edge(), { clientX: 600 });
      expect(width()).toBe(17);
      await waitFor(() => expect(savedSettings(platform).sidebarWidth).toBe(17));
    });

    it('moves with the arrow keys and returns to the usual width on a double click', async () => {
      setup({}, undefined, { sidebarWidth: 20 });
      expect(width()).toBe(20);
      await fireEvent.keyDown(edge(), { key: 'ArrowRight' });
      expect(width()).toBe(21);
      await fireEvent.keyDown(edge(), { key: 'ArrowLeft' });
      await fireEvent.keyDown(edge(), { key: 'ArrowLeft' });
      await fireEvent.keyDown(edge(), { key: 'Enter' });
      expect(width()).toBe(19);
      await fireEvent.pointerDown(edge(), { clientX: 10, pointerId: 1 });
      await fireEvent.pointerCancel(edge());
      await fireEvent.pointerMove(edge(), { clientX: 500 });
      expect(width()).toBe(19);
      await fireEvent.dblClick(edge());
      expect(width()).toBe(15);
    });

    it('drags the other way where text runs right to left', async () => {
      setup({}, undefined, { language: 'ar' });
      const rtl = screen.getByRole('separator');
      await fireEvent.pointerDown(rtl, { clientX: 500, pointerId: 1 });
      await fireEvent.pointerMove(rtl, { clientX: 468 });
      expect(rtl).toHaveAttribute('aria-valuenow', '17');
      await fireEvent.keyDown(rtl, { key: 'ArrowLeft' });
      expect(rtl).toHaveAttribute('aria-valuenow', '18');
    });

    it('goes away with the sidebar', async () => {
      setup({}, undefined, { sidebar: false });
      expect(screen.queryByRole('separator')).toBeNull();
    });
  });
  describe('pictures, recordings and other files', () => {
    const FILES = {
      '/w/a.md': '# A\n\n#draft\n',
      '/w/clip.mp4': 'mp4',
      '/w/data.csv': 'name,qty\npen,2\n',
      '/w/pics/cat.png': 'png',
      '/w/pics/dog.jpg': 'jpg',
      '/w/report.pdf': 'pdf'
    };
    const tree = () =>
      within(screen.getByRole('tree'))
        .getAllByRole('treeitem')
        .map((item) =>
          item.querySelector(':scope > .file, :scope > details > summary')?.textContent?.trim()
        );
    const show = (name: string) =>
      fireEvent.click(
        within(screen.getByRole('group', { name: 'What the file list shows' })).getByRole(
          'button',
          {
            name
          }
        )
      );
    const viewer = () => screen.queryByTestId('viewer');

    async function opened(settings?: Record<string, unknown>) {
      const platform = setup({}, FILES, settings);
      await click('Open Folder');
      await screen.findByRole('tree');
      return platform;
    }

    it('lists documents only until another mode is chosen', async () => {
      await opened();
      expect(tree()).toEqual(['a.md']);
      await show('Media');
      await waitFor(() => expect(tree()).toEqual(['pics', 'cat.png', 'dog.jpg', 'clip.mp4']));
      // Tags belong to documents.
      expect(screen.queryByRole('group', { name: 'Tags' })).not.toBeInTheDocument();
      await show('All files');
      await waitFor(() =>
        expect(tree()).toEqual([
          'pics',
          'cat.png',
          'dog.jpg',
          'a.md',
          'clip.mp4',
          'data.csv',
          'report.pdf'
        ])
      );
      await show('Documents');
      await waitFor(() => expect(tree()).toEqual(['a.md']));
    });

    it('remembers the mode', async () => {
      const platform = await opened();
      await show('Media');
      await waitFor(() => expect(savedSettings(platform).shows).toBe('media'));
    });

    it('starts in the mode that was remembered, and says when there is nothing to list', async () => {
      const platform = setup({}, { '/w/a.md': '# A\n' }, { shows: 'media' });
      await click('Open Folder');
      expect(
        await screen.findByText('No pictures, video or audio in this folder.')
      ).toBeInTheDocument();
      platform.files.clear();
      await show('All files');
      expect(await screen.findByText('This folder is empty.')).toBeInTheDocument();
    });

    it('shows a picture in place of the document, which stays open behind it', async () => {
      await opened();
      await click('a.md');
      await waitFor(() => expect(editor()).toBeInTheDocument());
      await fireEvent.input(editor(), { target: { value: '# A\n\nunsaved' } });
      await show('Media');
      await click('cat.png');
      expect(viewer()).toHaveAttribute('data-type', 'image');
      expect(screen.getByRole('img', { name: 'cat.png' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'cat.png' })).toHaveClass('active');
      expect(screen.getByTestId('viewer-place')).toHaveTextContent('1 / 3');

      await click('Next file');
      expect(screen.getByRole('img', { name: 'dog.jpg' })).toBeInTheDocument();
      await click('Next file');
      expect(viewer()).toHaveAttribute('data-type', 'video');
      expect(screen.getByRole('button', { name: 'Next file' })).toBeDisabled();

      await click('Close viewer');
      expect(viewer()).not.toBeInTheDocument();
      // Nothing was asked and nothing was lost.
      expect(editor().value).toBe('# A\n\nunsaved');
    });

    it('steps through what the filter leaves in the list', async () => {
      await opened();
      await show('Media');
      await waitFor(() => expect(tree()).toContain('clip.mp4'));
      await fireEvent.input(screen.getByRole('searchbox', { name: 'Filter files' }), {
        target: { value: 'pics' }
      });
      await click('dog.jpg');
      expect(screen.getByTestId('viewer-place')).toHaveTextContent('2 / 2');
    });

    it('reads a text file, and has no preview for what it cannot show', async () => {
      await opened();
      await show('All files');
      await waitFor(() => expect(tree()).toContain('data.csv'));
      await click('data.csv');
      expect(await screen.findByText(/pen,2/)).toBeInTheDocument();
      await click('report.pdf');
      expect(screen.getByText('There is no preview for this kind of file.')).toBeInTheDocument();
    });

    it('goes back to writing when a document is chosen', async () => {
      await opened();
      await show('All files');
      await waitFor(() => expect(tree()).toContain('data.csv'));
      await click('a.md');
      await waitFor(() => expect(editor().value).toBe('# A\n\n#draft\n'));
      await click('report.pdf');
      expect(viewer()).toBeInTheDocument();
      // The document that is already open closes the viewer as well.
      await click('a.md');
      expect(viewer()).not.toBeInTheDocument();
      expect(editor().value).toBe('# A\n\n#draft\n');
    });

    it('shows the file in its folder, and reports when that fails', async () => {
      const platform = await opened();
      await show('Media');
      await click('clip.mp4');
      await click('Show in folder');
      await waitFor(() => expect(platform.revealed).toEqual(['/w/clip.mp4']));
      platform.failNext = 'no file manager';
      await click('Show in folder');
      expect(await screen.findByText('no file manager')).toBeInTheDocument();
    });

    it('follows a file that is renamed and puts away one that is trashed', async () => {
      const platform = await opened();
      await show('Media');
      await click('clip.mp4');
      await click('Actions for clip.mp4');
      await fireEvent.click(screen.getByRole('menuitem', { name: 'Rename' }));
      const dialog = screen.getByRole('dialog', { name: 'Rename' });
      await fireEvent.input(within(dialog).getByRole('textbox'), { target: { value: 'holiday' } });
      await fireEvent.click(within(dialog).getByRole('button', { name: 'Rename' }));
      await waitFor(() => expect(platform.files.has('/w/holiday.mp4')).toBe(true));
      await waitFor(() =>
        expect(screen.getByRole('heading', { name: 'holiday.mp4' })).toBeInTheDocument()
      );

      await click('Actions for holiday.mp4');
      await fireEvent.click(screen.getByRole('menuitem', { name: 'Move to trash' }));
      await waitFor(() => expect(platform.trashed).toEqual(['/w/holiday.mp4']));
      await waitFor(() => expect(viewer()).not.toBeInTheDocument());
    });

    it('follows a link to a picture or a recording into the viewer', async () => {
      await opened();
      await click('a.md');
      await waitFor(() => expect(editor()).toBeInTheDocument());
      await fireEvent.input(screen.getByLabelText('Link target'), {
        target: { value: 'pics/cat.png' }
      });
      await click('Follow link in editor');
      await waitFor(() => expect(viewer()).toHaveAttribute('data-type', 'image'));
      // It is not in the list of documents, so there is nothing to step to.
      expect(screen.queryByTestId('viewer-place')).not.toBeInTheDocument();
      await fireEvent.keyDown(window, { key: 'Escape' });
      expect(viewer()).not.toBeInTheDocument();

      await fireEvent.input(screen.getByLabelText('Link target'), {
        target: { value: 'report.pdf' }
      });
      await click('Follow link in editor');
      // Neither does a picture that is not there.
      await fireEvent.input(screen.getByLabelText('Link target'), {
        target: { value: 'pics/gone.png' }
      });
      await click('Follow link in editor');
      await new Promise((done) => setTimeout(done, 20));
      expect(viewer()).not.toBeInTheDocument();
    });

    it('closes the viewer when another document is opened', async () => {
      await opened();
      await show('Media');
      await click('cat.png');
      expect(viewer()).toBeInTheDocument();
      await click('New');
      await waitFor(() => expect(viewer()).not.toBeInTheDocument());
    });
  });
});
