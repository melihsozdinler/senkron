<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import { backlinks, hasTag, tagCounts } from '$lib/core/catalog';
  import { cloudFolderOf, cloudName, type CloudFolder } from '$lib/core/cloud';
  import { docName, isDirty } from '$lib/core/document';
  import { detectLanguage, LANGUAGES, textDirection } from '$lib/core/i18n';
  import type { ExportNotes } from '$lib/core/export/notes';
  import { DOCUMENT_CSS } from '$lib/core/export/theme';
  import { flattenTree } from '$lib/core/fuzzy';
  import { editablePath, type ImageFormat } from '$lib/core/image-edit';
  import { imageUrl } from '$lib/core/images';
  import { linkedPath, resolveWiki, wikiHeading, wikiName } from '$lib/core/links';
  import { fileType, isMediaPath, placeOf, SHOWS, viewable } from '$lib/core/media';
  import {
    currentHeading,
    findHeading,
    outline,
    type OutlineItem
  } from '$lib/core/markdown/outline';
  import { locate, withOpenNotes, type LiveNote, type Note } from '$lib/core/notes';
  import {
    basename,
    dirname,
    isEntryName,
    isFolderName,
    isInside,
    isMarkdownPath,
    joinPath,
    movedPath
  } from '$lib/core/paths';
  import {
    findMenuItem,
    nativeMenus,
    runsFromMenuBar,
    type MenuSection
  } from '$lib/core/menu';
  import { formatMoment } from '$lib/core/moment';
  import { formatZoom, rememberZoom, zoomChoices, zoomIn, zoomOut } from '$lib/core/zoom';
  import {
    forgetVisit,
    pruneTransitions,
    recordTransition,
    recordVisit,
    suggest
  } from '$lib/core/suggest';
  import { positionOf, type LineMatch } from '$lib/core/search';
  import {
    addRecent,
    MAX_RECENT_FILES,
    parseSettings,
    clampSidebar,
    MAX_SIDEBAR_WIDTH,
    MIN_SIDEBAR_WIDTH,
    SIDEBAR_WIDTH,
    rememberPosition,
    SETTINGS_KEY,
    type Settings
  } from '$lib/core/settings';
  import { hasModifier, isMacPlatform, shortcutLabel } from '$lib/core/shortcuts';
  import { describeStats, textStats } from '$lib/core/stats';
  import { describeFormat } from '$lib/core/text-format';
  import {
    countFiles,
    filterTree,
    keepFiles,
    moveTargets,
    type FileEntry
  } from '$lib/core/tree';
  import Editor from '$lib/editor/Editor.svelte';
  import type { FollowedLink } from '$lib/editor/links';
  import { renderDiagram } from '$lib/editor/preview/widgets';
  import type { DocVersion, Platform } from '$lib/platform/port';
  import {
    copyRichText,
    exportDocx,
    exportHtml,
    exportText,
    printDocument,
    renderFragment,
    type ExportContext
  } from '$lib/state/exporter';
  import { i18n, t, tCount } from '$lib/state/i18n.svelte';
  import { WorkspaceCatalog } from '$lib/state/catalog.svelte';
  import { compare, compareVersion, type Comparison } from '$lib/state/compare';
  import { openImage, saveEdited, storeImages, type EditableImage } from '$lib/state/images';
  import { Assistant } from '$lib/state/assistant.svelte';
  import { FolderNotes, Notes } from '$lib/state/notes.svelte';
  import { Workspace } from '$lib/state/workspace.svelte';
  import BacklinkList from './BacklinkList.svelte';
  import AppMenu from './AppMenu.svelte';
  import TourDialog from './TourDialog.svelte';
  import Tooltips from './Tooltips.svelte';
  import DiffView from './DiffView.svelte';
  import { browserCodec, type ImageCodec } from './image-codec';
  import HistoryDialog from './HistoryDialog.svelte';
  import ImageDialog from './ImageDialog.svelte';
  import NameDialog from './NameDialog.svelte';
  import AllNotes from './AllNotes.svelte';
  import AssistantPanel from './AssistantPanel.svelte';
  import NotesPanel from './NotesPanel.svelte';
  import ExportMenu, { type ExportAction } from './ExportMenu.svelte';
  import FileTree, { type TreeAction } from './FileTree.svelte';
  import Icon, { type IconName } from './Icon.svelte';
  import OutlinePanel from './OutlinePanel.svelte';
  import PickDialog from './PickDialog.svelte';
  import QuickOpen from './QuickOpen.svelte';
  import SearchPanel from './SearchPanel.svelte';
  import TagList from './TagList.svelte';
  import ViewMenu, { type ViewOption } from './ViewMenu.svelte';
  import Viewer from './Viewer.svelte';
  import Welcome from './Welcome.svelte';

  interface Props {
    platform: Platform;
    /** Reads and writes image files for the image tools; tests pass their own. */
    imageCodec?: ImageCodec;
    /** Opens the tour on a first launch; the browser preview and the tests start without it. */
    firstTour?: boolean;
  }

  let { platform, imageCodec = browserCodec, firstTour = false }: Props = $props();

  // The platform is fixed for the lifetime of the app.
  // svelte-ignore state_referenced_locally
  const workspace = new Workspace(platform);
  // svelte-ignore state_referenced_locally
  const stored = parseSettings(platform.readSetting(SETTINGS_KEY));
  workspace.shows = stored.shows;
  const mac = isMacPlatform(globalThis.navigator?.platform ?? '');
  /** A tooltip with its keyboard shortcut, e.g. "Save (⌘S)". */
  const tip = (text: string, shortcut: string) => `${text} (${shortcutLabel(shortcut, mac)})`;

  i18n.language = stored.language ?? detectLanguage(globalThis.navigator?.languages ?? []);
  /** Only a language the user chose is stored; otherwise the system decides. */
  let chosenLanguage = $state(stored.language);

  let mode = $state(stored.mode);
  /** Whether the tour was shown; it opens by itself once. */
  let toured = $state(stored.toured);
  // svelte-ignore state_referenced_locally
  let tour = $state(firstTour && !stored.toured);
  function closeTour() {
    tour = false;
    toured = true;
  }
  let sidebar = $state(stored.sidebar);
  let sidebarWidth = $state(stored.sidebarWidth);
  /** Where a drag of the sidebar's edge began. */
  let resizing: { x: number; width: number } | null = null;
  const towardsEnd = () => (textDirection(i18n.language) === 'rtl' ? -1 : 1);
  function startResize(event: PointerEvent) {
    event.preventDefault();
    (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
    resizing = { x: event.clientX, width: sidebarWidth };
  }
  function resize(event: PointerEvent) {
    if (!resizing) return;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const moved = ((event.clientX - resizing.x) * towardsEnd()) / (rem * uiScale);
    sidebarWidth = clampSidebar(resizing.width + moved);
  }
  function resizeByKey(event: KeyboardEvent) {
    const steps: Record<string, number> = { ArrowRight: towardsEnd(), ArrowLeft: -towardsEnd() };
    if (!(event.key in steps)) return;
    event.preventDefault();
    sidebarWidth = clampSidebar(sidebarWidth + steps[event.key]);
  }
  let recentFolders = $state(stored.recentFolders);
  let recentFiles = $state(stored.recentFiles);
  let positions = $state(stored.positions);
  let workspaceFiles = $state(stored.workspaceFiles);
  let visits = $state(stored.visits);
  let transitions = $state(stored.transitions);
  let view = $state({
    autoSave: stored.autoSave,
    focus: stored.focusMode,
    typewriter: stored.typewriter,
    spellcheck: stored.spellcheck
  });
  let filter = $state('');
  /** The size of the interface around the document. */
  let uiScale = $state(stored.uiScale);
  /** The scale each document was last read at. */
  let zooms = $state(stored.zooms);
  /** The scale of a document that has no file yet. */
  let unsavedZoom = $state(1);
  const zoom = $derived(
    workspace.doc?.path == null ? unsavedZoom : (zooms[workspace.doc.path] ?? 1)
  );

  function setZoom(value: number) {
    const path = workspace.doc?.path;
    if (path == null) unsavedZoom = value;
    else zooms = rememberZoom(zooms, path, value);
  }

  /** The document that had no file the last time this looked. */
  let unsavedId: number | null = null;

  $effect(() => {
    // A new document starts at the actual size; once it is saved, its scale goes with the file.
    const id = workspace.doc?.id ?? null;
    const path = workspace.doc?.path ?? null;
    untrack(() => {
      if (id !== null && id === unsavedId && path !== null) {
        zooms = rememberZoom(zooms, path, unsavedZoom);
      }
      if (id !== unsavedId || path !== null) unsavedZoom = 1;
      unsavedId = path === null ? id : null;
    });
  });
  let namingWorkspace = $state(false);
  /** The file or folder being named: a new one in `folder`, or `entry` getting another name. */
  let naming = $state<
    { kind: 'newFile' | 'newFolder'; folder: string } | { kind: 'rename'; entry: FileEntry } | null
  >(null);
  /** The file or folder a new place is being chosen for. */
  let moving = $state<FileEntry | null>(null);
  let cloudFolders = $state<CloudFolder[]>([]);

  type SidebarTab = 'files' | 'outline' | 'search' | 'notes' | 'assistant';
  const TABS: {
    id: SidebarTab;
    icon: IconName;
    label:
      | 'sidebar.tabFiles'
      | 'sidebar.tabOutline'
      | 'sidebar.tabSearch'
      | 'sidebar.tabNotes'
      | 'sidebar.tabAssistant';
    shortcut?: string;
  }[] = [
    { id: 'files', icon: 'files', label: 'sidebar.tabFiles' },
    { id: 'outline', icon: 'outline', label: 'sidebar.tabOutline' },
    { id: 'search', icon: 'search', label: 'sidebar.tabSearch', shortcut: 'Mod+Shift+F' },
    { id: 'notes', icon: 'note', label: 'sidebar.tabNotes', shortcut: 'Mod+Shift+N' },
    { id: 'assistant', icon: 'assistant', label: 'sidebar.tabAssistant' }
  ];
  let tab = $state<SidebarTab>('files');
  let searchFocus = $state(0);
  let quickOpen = $state(false);

  let editor = $state<Editor>();
  let cursor = $state(0);
  /** Settings are not written back until the last session has been restored. */
  let restored = $state(false);

  // svelte-ignore state_referenced_locally
  const catalog = new WorkspaceCatalog(platform);
  /** The tag the file list is narrowed to. */
  let tagFilter = $state<string | null>(null);
  const tags = $derived(tagCounts(catalog.docs));
  /** Tags belong to documents, so they narrow the list only while it shows documents. */
  const browsing = $derived(workspace.shows !== 'documents');
  const shownTree = $derived(browsing ? workspace.listing : workspace.tree);
  const visibleTree = $derived(
    filterTree(
      browsing || tagFilter === null
        ? shownTree
        : keepFiles(shownTree, (path) => hasTag(catalog.docs[path], tagFilter ?? '')),
      filter
    )
  );

  /** The file on show in the viewer, in place of the document; the document stays open behind it. */
  let viewing = $state<string | null>(null);
  const viewingPlace = $derived(
    viewing === null ? null : placeOf(viewable(visibleTree), viewing)
  );

  $effect(() => {
    // Another document, or another folder, takes the place of the file on show.
    void workspace.doc?.id;
    void workspace.root;
    untrack(() => (viewing = null));
  });

  /** Opens what was chosen in the file list: a document to write in, anything else to look at. */
  function openEntry(path: string) {
    if (fileType(path) !== 'markdown') {
      viewing = path;
      return;
    }
    viewing = null;
    void workspace.openFile(path);
  }

  async function revealViewed() {
    if (viewing === null) return;
    try {
      await platform.revealEntry(viewing);
      workspace.dismissError();
    } catch (error) {
      workspace.report(error);
    }
  }
  const stats = $derived(
    workspace.doc ? describeStats(textStats(workspace.doc.text), i18n.language) : ''
  );

  // Parsing the whole document for its headings is only worth it while they are on show.
  const headings = $derived(
    workspace.doc && sidebar && tab === 'outline' ? outline(workspace.doc.text) : []
  );
  const section = $derived(currentHeading(headings, cursor));
  const files = $derived(
    workspace.root === null ? null : flattenTree(workspace.tree, workspace.root)
  );

  const filePaths = $derived(files?.map((file) => file.path) ?? []);

  $effect(() => {
    const paths = filePaths;
    untrack(() => void catalog.sync(paths));
  });

  $effect(() => {
    // What a document says is what was last saved of it.
    const path = workspace.doc?.path;
    const saved = workspace.doc?.savedText;
    untrack(() => {
      const root = workspace.root;
      if (path != null && saved !== undefined && root !== null && isInside(root, path)) {
        catalog.update(path, saved);
      }
    });
  });

  /** The documents that link to the open one; worked out only while they are on show. */
  const linkedFrom = $derived.by(() => {
    const path = workspace.doc?.path;
    if (path == null || files === null || !sidebar || tab !== 'outline') return [];
    const from = new Set(backlinks(catalog.docs, path, filePaths));
    return files.filter((file) => from.has(file.path));
  });

  /** Goes where a link in the text leads: another document, a heading, or the documents of a tag. */
  async function followLink(link: FollowedLink) {
    const doc = workspace.doc;
    if (!doc) return;
    if (link.kind === 'tag') {
      tagFilter = link.target;
      sidebar = true;
      tab = 'files';
      return;
    }
    let path: string | null;
    let heading: string | null;
    if (link.kind === 'wiki') {
      const name = wikiName(link.target);
      heading = wikiHeading(link.target);
      path = name === '' ? doc.path : resolveWiki(name, doc.path, filePaths);
      // A name nothing answers to is a document waiting to be written.
      if (path === null && name !== '') return createLinked(name, doc.path);
    } else {
      const address = link.target.trim().replace(/^<|>$/g, '');
      const hash = address.indexOf('#');
      heading = hash < 0 ? null : address.slice(hash + 1);
      if (hash === 0) path = doc.path;
      else path = doc.path === null ? null : linkedPath(link.target, doc.path);
      if (path !== null && !isMarkdownPath(path)) {
        // A picture or a recording is looked at; anything else is left alone.
        const there = isMediaPath(path) && (await platform.fileExists(path).catch(() => false));
        if (there && workspace.doc === doc) viewing = path;
        return;
      }
    }
    if (path !== doc.path) {
      if (path === null) return;
      await workspace.openFile(path);
      if (workspace.doc?.path !== path) return;
      await tick();
    }
    const found = heading === null ? null : findHeading(outline(workspace.doc?.text ?? ''), heading);
    if (found) editor?.goTo(found.from);
  }

  /** Starts the document a `[[name]]` asks for, beside the one that links to it. */
  async function createLinked(name: string, from: string | null) {
    const folder = from === null ? workspace.root : dirname(from);
    if (folder !== null && isEntryName(name)) await workspace.createFile(folder, name);
  }

  /** The cloud storage folder the open folder is synced through, if any. */
  const rootCloud = $derived(
    workspace.root === null ? null : cloudFolderOf(cloudFolders, workspace.root)
  );

  const resolveImage = (target: string) =>
    imageUrl(target, workspace.doc?.path ?? null, (path) => platform.assetUrl(path));

  onMount(() => {
    void platform.onBeforeClose(() => workspace.confirmDiscard());
    void platform.cloudFolders().then(
      (folders) => (cloudFolders = folders),
      // Without the list the folders can still be opened by hand.
      () => undefined
    );
    void (async () => {
      if (stored.lastFolder !== null) await workspace.restoreFolder(stored.lastFolder);
      if (stored.lastFile !== null) await workspace.restoreFile(stored.lastFile);
      restored = true;
    })();
  });

  $effect(() => {
    void platform.setTitle(workspace.title);
  });

  $effect(() => {
    const root = workspace.root;
    if (root !== null && recentFolders[0] !== root) recentFolders = addRecent(recentFolders, root);
  });

  $effect(() => {
    const settings: Settings = {
      mode,
      sidebar,
      sidebarWidth,
      language: chosenLanguage,
      autoSave: view.autoSave,
      focusMode: view.focus,
      typewriter: view.typewriter,
      spellcheck: view.spellcheck,
      exportNotes,
      assistant: assistantOn,
      shows: workspace.shows,
      toured,
      uiScale,
      zooms,
      lastFolder: workspace.root,
      lastFile: workspace.doc?.path ?? null,
      recentFolders,
      recentFiles,
      positions,
      workspaceFiles,
      visits,
      transitions
    };
    if (restored) platform.writeSetting(SETTINGS_KEY, JSON.stringify(settings));
  });

  $effect(() => {
    document.documentElement.lang = i18n.language;
    document.documentElement.dir = textDirection(i18n.language);
  });

  /** The document that was open before the current one. */
  let previousPath: string | null = stored.lastFile;

  $effect(() => {
    const path = workspace.doc?.path;
    if (!path) return;
    untrack(() => {
      if (recentFiles[0] !== path) recentFiles = addRecent(recentFiles, path, MAX_RECENT_FILES);
      // The file brought back at launch was not chosen again, so it does not count.
      if (restored && path !== previousPath) {
        visits = recordVisit(visits, path, Date.now());
        if (previousPath !== null) transitions = recordTransition(transitions, previousPath, path);
        transitions = pruneTransitions(transitions, visits);
      }
      previousPath = path;
      const root = workspace.root;
      if (root !== null && isInside(root, path) && workspaceFiles[root] !== path) {
        workspaceFiles = { ...workspaceFiles, [root]: path };
      }
    });
  });

  /** Recent documents the user is likely to want next. */
  const suggested = $derived(
    suggest({
      visits,
      transitions,
      after: workspace.doc?.path ?? recentFiles[0] ?? null,
      exclude: workspace.doc?.path ?? null,
      folder: workspace.root,
      now: Date.now()
    })
  );
  /** For the file picker: suggestions first, then the rest by recency. */
  const quickOpenOrder = $derived([
    ...suggested,
    ...recentFiles.filter((path) => !suggested.includes(path))
  ]);

  $effect(() => {
    // A newly loaded document starts at its remembered position.
    void workspace.doc?.id;
    cursor = untrack(() => startPosition());
  });

  /** Where the cursor was the last time the open file was edited. */
  const startPosition = () => positions[workspace.doc?.path ?? ''] ?? 0;

  $effect(() => {
    // Remember the cursor once it has rested for a moment.
    const path = workspace.doc?.path;
    const position = cursor;
    if (!path) return;
    const timer = setTimeout(() => {
      if (positions[path] !== position) positions = rememberPosition(positions, path, position);
    }, 400);
    return () => clearTimeout(timer);
  });

  const AUTO_SAVE_DELAY = 1500;

  $effect(() => {
    const doc = workspace.doc;
    if (!view.autoSave || !doc || doc.path === null || !workspace.dirty) return;
    // Reading the text restarts the countdown on every change.
    void doc.text;
    const timer = setTimeout(() => void workspace.autoSave(), AUTO_SAVE_DELAY);
    return () => clearTimeout(timer);
  });

  function showSearch() {
    sidebar = true;
    tab = 'search';
    searchFocus += 1;
  }

  // svelte-ignore state_referenced_locally
  const notes = new Notes(platform, (error) => workspace.report(error));
  // svelte-ignore state_referenced_locally
  const folderNotes = new FolderNotes(platform);
  /** Whether the Notes tab lists the open document's notes or those of the whole folder. */
  let notesScope = $state<'document' | 'folder'>('document');
  /** The selected text of the open document. */
  let selection = $state({ from: 0, to: 0 });
  let notesFocus = $state(0);
  /** What the notes were last brought in line with. */
  let noted: { id: number | null; path: string | null; saved: string | null } = {
    id: null,
    path: null,
    saved: null
  };

  $effect(() => {
    const doc = workspace.doc;
    const id = doc?.id ?? null;
    const path = doc?.path ?? null;
    const saved = doc?.savedText ?? null;
    untrack(() => {
      if (id !== noted.id) {
        // Another document: its own notes, read from the file beside it.
        selection = { from: 0, to: 0 };
        void notes.open(path, () => workspace.doc?.text ?? '');
      } else if (doc) {
        // The same document under another name takes its notes along; once
        // it is saved, the notes file learns where the comments are now.
        if (path !== null && path !== noted.path) void notes.follow(path, doc.text);
        else if (saved !== noted.saved) void notes.settle(doc.text);
      }
      noted = { id, path, saved };
    });
  });

  const selectedText = $derived(
    workspace.doc ? workspace.doc.text.slice(selection.from, selection.to) : ''
  );
  /** The text the editor marks as commented. */
  const noteRanges = $derived(
    notes.items.flatMap((note) =>
      note.range === null
        ? []
        : [{ id: note.id, ...note.range, ...(note.resolved ? { resolved: true } : {}) }]
    )
  );
  /** How many notes of the document are still to be dealt with. */
  const openNotes = $derived(notes.items.filter((note) => !note.resolved).length);
  /** The notes of the folder, with the open document's as they are now. */
  const allNotes = $derived(
    withOpenNotes(folderNotes.items, workspace.doc?.path ?? null, notes.items)
  );
  const showsFolderNotes = $derived(
    workspace.root !== null && (notesScope === 'folder' || !workspace.doc)
  );

  // The folder's notes are read when their list is on show, and again when its files change.
  $effect(() => {
    const paths = filePaths;
    const wanted = sidebar && tab === 'notes' && showsFolderNotes;
    untrack(() => {
      if (wanted) void folderNotes.load(paths);
    });
  });

  $effect(() => {
    void workspace.root;
    untrack(() => folderNotes.clear());
  });

  /** Opens the document a note of the folder is in, at the text the note is on. */
  async function openNote(path: string, note: Note | null) {
    if (workspace.doc?.path !== path) {
      await workspace.openFile(path);
      await tick();
    }
    const doc = workspace.doc;
    if (doc?.path !== path || note === null) return;
    await notes.ready;
    const live = notes.items.find((item) => item.id === note.id);
    const range = live?.range ?? (note.anchor === null ? null : locate(doc.text, note.anchor));
    if (range === null) return;
    await tick();
    editor?.select(range.from, range.to);
  }
  /** The comment the cursor is in. */
  const activeNote = $derived(
    noteRanges.find((range) => cursor >= range.from && cursor <= range.to)?.id ?? null
  );

  function showNotes() {
    sidebar = true;
    tab = 'notes';
    notesFocus += 1;
  }

  function addNote(text: string) {
    const doc = workspace.doc;
    if (!doc) return;
    notes.add(text, selection.from < selection.to ? { ...selection } : null, doc.text);
  }

  async function removeNote(id: string) {
    const doc = workspace.doc;
    try {
      if (doc && (await platform.confirm(t('notes.confirmDelete')))) notes.remove(id, doc.text);
    } catch (error) {
      workspace.report(error);
    }
  }

  function showNote(note: LiveNote) {
    if (note.range !== null) editor?.select(note.range.from, note.range.to);
  }

  async function openMatch(path: string, match: LineMatch) {
    await workspace.openFile(path);
    const doc = workspace.doc;
    if (doc?.path !== path) return;
    await tick();
    editor?.goTo(positionOf(doc.text, match.line, match.column));
  }

  function openHeading(item: OutlineItem) {
    editor?.goTo(item.from);
  }

  async function addImages(images: File[]): Promise<string[]> {
    const doc = workspace.doc;
    if (!doc) return [];
    try {
      const snippets = await storeImages(doc, images, platform);
      workspace.dismissError();
      return snippets;
    } catch (error) {
      workspace.report(error);
      return [];
    }
  }

  $effect(() => {
    // A new folder starts with the whole tree visible.
    void workspace.root;
    filter = '';
    tagFilter = null;
  });

  // svelte-ignore state_referenced_locally
  const exportContext: ExportContext = { platform, renderDiagram };
  let exporting = $state(false);
  /** Whether exports carry the notes and comments of the document. */
  let exportNotes = $state(stored.exportNotes);

  // svelte-ignore state_referenced_locally
  const assistant = new Assistant(platform);
  /** The user turned the assistant on; until then nothing is looked for or started. */
  let assistantOn = $state(stored.assistant);

  // Claude Code is looked for once the assistant is on and its tab is shown.
  $effect(() => {
    const wanted = assistantOn && sidebar && tab === 'assistant';
    untrack(() => {
      if (wanted && assistant.available === null) void assistant.detect();
    });
  });

  // A conversation is about one folder.
  $effect(() => {
    void workspace.root;
    untrack(() => assistant.reset());
  });

  /**
   * Passes a question to the assistant. What the editor holds is saved first,
   * so that it works on the text the user sees, and kept as a version to go
   * back to; afterwards the folder and the open document are read again.
   */
  async function askAssistant(text: string) {
    const root = workspace.root;
    if (root === null || !assistantOn) return;
    const doc = workspace.doc;
    try {
      if (doc && doc.path !== null) {
        if (isDirty(doc) && !(await workspace.save())) {
          showNotice(t('assistant.saveFirst'));
          return;
        }
        await platform.saveVersion(doc.path, doc.text, true).catch(() => undefined);
      }
      await assistant.send(text, root, workspace.doc?.path ?? null);
      if (workspace.root !== root) return;
      await workspace.refreshTree();
      if ((await workspace.syncWithDisk()) === 'reloaded') showNotice(t('notice.reloaded'));
      catalog.invalidate();
      void catalog.sync(filePaths);
    } catch (error) {
      workspace.report(error);
    }
  }

  /** The notes an export takes along, when that is asked for and there are any. */
  function notesForExport(): ExportNotes | undefined {
    // A note that was dealt with has nothing left to tell the reader.
    const open = notes.items.filter((note) => !note.resolved);
    if (!exportNotes || open.length === 0) return undefined;
    return {
      title: t('sidebar.tabNotes'),
      notes: open.map((note) => ({
        text: note.text,
        quote: note.anchor?.quote ?? null,
        range: note.range,
        created: note.created
      }))
    };
  }
  /** The rendered document, placed in a print-only part of the page. */
  let printHtml = $state('');
  let notice = $state('');
  let noticeTimer: ReturnType<typeof setTimeout> | undefined;

  function showNotice(message: string) {
    notice = message;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => (notice = ''), 4000);
  }

  async function runExport(action: ExportAction) {
    const doc = workspace.doc;
    if (!doc || exporting) return;
    exporting = true;
    const taken = notesForExport();
    try {
      const message = await {
        html: () => exportHtml(doc, exportContext, taken),
        docx: () => exportDocx(doc, exportContext, taken),
        text: () => exportText(doc, exportContext),
        copy: () => copyRichText(doc, exportContext, taken),
        pdf: () =>
          printDocument(
            doc,
            exportContext,
            async (html) => {
              printHtml = html;
              await tick();
            },
            taken
          )
      }[action]();
      workspace.dismissError();
      if (message !== null) showNotice(message);
    } catch (error) {
      workspace.report(error);
    } finally {
      exporting = false;
    }
  }

  /** Picks up changes a sync app made to the open file while the window was away. */
  async function checkDisk() {
    if ((await workspace.syncWithDisk()) === 'reloaded') showNotice(t('notice.reloaded'));
  }

  let comparison = $state<Comparison | null>(null);

  /** Shows what differs between the editor and the saved file, or a file to pick. */
  async function runCompare(source: 'saved' | 'file') {
    const doc = workspace.doc;
    if (!doc) return;
    try {
      // A document that was never saved can only be compared with another file.
      const result = await compare(doc, doc.path === null ? 'file' : source, platform);
      // The document may have been reloaded or replaced while a file was being picked.
      if (workspace.doc?.id !== doc.id) return;
      workspace.dismissError();
      if (result !== null) comparison = result;
    } catch (error) {
      workspace.report(error);
    }
  }

  $effect(() => {
    // The comparison belongs to the document it was made for.
    void workspace.doc?.id;
    comparison = null;
    history = null;
  });

  /** The versions offered in the history dialog: null while it is closed. */
  let history = $state<{ versions: DocVersion[] | null } | null>(null);

  async function showHistory() {
    const doc = workspace.doc;
    if (!doc || doc.path === null) return;
    const opened = (history = { versions: null });
    try {
      const versions = await platform.listVersions(doc.path);
      if (history === opened) history = { versions };
    } catch (error) {
      if (history === opened) history = null;
      workspace.report(error);
    }
  }

  /** Deletes the versions kept of the open document, once the user is sure. */
  async function clearHistory() {
    const doc = workspace.doc;
    if (!doc || doc.path === null) return;
    if (!(await platform.confirm(t('history.clearConfirm', { name: basename(doc.path) })))) return;
    try {
      await platform.clearVersions(doc.path);
      if (workspace.doc?.id === doc.id && history !== null) history = { versions: [] };
    } catch (error) {
      workspace.report(error);
    }
  }

  /** Shows what differs between the editor and an earlier version. */
  async function runVersion(version: DocVersion) {
    const doc = workspace.doc;
    if (!doc) return;
    try {
      const name = formatMoment(version.id, i18n.language);
      const result = await compareVersion(doc, version, name, platform);
      if (workspace.doc?.id !== doc.id) return;
      workspace.dismissError();
      if (result !== null) comparison = result;
    } catch (error) {
      workspace.report(error);
    }
  }

  /** Puts the version being compared in place of the text; saving it is left to the user. */
  async function restoreVersion() {
    const version = comparison;
    if (version === null || version.source !== 'version') return;
    await workspace.replaceText(version.other);
    showNotice(t('history.restored'));
  }

  /** The image open in the image tools, and how to tell the editor the outcome. */
  let editing = $state.raw<{ image: EditableImage; done: (target: string | null) => void } | null>(
    null
  );

  const canEditImage = (target: string) =>
    editablePath(target, workspace.doc?.path ?? null) !== null;

  /** Opens the image tools; resolves to the new Markdown target, or null when nothing changed. */
  async function editImage(target: string): Promise<string | null> {
    const doc = workspace.doc;
    if (!doc || editing) return null;
    try {
      const image = await openImage(doc, target, platform);
      if (workspace.doc?.id !== doc.id || editing) return null;
      workspace.dismissError();
      return await new Promise((done) => (editing = { image, done }));
    } catch (error) {
      workspace.report(error);
      return null;
    }
  }

  function closeImage(target: string | null = null) {
    editing?.done(target);
    editing = null;
  }

  async function saveImage(bytes: Uint8Array, format: ImageFormat) {
    const current = editing;
    if (!current) return;
    try {
      const target = await saveEdited(current.image, bytes, format, platform);
      if (editing === current) closeImage(target);
    } catch (error) {
      workspace.report(error);
      if (editing === current) closeImage();
    }
  }

  $effect(() => {
    // So do the image tools.
    void workspace.doc?.id;
    untrack(() => closeImage());
  });

  function removeWorkspace(folder: string) {
    recentFolders = recentFolders.filter((item) => item !== folder);
    workspaceFiles = Object.fromEntries(
      Object.entries(workspaceFiles).filter(([key]) => key !== folder)
    );
  }

  /** Stops offering a document, without touching the file. */
  function forgetDocument(path: string) {
    recentFiles = recentFiles.filter((item) => item !== path);
    visits = forgetVisit(visits, path);
    transitions = pruneTransitions(transitions, visits);
  }

  /** Forgets which documents were opened, and where the cursor was in them. */
  function clearRecent() {
    const open = workspace.doc?.path;
    recentFiles = open ? [open] : [];
    visits = {};
    transitions = {};
    positions = {};
  }

  /** Switches to a workspace and, unless that would lose changes, to its last document. */
  async function openWorkspace(folder: string) {
    if (!(await workspace.openFolderPath(folder))) {
      removeWorkspace(folder);
      return;
    }
    const last = workspaceFiles[folder];
    const current = workspace.doc?.path ?? null;
    if (!last || workspace.dirty || (current !== null && isInside(folder, current))) return;
    await workspace.restoreFile(last);
  }

  /** Opens a recent document, together with the workspace it belongs to. */
  async function openDocument(path: string) {
    const root = workspace.root;
    if (root === null || !isInside(root, path)) {
      const home = recentFolders
        .filter((folder) => isInside(folder, path))
        .sort((a, b) => b.length - a.length)[0];
      if (home !== undefined) await workspace.restoreFolder(home);
    }
    await workspace.openFile(path);
    if (workspace.doc?.path !== path && workspace.error !== null) {
      // The document is gone: stop offering it.
      forgetDocument(path);
    }
  }

  /** Makes a new folder where the user chooses and starts a document in it. */
  async function createWorkspace(name: string) {
    try {
      const location = await platform.pickFolder();
      if (location === null) return;
      const folder = joinPath(location, name);
      await platform.createFolder(folder);
      if (await workspace.openFolderPath(folder)) await workspace.newFile();
    } catch (error) {
      workspace.report(error);
    }
  }

  /** What the menu of a file or folder in the sidebar was asked to do. */
  async function treeAction(action: TreeAction, entry: FileEntry) {
    if (action === 'rename') naming = { kind: 'rename', entry };
    else if (action === 'move') moving = entry;
    else if (action !== 'trash') naming = { kind: action, folder: entry.path };
    else if (await workspace.trashEntry(entry)) {
      if (viewing !== null && isInside(entry.path, viewing)) viewing = null;
      for (const path of recentFiles.filter((path) => isInside(entry.path, path))) {
        visits = forgetVisit(visits, path);
      }
      recentFiles = recentFiles.filter((path) => !isInside(entry.path, path));
      transitions = pruneTransitions(transitions, visits);
    }
  }

  /** Carries out what the name dialog was opened for. */
  async function applyName(name: string) {
    const task = naming;
    if (task === null) return;
    if (task.kind === 'rename') {
      relocated(task.entry.path, await workspace.renameEntry(task.entry, name));
    } else if (task.kind === 'newFile') await workspace.createFile(task.folder, name);
    else await workspace.createFolder(task.folder, name);
  }

  async function moveEntry(entry: FileEntry, folder: string) {
    relocated(entry.path, await workspace.moveEntry(entry, folder));
  }

  /** What follows a file or folder to its new place, once it is there. */
  function relocated(from: string, to: string | null) {
    if (to === null) return;
    if (viewing !== null) viewing = movedPath(viewing, from, to) ?? viewing;
    // Recent documents are remembered by path, so they follow along.
    recentFiles = [...new Set(recentFiles.map((path) => movedPath(path, from, to) ?? path))];
    if (workspace.relinked > 0) {
      catalog.invalidate();
      void catalog.sync(filePaths);
    }
    if (workspace.relinked > 0) showNotice(t('notice.relinked', { count: workspace.relinked }));
  }

  /** What the name dialog shows for the file or folder being named. */
  const namingDialog = $derived.by(() => {
    if (naming === null) return null;
    const renamed = naming.kind === 'rename' ? naming.entry : null;
    const folder = naming.kind === 'newFolder' || renamed?.kind === 'dir';
    return {
      title: t(`tree.${naming.kind}`),
      label: t(folder ? 'tree.folderName' : 'tree.fileName'),
      value: renamed?.name,
      action: renamed ? t('tree.rename') : undefined
    };
  });

  /** Copies the code of a code block; the button on the block says when it is done. */
  async function copyCode(text: string) {
    try {
      await platform.copyText(text);
      workspace.dismissError();
    } catch (error) {
      workspace.report(error);
      throw error;
    }
  }

  /** Copies the Markdown exactly as written. */
  async function copySource() {
    const doc = workspace.doc;
    if (!doc) return;
    try {
      await platform.copyText(doc.text);
      workspace.dismissError();
      showNotice(t('menu.copiedSource'));
    } catch (error) {
      workspace.report(error);
    }
  }

  const toggleCompare = () => (comparison ? (comparison = null) : runCompare('saved'));
  const MENU_RECENT = 5;

  const menu: MenuSection[] = $derived.by(() => {
    const key = (keys: string) => ({ keys, shortcut: shortcutLabel(keys, mac) });
    const none = !workspace.doc;
    return [
      {
        id: 'file',
        items: [
          { id: 'new', label: t('toolbar.newTip'), ...key('Mod+N'), run: () => workspace.newFile() },
          { id: 'open-file', label: t('welcome.openFile'), ...key('Mod+O'), run: () => workspace.openFile() },
          { id: 'open-folder', label: t('welcome.openFolder'), ...key('Mod+Shift+O'), run: () => workspace.openFolder() },
          { id: 'new-workspace', label: t('welcome.newWorkspace'), run: () => (namingWorkspace = true) },
          { id: 'home', label: t('toolbar.home'), disabled: none, run: () => workspace.closeFile() }
        ]
      },
      {
        id: 'recent',
        title: t('welcome.recentFiles'),
        items: quickOpenOrder
          .filter((path) => path !== workspace.doc?.path)
          .slice(0, MENU_RECENT)
          .map((path) => ({
            id: `recent:${path}`,
            label: basename(path),
            hint: dirname(path),
            run: () => openDocument(path)
          }))
      },
      {
        id: 'forget',
        items:
          recentFiles.some((path) => path !== workspace.doc?.path) || Object.keys(visits).length > 0
            ? [{ id: 'clear-recent', label: t('welcome.clearRecent'), run: clearRecent }]
            : []
      },
      {
        id: 'save',
        items: [
          { id: 'save', label: t('toolbar.save'), ...key('Mod+S'), disabled: none, run: () => workspace.save() },
          { id: 'save-as', label: t('menu.saveAs'), ...key('Mod+Shift+S'), disabled: none, run: () => workspace.saveAs() },
          { id: 'history', label: t('history.menu'), disabled: !workspace.doc?.path, run: showHistory }
        ]
      },
      {
        id: 'copy',
        items: [
          { id: 'copy-source', label: t('menu.copySource'), disabled: none, run: copySource },
          { id: 'copy-visual', label: t('export.copy'), disabled: none, run: () => runExport('copy') }
        ]
      },
      {
        id: 'view',
        items: [
          { id: 'zoom-in', label: t('zoom.in'), ...key('Mod+Plus'), disabled: none, run: () => setZoom(zoomIn(zoom)) },
          { id: 'zoom-out', label: t('zoom.out'), ...key('Mod+-'), disabled: none, run: () => setZoom(zoomOut(zoom)) },
          { id: 'zoom-reset', label: t('zoom.reset'), ...key('Mod+0'), disabled: none || zoom === 1, run: () => setZoom(1) },
          { id: 'compare', label: t('compare.button'), ...key('Mod+D'), disabled: none, run: toggleCompare },
          { id: 'sidebar', label: t('toolbar.toggleSidebar'), ...key('Mod+\\'), run: () => (sidebar = !sidebar) }
        ]
      },
      { id: 'help', items: [{ id: 'tour', label: t('tour.menu'), run: () => (tour = true) }] }
    ];
  });

  /**
   * Links in rendered Markdown must not take the window away from the app:
   * following one would replace the editor, and any unsaved text with it.
   */
  function keepPage(event: MouseEvent) {
    if (event.target instanceof Element && event.target.closest('a[href]')) event.preventDefault();
  }

  /** When a shortcut last ran from the keyboard; the menu bar may report the same press. */
  let lastShortcut = -Infinity;

  function pickFromMenuBar(id: string) {
    const item = findMenuItem(menu, id);
    if (item && runsFromMenuBar(item, performance.now(), lastShortcut)) void item.run();
  }

  let shownMenus = '';

  $effect(() => {
    const menus = nativeMenus(menu, {
      file: t('menu.file'),
      edit: t('menu.edit'),
      view: t('menu.view'),
      help: t('menu.help')
    });
    const shape = JSON.stringify(menus);
    if (shape === shownMenus) return;
    shownMenus = shape;
    void platform.setMenu(menus, pickFromMenuBar);
  });

  function onkeydown(event: KeyboardEvent) {
    if (!hasModifier(event, mac)) return;
    const name = event.key.toLowerCase();
    const shortcut = event.shiftKey ? `shift+${name}` : name;
    const actions: Record<string, () => unknown> = {
      s: () => workspace.save(),
      'shift+s': () => workspace.saveAs(),
      o: () => workspace.openFile(),
      'shift+o': () => workspace.openFolder(),
      n: () => workspace.newFile(),
      e: () => (mode = mode === 'live' ? 'source' : 'live'),
      p: () => (quickOpen = !quickOpen),
      d: toggleCompare,
      '=': () => setZoom(zoomIn(zoom)),
      '+': () => setZoom(zoomIn(zoom)),
      'shift+=': () => setZoom(zoomIn(zoom)),
      'shift++': () => setZoom(zoomIn(zoom)),
      '-': () => setZoom(zoomOut(zoom)),
      '0': () => setZoom(1),
      'shift+f': showSearch,
      'shift+n': showNotes,
      '\\': () => (sidebar = !sidebar)
    };
    const action = actions[shortcut];
    if (!action) return;
    event.preventDefault();
    lastShortcut = performance.now();
    // A held key acts once, except for zooming.
    if (event.repeat && !['=', '+', 'shift+=', 'shift++', '-'].includes(shortcut)) return;
    void action();
  }
