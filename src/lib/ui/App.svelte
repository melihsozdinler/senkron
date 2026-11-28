<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { docName } from '$lib/core/document';
  import { detectLanguage, LANGUAGES } from '$lib/core/i18n';
  import { DOCUMENT_CSS } from '$lib/core/export/theme';
  import { imageUrl } from '$lib/core/images';
  import { basename } from '$lib/core/paths';
  import { addRecent, parseSettings, SETTINGS_KEY, type Settings } from '$lib/core/settings';
  import { hasModifier, isMacPlatform, shortcutLabel } from '$lib/core/shortcuts';
  import { describeStats, textStats } from '$lib/core/stats';
  import { describeFormat } from '$lib/core/text-format';
  import { countFiles, filterTree } from '$lib/core/tree';
  import Editor from '$lib/editor/Editor.svelte';
  import { renderDiagram } from '$lib/editor/preview/widgets';
  import type { Platform } from '$lib/platform/port';
  import {
    copyRichText,
    exportHtml,
    exportText,
    printDocument,
    type ExportContext
  } from '$lib/state/exporter';
  import { i18n, t, tCount } from '$lib/state/i18n.svelte';
  import { Workspace } from '$lib/state/workspace.svelte';
  import ExportMenu, { type ExportAction } from './ExportMenu.svelte';
  import FileTree from './FileTree.svelte';
  import Icon from './Icon.svelte';
  import Welcome from './Welcome.svelte';

  let { platform }: { platform: Platform } = $props();

  // The platform is fixed for the lifetime of the app.
  // svelte-ignore state_referenced_locally
  const workspace = new Workspace(platform);
  // svelte-ignore state_referenced_locally
  const stored = parseSettings(platform.readSetting(SETTINGS_KEY));
  const mac = isMacPlatform(globalThis.navigator?.platform ?? '');
  /** A tooltip with its keyboard shortcut, e.g. "Save (⌘S)". */
  const tip = (text: string, shortcut: string) => `${text} (${shortcutLabel(shortcut, mac)})`;

  i18n.language = stored.language ?? detectLanguage(globalThis.navigator?.languages ?? []);
  /** Only a language the user chose is stored; otherwise the system decides. */
  let chosenLanguage = $state(stored.language);

  let mode = $state(stored.mode);
  let sidebar = $state(stored.sidebar);
  let recentFolders = $state(stored.recentFolders);
  let filter = $state('');
  /** Settings are not written back until the last session has been restored. */
  let restored = $state(false);

  const visibleTree = $derived(filterTree(workspace.tree, filter));
  const stats = $derived(
    workspace.doc ? describeStats(textStats(workspace.doc.text), i18n.language) : ''
  );

  const resolveImage = (target: string) =>
    imageUrl(target, workspace.doc?.path ?? null, (path) => platform.assetUrl(path));

  onMount(() => {
    void platform.onBeforeClose(() => workspace.confirmDiscard());
    void (async () => {
      if (stored.lastFolder !== null) await workspace.restoreFolder(stored.lastFolder);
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
      language: chosenLanguage,
      lastFolder: workspace.root,
      recentFolders
    };
    if (restored) platform.writeSetting(SETTINGS_KEY, JSON.stringify(settings));
  });

  $effect(() => {
    document.documentElement.lang = i18n.language;
  });

  $effect(() => {
    // A new folder starts with the whole tree visible.
    void workspace.root;
    filter = '';
  });

  // svelte-ignore state_referenced_locally
  const exportContext: ExportContext = { platform, renderDiagram };
  let exporting = $state(false);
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
    try {
      const message = await {
        html: () => exportHtml(doc, exportContext),
        text: () => exportText(doc, exportContext),
        copy: () => copyRichText(doc, exportContext),
        pdf: () =>
          printDocument(doc, exportContext, async (html) => {
            printHtml = html;
            await tick();
          })
      }[action]();
      workspace.dismissError();
      if (message !== null) showNotice(message);
    } catch (error) {
      workspace.report(error);
    } finally {
      exporting = false;
    }
  }

  async function openRecent(folder: string) {
    if (!(await workspace.openFolderPath(folder))) {
      recentFolders = recentFolders.filter((item) => item !== folder);
    }
  }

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
      '\\': () => (sidebar = !sidebar)
    };
    const action = actions[shortcut];
    if (!action) return;
    event.preventDefault();
    void action();
  }
