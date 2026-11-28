<script lang="ts">
  import type { FileEntry } from '$lib/core/tree';
  import FileTree from './FileTree.svelte';

  interface Props {
    entries: FileEntry[];
    activePath: string | null;
    onopen: (path: string) => void;
    depth?: number;
  }

  let { entries, activePath, onopen, depth = 0 }: Props = $props();
</script>

<ul class="tree" role={depth === 0 ? 'tree' : 'group'}>
  {#each entries as entry (entry.path)}
    <li role="treeitem" aria-selected={entry.path === activePath}>
      {#if entry.kind === 'dir'}
        <details open>
          <summary style:padding-inline-start="{0.5 + depth * 0.9}rem">{entry.name}</summary>
          <FileTree entries={entry.children ?? []} {activePath} {onopen} depth={depth + 1} />
        </details>
      {:else}
        <button
          type="button"
          class="file"
          class:active={entry.path === activePath}
          style:padding-inline-start="{1.4 + depth * 0.9}rem"
          title={entry.path}
          onclick={() => onopen(entry.path)}
        >
          {entry.name}
        </button>
      {/if}
    </li>
  {/each}
</ul>

<style>
  .tree {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  summary,
  .file {
    display: block;
    width: 100%;
    box-sizing: border-box;
    padding: 0.28rem 0.6rem;
    border: 0;
    border-radius: 6px;
    background: none;
    color: inherit;
    font: inherit;
    text-align: start;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    cursor: pointer;
  }
  summary {
    color: var(--text-muted);
    font-weight: 600;
  }
  summary:hover,
  .file:hover {
    background: var(--hover);
  }
  .file.active {
    background: var(--selection);
    color: var(--text-strong);
  }
  summary:focus-visible,
  .file:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: -2px;
  }
</style>