</script>

<svelte:window {onkeydown} onfocus={checkDisk} onclickcapture={keepPage} />

<div class="app" class:no-sidebar={!sidebar} style:--zoom={uiScale} data-scale={uiScale}>
  <header class="bar">
    <div class="group">
      <AppMenu sections={menu} />
      <button
        type="button"
        class="icon"
        aria-label={t('toolbar.toggleSidebar')}
        aria-pressed={sidebar}
        title={tip(t('toolbar.toggleSidebar'), 'Mod+\\')}
        onclick={() => (sidebar = !sidebar)}
      >
        <Icon name="sidebar" />
      </button>
      <button
        type="button"
        class="icon"
        aria-label={t('toolbar.home')}
        title={t('toolbar.home')}
        disabled={!workspace.doc}
        onclick={() => workspace.closeFile()}
      >
        <Icon name="home" />
      </button>
      <span class="divider"></span>
      <button
        type="button"
        class="icon"
        aria-label={t('toolbar.new')}
        title={tip(t('toolbar.newTip'), 'Mod+N')}
        onclick={() => workspace.newFile()}
      >
        <Icon name="plus" />
      </button>
      <button
        type="button"
        class="icon"
        aria-label={t('toolbar.openFile')}
        title={tip(t('toolbar.openFileTip'), 'Mod+O')}
        onclick={() => workspace.openFile()}
      >
        <Icon name="file" />
      </button>
      <button
        type="button"
        class="icon"
        aria-label={t('toolbar.openFolder')}
        title={tip(t('toolbar.openFolderTip'), 'Mod+Shift+O')}
        onclick={() => workspace.openFolder()}
      >
        <Icon name="folder" />
      </button>
    </div>

    <div class="title" data-testid="doc-name">
      {#if workspace.doc}
        <span class="name" title={workspace.doc.path ?? t('title.notSaved')}>{docName(workspace.doc)}</span>
        {#if workspace.dirty}<span class="dirty" title={t('status.unsaved')}>●</span>{/if}
      {/if}
    </div>

    <div class="group end">
      <div class="segmented" role="group" aria-label={t('mode.label')}>
        <button
          type="button"
          aria-pressed={mode === 'live'}
          title={tip(t('mode.previewTip'), 'Mod+E')}
          onclick={() => (mode = 'live')}
        >
          {t('mode.preview')}
        </button>
        <button
          type="button"
          aria-pressed={mode === 'source'}
          title={tip(t('mode.sourceTip'), 'Mod+E')}
          onclick={() => (mode = 'source')}
        >
          {t('mode.source')}
        </button>
      </div>
      <button
        type="button"
        class="icon"
        aria-label={t('compare.button')}
        aria-pressed={comparison !== null}
        disabled={!workspace.doc}
        title={tip(t('compare.button'), 'Mod+D')}
        onclick={toggleCompare}
      >
        <Icon name="compare" />
      </button>
      <ViewMenu values={view} ontoggle={(option: ViewOption) => (view[option] = !view[option])}
        scale={uiScale}
        onscale={(value) => (uiScale = value)}
      />
      <ExportMenu
        disabled={!workspace.doc}
        busy={exporting}
        onexport={runExport}
        notes={openNotes}
        includeNotes={exportNotes}
        onincludenotes={(include) => (exportNotes = include)}
      />
      <button
        type="button"
        class="save"
        class:primary={workspace.dirty}
        disabled={!workspace.doc}
        title={tip(t('toolbar.save'), 'Mod+S')}
        onclick={() => workspace.save()}
      >
        {t('toolbar.save')}
      </button>
    </div>
  </header>

  {#if workspace.error}
    <div class="error" role="alert">
      <span>{workspace.error}</span>
      <button type="button" aria-label={t('error.dismiss')} onclick={() => workspace.dismissError()}>
        <Icon name="close" size={14} />
      </button>
    </div>
  {/if}

  <div class="body" style:--sidebar-width="{sidebarWidth}rem">
    {#if sidebar}
      <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
      <div
        class="resizer"
        role="separator"
        aria-orientation="vertical"
        aria-label={t('sidebar.resize')}
        aria-valuenow={sidebarWidth}
        aria-valuemin={MIN_SIDEBAR_WIDTH}
        aria-valuemax={MAX_SIDEBAR_WIDTH}
        tabindex="0"
        onpointerdown={startResize}
        onpointermove={resize}
        onpointerup={() => (resizing = null)}
        onpointercancel={() => (resizing = null)}
        ondblclick={() => (sidebarWidth = SIDEBAR_WIDTH)}
        onkeydown={resizeByKey}
      ></div>
      <nav class="sidebar" aria-label={t('sidebar.label')}>
        <div class="tabs" role="tablist">
          {#each TABS as item (item.id)}
            <button
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              aria-label={t(item.label)}
              title={item.shortcut ? tip(t(item.label), item.shortcut) : t(item.label)}
              onclick={() => (item.id === 'search' ? showSearch() : (tab = item.id))}
            >
              <Icon name={item.icon} size={16} />
              {#if item.id === 'notes' && openNotes > 0}
                <span class="count" data-testid="notes-count">{openNotes}</span>
              {/if}
            </button>
          {/each}
        </div>

        <div class="panel" role="tabpanel">
          {#if tab === 'outline'}
            {#if !workspace.doc}
              <p class="hint">{t('outline.noDocument')}</p>
            {:else}
              {#if headings.length === 0}
                <p class="hint">{t('outline.empty')}</p>
              {:else}
                <OutlinePanel items={headings} current={section} onselect={openHeading} />
              {/if}
              {#if workspace.doc.path !== null && files !== null}
                <BacklinkList items={linkedFrom} onopen={(path) => workspace.openFile(path)} />
              {/if}
            {/if}
          {:else if tab === 'notes'}
            {#if workspace.root !== null && workspace.doc}
              <div class="scope" role="group" aria-label={t('notes.scope')}>
                <button
                  type="button"
                  aria-pressed={notesScope === 'document'}
                  onclick={() => (notesScope = 'document')}
                >
                  {t('notes.scopeDocument')}
                </button>
                <button
                  type="button"
                  aria-pressed={notesScope === 'folder'}
                  onclick={() => (notesScope = 'folder')}
                >
                  {t('notes.scopeFolder')}
                </button>
              </div>
            {/if}
            {#if showsFolderNotes}
              <AllNotes
                items={allNotes}
                loading={folderNotes.loading}
                root={workspace.root}
                onopen={openNote}
              />
            {:else if !workspace.doc}
              <p class="hint">{t('notes.noDocument')}</p>
            {:else}
              <NotesPanel
                notes={notes.items}
                selected={selectedText}
                active={activeNote}
                file={notes.path === null ? null : basename(notes.path)}
                problem={notes.problem !== null}
                focusRequest={notesFocus}
                onadd={addNote}
                onedit={(id, text) => notes.edit(id, text, workspace.doc?.text ?? '')}
                onremove={removeNote}
                onresolve={(id, resolved) => notes.resolve(id, resolved, workspace.doc?.text ?? '')}
                onshow={showNote}
              />
            {/if}
          {:else if tab === 'assistant'}
            <AssistantPanel
              enabled={assistantOn}
              available={assistant.available}
              folder={workspace.root !== null}
              program={assistant.program}
              where={workspace.root === null ? null : basename(workspace.root)}
              messages={assistant.messages}
              busy={assistant.busy}
              onenable={(enabled) => {
                assistantOn = enabled;
                if (!enabled) assistant.reset();
              }}
              onsend={askAssistant}
              onstop={() => assistant.stop()}
              onreset={() => assistant.reset()}
            />
          {:else if tab === 'search'}
            {#if workspace.root === null}
              <p class="hint">{t('search.noFolder')}</p>
            {:else}
              {#key workspace.root}
                <SearchPanel
                  focusRequest={searchFocus}
                  onsearch={(query) => platform.searchFolder(workspace.root ?? '', query)}
                  onopen={openMatch}
                />
              {/key}
            {/if}
          {:else if workspace.root === null}
            <p class="hint">{t('sidebar.empty')}</p>
          {:else}
            <div class="root">
            <h2 title={workspace.root}>
              {#if rootCloud}
                <span class="cloud" title={cloudName(rootCloud.provider)} data-testid="root-cloud">
                  <Icon name="cloud" size={14} />
                </span>
              {/if}
              {basename(workspace.root)}
            </h2>
            {#each ['newFile', 'newFolder'] as const as kind (kind)}
              <button
                type="button"
                class="root-action"
                aria-label={t(`tree.${kind}`)}
                title={t(`tree.${kind}`)}
                onclick={() => (naming = { kind, folder: workspace.root ?? '' })}
              >
                <Icon name={kind} size={15} />
              </button>
            {/each}
            {#if recentFolders.length > 1}
              <select
                class="switcher"
                aria-label={t('welcome.workspaces')}
                title={t('welcome.workspaces')}
                value={workspace.root}
                onchange={(event) => openWorkspace(event.currentTarget.value)}
              >
                {#each recentFolders as folder (folder)}
                  <option value={folder}>{basename(folder)}</option>
                {/each}
              </select>
            {/if}
            </div>
            <div class="shows" role="group" aria-label={t('browse.label')}>
              {#each SHOWS as shows (shows)}
                <button
                  type="button"
                  aria-pressed={workspace.shows === shows}
                  title={t(`browse.${shows}`)}
                  onclick={() => workspace.setShows(shows)}
                >
                  {t(`browse.${shows}`)}
                </button>
              {/each}
            </div>
            {#if shownTree.length === 0}
              <p class="hint">
                {t(
                  workspace.shows === 'documents'
                    ? 'sidebar.noFiles'
                    : workspace.shows === 'media'
                      ? 'sidebar.noMedia'
                      : 'sidebar.noAnyFiles'
                )}
              </p>
            {:else}
              <label class="filter">
                <Icon name="search" size={14} />
                <input
                  type="search"
                  placeholder={t('sidebar.filter')}
                  aria-label={t('sidebar.filter')}
                  bind:value={filter}
                />
              </label>
              {#if tags.length > 0 && !browsing}
                <TagList {tags} active={tagFilter} onselect={(tag) => (tagFilter = tag)} />
              {/if}
              {#if visibleTree.length === 0}
                <p class="hint">
                  {t('sidebar.noMatch', {
                    query: [tagFilter === null || browsing ? '' : `#${tagFilter}`, filter.trim()]
                      .join(' ')
                      .trim()
                  })}
                </p>
              {:else}
                <FileTree
                  entries={visibleTree}
                  activePath={viewing ?? workspace.doc?.path ?? null}
                  onopen={openEntry}
                  onaction={treeAction}
                  root={workspace.root}
                  onmove={moveEntry}
                />
              {/if}
            {/if}
          {/if}
        </div>
      </nav>
    {/if}

    <main>
      {#if viewing !== null}
        <Viewer
          path={viewing}
          url={platform.assetUrl(viewing)}
          place={viewingPlace}
          readText={(path) => platform.readTextFile(path)}
          onopen={(path) => (viewing = path)}
          onreveal={revealViewed}
          onclose={() => (viewing = null)}
        />
      {/if}
      {#if workspace.doc}
        <div class="document" hidden={viewing !== null} style:--zoom={zoom} data-zoom={zoom}>
        <Editor
          bind:this={editor}
          docId={workspace.doc.id}
          text={workspace.doc.text}
          {mode}
          cursor={startPosition()}
          focusMode={view.focus}
          typewriter={view.typewriter}
          spellcheck={view.spellcheck}
          {resolveImage}
          onchange={(text) => workspace.setText(text)}
          oncursor={(position) => (cursor = position)}
          onimages={addImages}
          {canEditImage}
          onimageedit={editImage}
          oncopycode={copyCode}
          notes={noteRanges}
          onnotes={(ranges) => notes.move(ranges)}
          onselection={(from, to) => (selection = { from, to })}
          files={files ?? []}
          tags={tags.map((item) => item.tag)}
          onlink={followLink}
        />
        {#if comparison}
          <DiffView
            otherName={comparison.name}
            other={comparison.other}
            current={comparison.current}
            render={(markdown) => renderFragment(markdown, workspace.doc!, exportContext)}
            onpickfile={() => runCompare('file')}
            onrestore={comparison.source === 'version' ? restoreVersion : undefined}
            onclose={() => (comparison = null)}
          />
        {/if}
        </div>
      {:else if viewing === null}
        <Welcome
          {mac}
          {suggested}
          {recentFiles}
          workspaces={recentFolders}
          {cloudFolders}
          onnew={() => workspace.newFile()}
          onopenfile={() => workspace.openFile()}
          onopenfolder={() => workspace.openFolder()}
          ondocument={openDocument}
          onworkspace={openWorkspace}
          onremoveworkspace={removeWorkspace}
          onforget={forgetDocument}
          onclearrecent={clearRecent}
          oncreateworkspace={createWorkspace}
        />
      {/if}
    </main>
  </div>

  <footer class="status">
    {#if workspace.doc}
      <span class="state" class:unsaved={workspace.dirty} data-testid="doc-state">
        {workspace.dirty ? t('status.unsaved') : t('status.saved')}
      </span>
      {#if workspace.conflict}
        <span class="conflict" data-testid="doc-conflict">{t('status.conflict')}</span>
      {/if}
      <span data-testid="doc-stats">{stats}</span>
      {#if !workspace.doc.lossless}
        <span title={t('status.mixedTip')}>{t('status.mixed')}</span>
      {/if}
      <span class="spacer"></span>
      {#if notice}<span class="notice" role="status">{notice}</span>{/if}
      <span data-testid="doc-format">{describeFormat(workspace.doc.format)}</span>
    {:else if workspace.root !== null}
      <span>{tCount('status.files', countFiles(workspace.tree))}</span>
      <span class="spacer"></span>
    {:else}
      <span>{t('status.noDocument')}</span>
      <span class="spacer"></span>
    {/if}
    {#if workspace.doc}
    <select
      class="language"
      data-testid="zoom"
      aria-label={t('zoom.label')}
      title={t('zoom.label')}
      value={zoom}
      onchange={(event) => setZoom(Number(event.currentTarget.value))}
    >
      {#each zoomChoices(zoom) as level (level)}
        <option value={level}>{formatZoom(level, i18n.language)}</option>
      {/each}
    </select>
    {/if}
    <select
      class="language"
      data-testid="language"
      aria-label={t('language.label')}
      title={t('language.label')}
      bind:value={i18n.language}
      onchange={() => (chosenLanguage = i18n.language)}
    >
      {#each LANGUAGES as language (language.code)}
        <option value={language.code}>{language.name}</option>
      {/each}
    </select>
  </footer>
</div>

{#if namingWorkspace}
  <NameDialog
    title={t('welcome.newWorkspace').replace('…', '')}
    label={t('workspace.name')}
    isValid={isFolderName}
    onsubmit={createWorkspace}
    onclose={() => (namingWorkspace = false)}
  />
{/if}

{#if namingDialog}
  <NameDialog
    title={namingDialog.title}
    label={namingDialog.label}
    value={namingDialog.value}
    action={namingDialog.action}
    isValid={isEntryName}
    onsubmit={applyName}
    onclose={() => (naming = null)}
  />
{/if}

{#if moving && workspace.root !== null}
  {@const entry = moving}
  <PickDialog
    title={t('tree.actions', { name: entry.name })}
    label={t('tree.moveTo')}
    options={moveTargets(workspace.tree, workspace.root, entry).map((folder) => ({
      value: folder.path,
      label: folder.label === '' ? basename(folder.path) : folder.label
    }))}
    action={t('tree.moveAction')}
    onsubmit={(folder) => moveEntry(entry, folder)}
    onclose={() => (moving = null)}
  />
{/if}

{#if history}
  <HistoryDialog
    versions={history.versions}
    onpick={runVersion}
    onclear={clearHistory}
    onclose={() => (history = null)} />
{/if}

{#if editing}
  <ImageDialog image={editing.image} codec={imageCodec} onsave={saveImage} onclose={() => closeImage()} />
{/if}

<Tooltips />

{#if tour}
  <TourDialog {mac} onclose={closeTour} />
{/if}

{#if quickOpen}
  <QuickOpen
    {files}
    recent={quickOpenOrder}
    onopen={(path) => workspace.openFile(path)}
    onclose={() => (quickOpen = false)}
  />
{/if}

<!-- Hidden on screen; the print stylesheet shows this instead of the app. -->
<div id="print-root" class="senkron-doc">
  {#if printHtml}
    <!-- eslint-disable-next-line svelte/no-at-html-tags -- produced by our renderer, which drops raw HTML -->
    {@html `<style>${DOCUMENT_CSS}</style>${printHtml}`}
  {/if}
</div>

<style>
  .app {
    display: grid;
    grid-template-rows: auto auto 1fr auto;
    /* Scaling the whole interface: its box shrinks by as much as its content grows. */
    zoom: var(--zoom, 1);
    width: calc(100vw / var(--zoom, 1));
    height: calc(100vh / var(--zoom, 1));
    background: var(--surface);
    color: var(--text);
    font-size: 0.9rem;
  }

  /* Top bar */
  .bar {
    grid-row: 1;
    display: grid;
    /* The sides keep their size; the name between them gives way first. */
    grid-template-columns: minmax(max-content, 1fr) minmax(0, auto) minmax(max-content, 1fr);
    align-items: center;
    gap: 0.75rem;
    padding: 0.5rem 0.75rem;
    border-bottom: 1px solid var(--border);
    background: var(--chrome);
  }
  /* A narrow window: the controls close up so that all of them stay in reach. */
  @media (max-width: 800px) {
    .bar {
      gap: 0.25rem;
      padding-inline: 0.5rem;
    }
    .bar .group.end {
      gap: 0.25rem;
    }
    .bar .divider {
      margin: 0 0.125rem;
    }
    .bar .segmented button {
      padding-inline: 0.5rem;
    }
    .bar .save {
      padding-inline: 0.5rem;
    }
  }
  .group {
    display: flex;
    align-items: center;
    gap: 0.125rem;
  }
  .group.end {
    justify-content: flex-end;
    gap: 0.5rem;
  }
  .divider {
    width: 1px;
    height: 1.1rem;
    margin: 0 0.25rem;
    background: var(--border-strong);
  }
  button {
    font: inherit;
    color: inherit;
    cursor: pointer;
  }
  button:focus-visible,
  input:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 1px;
  }
  .icon {
    display: grid;
    place-items: center;
    width: 2rem;
    height: 2rem;
    border: 0;
    border-radius: 6px;
    background: none;
    color: var(--text-muted);
  }
  .icon:hover {
    background: var(--hover);
    color: var(--text);
  }
  .icon[aria-pressed='true'] {
    color: var(--text);
  }
  .title {
    display: flex;
    align-items: baseline;
    gap: 0.5rem;
    min-width: 0;
    font-weight: 600;
    color: var(--text-strong);
  }
  .title .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .dirty {
    color: var(--accent);
    font-size: 0.7em;
  }
  .segmented {
    display: flex;
    padding: 2px;
    border-radius: 7px;
    background: var(--hover);
  }
  .segmented button {
    min-height: 1.75rem;
    padding: 0.25rem 0.75rem;
    border: 0;
    border-radius: 5px;
    background: none;
    color: var(--text-muted);
  }
  .segmented button[aria-pressed='true'] {
    background: var(--surface);
    color: var(--text-strong);
    box-shadow: 0 0 0 1px var(--border), 0 1px 2px rgb(0 0 0 / 8%);
  }
  .save {
    padding: 0.25rem 1rem;
    border: 1px solid var(--border-strong);
    border-radius: 6px;
    background: var(--surface);
  }
  .save:hover:not(:disabled) {
    background: var(--hover);
  }
  .save.primary {
    border-color: var(--accent);
    background: var(--accent);
    color: var(--on-accent);
  }
  .save.primary:hover:not(:disabled) {
    background: var(--accent);
    filter: brightness(1.08);
  }
  .save:disabled {
    opacity: 0.45;
    cursor: default;
  }

  .error {
    grid-row: 2;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 1rem;
    padding: 0.5rem 1rem;
    background: var(--danger-bg);
    color: var(--danger);
  }
  .error button {
    display: grid;
    place-items: center;
    padding: 0.25rem;
    border: 0;
    border-radius: 4px;
    background: none;
  }

  /* Sidebar and editor */
  .body {
    grid-row: 3;
    display: grid;
    /* However wide the sidebar was dragged, the document keeps room to be read. */
    --sidebar-shown: min(var(--sidebar-width, 15rem), max(12rem, 100% - 22rem));
    grid-template-columns: var(--sidebar-shown) minmax(0, 1fr);
    position: relative;
    min-height: 0;
  }
  .resizer {
    position: absolute;
    inset-block: 0;
    inset-inline-start: calc(var(--sidebar-shown) - 3px);
    z-index: 5;
    width: 7px;
    cursor: col-resize;
    touch-action: none;
  }
  .resizer:hover,
  .resizer:active,
  .resizer:focus-visible {
    background: color-mix(in srgb, var(--accent) 45%, transparent);
    outline: none;
  }
  .no-sidebar .body {
    grid-template-columns: 1fr;
  }
  .scope {
    display: flex;
    gap: 0.125rem;
    margin: 0 0.25rem 0.5rem;
    padding: 2px;
    border-radius: 7px;
    background: var(--hover);
  }
  .scope button {
    flex: 1;
    padding: 0.25rem 0.5rem;
    border: 0;
    border-radius: 5px;
    background: none;
    color: var(--text-muted);
    font: inherit;
    font-size: 0.9em;
    cursor: pointer;
  }
  .scope button[aria-pressed='true'] {
    background: var(--surface);
    color: var(--text-strong);
    box-shadow: 0 0 0 1px var(--border);
  }
  .tabs {
    display: flex;
    gap: 0.125rem;
    margin: 0 0.25rem 0.5rem;
    padding: 2px;
    border-radius: 7px;
    background: var(--hover);
  }
  .tabs button {
    flex: 1;
    display: grid;
    place-items: center;
    padding: 0.25rem;
    border: 0;
    border-radius: 5px;
    background: none;
    color: var(--text-muted);
  }
  .tabs button:has(.count) {
    grid-auto-flow: column;
    justify-content: center;
    gap: 0.25rem;
  }
  .tabs .count {
    font-size: 0.75em;
    font-variant-numeric: tabular-nums;
  }
  .tabs button[aria-selected='true'] {
    background: var(--surface);
    color: var(--text-strong);
    box-shadow: 0 0 0 1px var(--border);
  }
  .sidebar {
    overflow: auto;
    padding: 0.5rem 0.5rem;
    border-inline-end: 1px solid var(--border);
    background: var(--chrome);
  }
  .sidebar h2 {
    margin: 0.25rem 0.5rem 0.5rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 0.75rem;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--text-muted);
  }
  .filter {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin: 0 0.25rem 0.5rem;
    padding: 0 0.5rem;
    border: 1px solid var(--border);
    border-radius: 6px;
    background: var(--surface);
    color: var(--text-muted);
  }
  .filter:focus-within {
    border-color: var(--accent);
  }
  .filter input {
    flex: 1;
    min-width: 0;
    padding: 0.25rem 0;
    border: 0;
    outline: 0;
    background: none;
    color: var(--text);
    font: inherit;
  }
  .hint {
    margin: 0.5rem;
    color: var(--text-muted);
  }
  /* The document has its own scale, on top of the interface's. */
  .document {
    position: relative;
    zoom: var(--zoom, 1);
    /* Percentages are not scaled by zoom, so the box keeps filling its area. */
    width: 100%;
    height: 100%;
  }
  /* The document waits behind the viewer, with its place and its history kept. */
  .document[hidden] {
    display: none;
  }
  /* What the file list shows: one of three, side by side. */
  .shows {
    display: flex;
    margin: 0 0.25rem 0.5rem;
    padding: 2px;
    border-radius: 6px;
    background: var(--hover);
  }
  .shows button {
    flex: 1 1 0;
    min-width: 0;
    padding: 0.25rem;
    border: 0;
    border-radius: 4px;
    background: none;
    color: var(--text-muted);
    font: inherit;
    font-size: 0.78rem;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    cursor: pointer;
  }
  .shows button:hover {
    color: var(--text);
  }
  .shows button[aria-pressed='true'] {
    background: var(--surface);
    color: var(--text-strong);
    box-shadow: 0 0 0 1px var(--border);
  }
  .shows button:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: -2px;
  }
  main {
    position: relative;
    min-width: 0;
    min-height: 0;
  }

  /* Status bar */
  .status {
    grid-row: 4;
    display: flex;
    align-items: center;
    gap: 1rem;
    min-height: 1.75rem;
    padding: 0 1rem;
    border-top: 1px solid var(--border);
    background: var(--chrome);
    color: var(--text-muted);
    font-size: 0.78rem;
    font-variant-numeric: tabular-nums;
  }
  .root {
    display: flex;
    align-items: center;
  }
  .root h2 {
    flex: 1;
    min-width: 0;
  }
  .root-action {
    flex: 0 0 auto;
    display: grid;
    place-items: center;
    width: 1.5rem;
    height: 1.5rem;
    margin-bottom: 0.25rem;
    padding: 0;
    border: 0;
    border-radius: 5px;
    background: none;
    color: var(--text-muted);
    cursor: pointer;
  }
  .root-action:last-child {
    margin-inline-end: 0.5rem;
  }
  .root-action:hover {
    background: var(--hover);
    color: var(--text);
  }
  .root-action:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: -1px;
  }
  /* Only the arrow shows: the heading beside it already names the workspace. */
  .switcher {
    flex: 0 0 auto;
    width: 1.6rem;
    margin-inline-end: 0.5rem;
    border: 0;
    border-radius: 4px;
    background: none;
    color: var(--text-muted);
    font: inherit;
    cursor: pointer;
  }
  .switcher:hover {
    background: var(--hover);
  }
  .language {
    min-height: 1.5rem;
    padding: 0 0.25rem;
    border: 0;
    border-radius: 4px;
    background: none;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
  .language:hover {
    color: var(--text);
  }
  .conflict {
    color: var(--danger, #b3261e);
  }
  .cloud {
    display: inline-flex;
    vertical-align: -2px;
    margin-inline-end: 0.25rem;
  }
  .notice {
    color: var(--text);
  }
  .state.unsaved {
    color: var(--accent);
  }
  .spacer {
    flex: 1;
  }
</style>
