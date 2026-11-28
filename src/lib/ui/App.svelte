<script lang="ts">
  import { onMount } from 'svelte';
  import { docName } from '$lib/core/document';
  import { imageUrl } from '$lib/core/images';
  import { basename } from '$lib/core/paths';
  import { describeFormat } from '$lib/core/text-format';
  import { countFiles } from '$lib/core/tree';
  import Editor, { type EditorMode } from '$lib/editor/Editor.svelte';
  import type { Platform } from '$lib/platform/port';
  import { Workspace } from '$lib/state/workspace.svelte';
  import FileTree from './FileTree.svelte';

  let { platform }: { platform: Platform } = $props();

  // The platform is fixed for the lifetime of the app.
  // svelte-ignore state_referenced_locally
  const workspace = new Workspace(platform);

  let mode = $state<EditorMode>('live');

  const toggleMode = () => (mode = mode === 'live' ? 'source' : 'live');
  const resolveImage = (target: string) =>
    imageUrl(target, workspace.doc?.path ?? null, (path) => platform.assetUrl(path));

  onMount(() => {
    void platform.onBeforeClose(() => workspace.confirmDiscard());
  });

  $effect(() => {
    void platform.setTitle(workspace.title);
  });

  function onkeydown(event: KeyboardEvent) {
    if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
    const key = event.key.toLowerCase();
    if (key === 's') {
      event.preventDefault();
      void (event.shiftKey ? workspace.saveAs() : workspace.save());
    } else if (key === 'o') {
      event.preventDefault();
      void (event.shiftKey ? workspace.openFolder() : workspace.openFile());
    } else if (key === 'n' && !event.shiftKey) {
      event.preventDefault();
      void workspace.newFile();
    } else if (key === 'e' && !event.shiftKey) {
      event.preventDefault();
      toggleMode();
    }
  }
</script>

<svelte:window {onkeydown} />

<div class="app">
  <header class="toolbar">
    <button type="button" onclick={() => workspace.openFolder()}>Open Folder</button>
    <button type="button" onclick={() => workspace.openFile()}>Open File</button>
    <button type="button" onclick={() => workspace.newFile()}>New</button>
    <button
      type="button"
      class="toggle"
      aria-pressed={mode === 'source'}
      title="Show the Markdown source (Cmd/Ctrl+E)"
      onclick={toggleMode}
    >
      Source
    </button>
    <button type="button" class="primary" disabled={!workspace.doc} onclick={() => workspace.save()}>
      Save
    </button>
  </header>

  {#if workspace.error}
    <div class="error" role="alert">
      <span>{workspace.error}</span>
      <button type="button" aria-label="Dismiss error" onclick={() => workspace.dismissError()}>
        ×
      </button>
    </div>
  {/if}

  <div class="body">
    <nav class="sidebar" aria-label="Files">
      {#if workspace.root === null}
        <p class="hint">Open a folder to browse its Markdown files.</p>
      {:else}
        <h2 title={workspace.root}>{basename(workspace.root)}</h2>
        {#if workspace.tree.length === 0}
          <p class="hint">No Markdown files in this folder.</p>
        {:else}
          <FileTree
            entries={workspace.tree}
            activePath={workspace.doc?.path ?? null}
            onopen={(path) => workspace.openFile(path)}
          />
        {/if}
      {/if}
    </nav>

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
        <div class="empty">
          <h1>Senkron</h1>
          <p>Open a Markdown file or start a new one.</p>
        </div>
      {/if}
    </main>
  </div>

  <footer class="status">
    {#if workspace.doc}
      <span class="name" data-testid="doc-name">
        {docName(workspace.doc)}{#if workspace.dirty}<span class="dirty" title="Unsaved changes">
            ●</span
          >{/if}
      </span>
      <span data-testid="doc-state">{workspace.dirty ? 'Unsaved changes' : 'Saved'}</span>
      {#if !workspace.doc.lossless}
        <span title="Saving will convert every line ending to one style">Mixed line endings</span>
      {/if}
      <span class="spacer"></span>
      <span data-testid="doc-format">{describeFormat(workspace.doc.format)}</span>
    {:else if workspace.root !== null}
      <span>{countFiles(workspace.tree)} Markdown files</span>
    {:else}
      <span>No document</span>
    {/if}
  </footer>
</div>

<style>
  .app {
    display: grid;
    grid-template-rows: auto auto 1fr auto;
    height: 100vh;
    background: var(--surface);
    color: var(--text);
  }
  .toolbar {
    grid-row: 1;
    display: flex;
    gap: 0.4rem;
    padding: 0.5rem 0.75rem;
    border-bottom: 1px solid var(--border);
    background: var(--chrome);
  }
  .toolbar button {
    padding: 0.35rem 0.8rem;
    border: 1px solid var(--border);
    border-radius: 6px;
    background: var(--surface);
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
  .toolbar button:hover:not(:disabled) {
    background: var(--hover);
  }
  .toolbar button:disabled {
    opacity: 0.5;
    cursor: default;
  }
  .toolbar button.toggle {
    margin-left: auto;
  }
  .toolbar button.toggle[aria-pressed='true'] {
    background: var(--selection);
    border-color: var(--accent);
  }
  .toolbar button.primary {
    border-color: var(--accent);
    background: var(--accent);
    color: var(--on-accent);
  }
  .toolbar button.primary:hover:not(:disabled) {
    background: var(--accent);
    filter: brightness(1.08);
  }
  .toolbar button:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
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
    border: 0;
    background: none;
    color: inherit;
    font-size: 1.2rem;
    cursor: pointer;
  }
  .body {
    grid-row: 3;
    display: grid;
    grid-template-columns: 15rem 1fr;
    min-height: 0;
  }
  .sidebar {
    overflow: auto;
    padding: 0.6rem 0.4rem;
    border-right: 1px solid var(--border);
    background: var(--chrome);
    font-size: 0.9rem;
  }
  .sidebar h2 {
    margin: 0.2rem 0.6rem 0.5rem;
    font-size: 0.75rem;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--text-muted);
  }
  .hint {
    margin: 0.6rem;
    color: var(--text-muted);
  }
  main {
    min-width: 0;
    min-height: 0;
  }
  .empty {
    display: grid;
    place-content: center;
    height: 100%;
    text-align: center;
    color: var(--text-muted);
  }
  .empty h1 {
    margin: 0;
    color: var(--text-strong);
  }
  .status {
    grid-row: 4;
    display: flex;
    gap: 1rem;
    padding: 0.3rem 0.9rem;
    border-top: 1px solid var(--border);
    background: var(--chrome);
    color: var(--text-muted);
    font-size: 0.8rem;
  }
  .status .name {
    color: var(--text);
  }
  .dirty {
    color: var(--accent);
  }
  .spacer {
    flex: 1;
  }
</style>