</script>

<svelte:window {onkeydown} />

<div class="app" class:no-sidebar={!sidebar}>
  <header class="bar">
    <div class="group">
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
      <ExportMenu disabled={!workspace.doc} busy={exporting} onexport={runExport} />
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

  <div class="body">
    {#if sidebar}
      <nav class="sidebar" aria-label={t('sidebar.label')}>
        {#if workspace.root === null}
          <p class="hint">{t('sidebar.empty')}</p>
        {:else}
          <h2 title={workspace.root}>{basename(workspace.root)}</h2>
          {#if workspace.tree.length === 0}
            <p class="hint">{t('sidebar.noFiles')}</p>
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
            {#if visibleTree.length === 0}
              <p class="hint">{t('sidebar.noMatch', { query: filter.trim() })}</p>
            {:else}
              <FileTree
                entries={visibleTree}
                activePath={workspace.doc?.path ?? null}
                onopen={(path) => workspace.openFile(path)}
              />
            {/if}
          {/if}
        {/if}
      </nav>
    {/if}

    <main>
      {#if workspace.doc}
        <Editor
          docId={workspace.doc.id}
          text={workspace.doc.text}
          {mode}
          {resolveImage}
          onchange={(text) => workspace.setText(text)}
        />
      {:else}
        <Welcome
          {mac}
          {recentFolders}
          onnew={() => workspace.newFile()}
          onopenfile={() => workspace.openFile()}
          onopenfolder={() => workspace.openFolder()}
          onrecent={openRecent}
        />
      {/if}
    </main>
  </div>

  <footer class="status">
    {#if workspace.doc}
      <span class="state" class:unsaved={workspace.dirty} data-testid="doc-state">
        {workspace.dirty ? t('status.unsaved') : t('status.saved')}
      </span>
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
    <select
      class="language"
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
    height: 100vh;
    background: var(--surface);
    color: var(--text);
    font-size: 0.9rem;
  }

  /* Top bar */
  .bar {
    grid-row: 1;
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    align-items: center;
    gap: 0.75rem;
    padding: 0.4rem 0.6rem;
    border-bottom: 1px solid var(--border);
    background: var(--chrome);
  }
  .group {
    display: flex;
    align-items: center;
    gap: 0.15rem;
  }
  .group.end {
    justify-content: flex-end;
    gap: 0.6rem;
  }
  .divider {
    width: 1px;
    height: 1.1rem;
    margin: 0 0.35rem;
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
    gap: 0.4rem;
    min-width: 0;
    max-width: 40vw;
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
    padding: 0.2rem 0.7rem;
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
    padding: 0.3rem 0.9rem;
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
    padding: 0.45rem 0.9rem;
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
    grid-template-columns: 15rem 1fr;
    min-height: 0;
  }
  .no-sidebar .body {
    grid-template-columns: 1fr;
  }
  .sidebar {
    overflow: auto;
    padding: 0.6rem 0.4rem;
    border-right: 1px solid var(--border);
    background: var(--chrome);
  }
  .sidebar h2 {
    margin: 0.2rem 0.6rem 0.5rem;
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
    gap: 0.4rem;
    margin: 0 0.2rem 0.5rem;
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
    padding: 0.3rem 0;
    border: 0;
    outline: 0;
    background: none;
    color: var(--text);
    font: inherit;
  }
  .hint {
    margin: 0.6rem;
    color: var(--text-muted);
  }
  main {
    min-width: 0;
    min-height: 0;
  }

  /* Status bar */
  .status {
    grid-row: 4;
    display: flex;
    gap: 1.1rem;
    padding: 0.3rem 0.9rem;
    border-top: 1px solid var(--border);
    background: var(--chrome);
    color: var(--text-muted);
    font-size: 0.78rem;
    font-variant-numeric: tabular-nums;
  }
  .language {
    margin: -0.15rem 0;
    padding: 0 0.2rem;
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
