<script lang="ts" module>
  export type TreeAction = 'newFile' | 'newFolder' | 'rename' | 'move' | 'trash';

  const ACTIONS: Record<FileEntry['kind'], TreeAction[]> = {
    dir: ['newFile', 'newFolder', 'rename', 'move', 'trash'],
    file: ['rename', 'move', 'trash']
  };

  const MENU = Symbol('file-tree-menu');
</script>

<script lang="ts">
  import { getContext, setContext, tick } from 'svelte';
  import { SvelteSet } from 'svelte/reactivity';
  import { fileType } from '$lib/core/media';
  import { canMoveInto, type FileEntry } from '$lib/core/tree';
  import { t } from '$lib/state/i18n.svelte';
  import FileTree from './FileTree.svelte';
  import Icon, { type IconName } from './Icon.svelte';

  interface Props {
    entries: FileEntry[];
    activePath: string | null;
    onopen: (path: string) => void;
    /** Without it the tree only opens files. */
    onaction?: (action: TreeAction, entry: FileEntry) => void;
    /** The open folder. With `onmove`, rows can be dragged into folders and onto it. */
    root?: string;
    onmove?: (entry: FileEntry, folder: string) => void;
    depth?: number;
  }

  let { entries, activePath, onopen, onaction, root, onmove, depth = 0 }: Props = $props();

  interface Shared {
    /** The entry whose menu is open. */
    path: string | null;
    /** The folders that were closed; every other folder is shown open. */
    closed: SvelteSet<string>;
    /** The row being dragged, and the folder it is held over. */
    dragged: FileEntry | null;
    over: string | null;
  }

  // One menu at most is open in the whole tree, so its state is shared by every level.
  // So is which folders are closed, which then survives the tree being listed again.
  const inherited = getContext<Shared | undefined>(MENU);
  const own = $state<Shared>({ path: null, closed: new SvelteSet(), dragged: null, over: null });
  const menu = inherited ?? own;
  if (!inherited) setContext(MENU, own);

  /** Pictures, video and sound are told apart at a glance; everything else is a file. */
  function iconOf(entry: FileEntry): IconName {
    const type = fileType(entry.path);
    return type === 'image' || type === 'video' || type === 'audio' ? type : 'file';
  }

  function ontoggle(event: Event, entry: FileEntry) {
    if ((event.currentTarget as HTMLDetailsElement).open) menu.closed.delete(entry.path);
    else menu.closed.add(entry.path);
  }

  let list: HTMLUListElement;

  function ondragstart(event: DragEvent, entry: FileEntry) {
    if (!onmove) return;
    event.stopPropagation();
    menu.dragged = entry;
    menu.path = null;
    event.dataTransfer?.setData('text/plain', entry.name);
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
  }

  function ondragend() {
    menu.dragged = null;
    menu.over = null;
  }

  /** Takes the row held over `folder`, when it can go there. */
  function ondragover(event: DragEvent, folder: string | undefined) {
    if (folder === undefined || menu.dragged === null) return;
    // The innermost folder under the pointer is the one meant.
    event.stopPropagation();
    if (!canMoveInto(menu.dragged, folder)) {
      menu.over = null;
      return;
    }
    event.preventDefault();
    menu.over = folder;
  }

  function ondrop(event: DragEvent, folder: string | undefined) {
    const entry = menu.dragged;
    if (folder === undefined || entry === null) return;
    event.stopPropagation();
    event.preventDefault();
    ondragend();
    if (canMoveInto(entry, folder)) onmove?.(entry, folder);
  }

  async function openMenu(entry: FileEntry) {
    menu.path = entry.path;
    await tick();
    list.querySelector<HTMLElement>(':scope > li > [role="menu"] [role="menuitem"]')?.focus();
  }

  function toggleMenu(event: MouseEvent, entry: FileEntry) {
    // The window listener below would close the menu again.
    event.stopPropagation();
    if (menu.path === entry.path) menu.path = null;
    else void openMenu(entry);
  }

  function oncontextmenu(event: MouseEvent, entry: FileEntry) {
    if (!onaction) return;
    event.preventDefault();
    event.stopPropagation();
    void openMenu(entry);
  }

  function choose(action: TreeAction, entry: FileEntry) {
    menu.path = null;
    onaction?.(action, entry);
  }

  function onrowkeydown(event: KeyboardEvent, entry: FileEntry) {
    if (!onaction || event.key !== 'F2') return;
    event.preventDefault();
    choose('rename', entry);
  }

  function onmenukeydown(event: KeyboardEvent) {
    const items = [
      ...(event.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('[role="menuitem"]')
    ];
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    if (step === 0) return;
    event.preventDefault();
    const at = items.indexOf(document.activeElement as HTMLElement);
    items[(at + step + items.length) % items.length].focus();
  }

  function onwindowkeydown(event: KeyboardEvent) {
    if (depth === 0 && menu.path !== null && event.key === 'Escape') menu.path = null;
  }

  function onwindowclick() {
    if (depth === 0) menu.path = null;
  }
</script>

<svelte:window onclick={onwindowclick} onkeydown={onwindowkeydown} />

<ul
  class="tree"
  class:nested={depth > 0}
  class:over={depth === 0 && root !== undefined && menu.over === root}
  role={depth === 0 ? 'tree' : 'group'}
  style:--depth={depth}
  bind:this={list}
  ondragover={depth === 0 ? (event) => ondragover(event, root) : undefined}
  ondrop={depth === 0 ? (event) => ondrop(event, root) : undefined}
>
  {#each entries as entry (entry.path)}
    <li
      role="treeitem"
      aria-selected={entry.path === activePath}
      aria-expanded={entry.kind === 'dir' ? !menu.closed.has(entry.path) : undefined}
      class:over={entry.kind === 'dir' && menu.over === entry.path}
      ondragover={entry.kind === 'dir' ? (event) => ondragover(event, entry.path) : undefined}
      ondrop={entry.kind === 'dir' ? (event) => ondrop(event, entry.path) : undefined}
    >
      {#if onaction}
        <button
          type="button"
          class="more"
          aria-label={t('tree.actions', { name: entry.name })}
          title={t('tree.actions', { name: entry.name })}
          aria-haspopup="menu"
          aria-expanded={menu.path === entry.path}
          onclick={(event) => toggleMenu(event, entry)}
        >
          <Icon name="more" size={14} />
        </button>
        {#if menu.path === entry.path}
          <!-- svelte-ignore a11y_click_events_have_key_events -->
          <div
            class="menu"
            role="menu"
            tabindex="-1"
            aria-label={t('tree.actions', { name: entry.name })}
            onclick={(event) => event.stopPropagation()}
            onkeydown={onmenukeydown}
          >
            {#each ACTIONS[entry.kind] as action (action)}
              <button type="button" role="menuitem" onclick={() => choose(action, entry)}>
                {t(`tree.${action}`)}
              </button>
            {/each}
          </div>
        {/if}
      {/if}
      {#if entry.kind === 'dir'}
        <details
          open={!menu.closed.has(entry.path)}
          ontoggle={(event) => ontoggle(event, entry)}
        >
          <summary
            draggable={onmove ? 'true' : undefined}
            ondragstart={(event) => ondragstart(event, entry)}
            {ondragend}
            oncontextmenu={(event) => oncontextmenu(event, entry)}
            onkeydown={(event) => onrowkeydown(event, entry)}
          >
            <span class="chevron"><Icon name="chevron" size={12} /></span>
            <span class="kind"><Icon name="folder" size={15} /></span>
            <span class="name">{entry.name}</span>
          </summary>
          <FileTree
            entries={entry.children ?? []}
            {activePath}
            {onopen}
            {onaction}
            {onmove}
            depth={depth + 1}
          />
        </details>
      {:else}
        <button
          type="button"
          class="file"
          class:active={entry.path === activePath}
          title={entry.path}
          draggable={onmove ? 'true' : undefined}
          ondragstart={(event) => ondragstart(event, entry)}
          {ondragend}
          onclick={() => onopen(entry.path)}
          oncontextmenu={(event) => oncontextmenu(event, entry)}
          onkeydown={(event) => onrowkeydown(event, entry)}
        >
          <span class="chevron"></span>
          <span class="kind"><Icon name={iconOf(entry)} size={15} /></span>
          <span class="name">{entry.name}</span>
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
  .tree {
    --step: 1rem;
    --inset: 0.35rem;
  }
  /* A line down from each open folder, under its arrow, ties its contents to it. */
  .nested {
    position: relative;
  }
  .nested::before {
    content: '';
    position: absolute;
    top: 0;
    bottom: 0;
    inset-inline-start: calc(var(--inset) + (var(--depth) - 1) * var(--step) + 0.375rem - 0.5px);
    width: 1px;
    background: var(--border);
    pointer-events: none;
  }
  li {
    position: relative;
  }
  /* The folder a dragged row would land in. */
  li.over,
  .tree.over {
    border-radius: 6px;
    box-shadow: inset 0 0 0 2px var(--accent);
  }
  /* Room under the last row to drop something onto the open folder itself. */
  .tree:not(.nested) {
    min-height: 100%;
    padding-bottom: 1.5rem;
    box-sizing: border-box;
  }
  summary,
  .file {
    display: flex;
    align-items: center;
    gap: 0.25rem;
    width: 100%;
    box-sizing: border-box;
    padding: 0.25rem 0.5rem;
    padding-inline-start: calc(var(--inset) + var(--depth) * var(--step));
    border: 0;
    border-radius: 6px;
    background: none;
    color: inherit;
    font: inherit;
    text-align: start;
    cursor: pointer;
  }
  summary {
    list-style: none;
    font-weight: 600;
  }
  summary::-webkit-details-marker {
    display: none;
  }
  /* The arrow of a folder; files keep the same space so that names line up. */
  .chevron {
    display: grid;
    place-items: center;
    flex: none;
    width: 0.75rem;
    color: var(--text-muted);
    transition: transform 120ms;
  }
  details[open] > summary .chevron {
    transform: rotate(90deg);
  }
  :global([dir='rtl']) details:not([open]) > summary .chevron {
    transform: scaleX(-1);
  }
  .kind {
    display: grid;
    place-items: center;
    flex: none;
    color: var(--text-muted);
  }
  .name {
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .file.active .kind {
    color: inherit;
  }
  @media (prefers-reduced-motion: reduce) {
    .chevron {
      transition: none;
    }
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
  .file:focus-visible,
  .more:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: -2px;
  }
  /* Sits on the end of its row and shows while the row is pointed at. */
  .more {
    position: absolute;
    top: 0.15rem;
    inset-inline-end: 0.15rem;
    z-index: 1;
    display: grid;
    place-items: center;
    width: 1.5rem;
    height: 1.5rem;
    padding: 0;
    border: 0;
    border-radius: 5px;
    background: var(--chrome);
    color: var(--text-muted);
    cursor: pointer;
    opacity: 0;
  }
  .more:hover,
  .more:focus-visible,
  .more[aria-expanded='true'],
  li:has(> .file:hover) > .more,
  li:has(> details > summary:hover) > .more {
    opacity: 1;
  }
  .more:hover,
  .more[aria-expanded='true'] {
    color: var(--text);
    box-shadow: 0 0 0 1px var(--border);
  }
  .menu {
    position: absolute;
    top: 1.8rem;
    inset-inline-end: 0.15rem;
    z-index: 20;
    min-width: 10rem;
    max-width: calc(100% - 0.3rem);
    box-sizing: border-box;
    padding: 0.25rem;
    border: 1px solid var(--border-strong);
    border-radius: 9px;
    background: var(--surface);
    box-shadow: 0 8px 24px rgb(0 0 0 / 14%);
  }
  .menu button {
    display: block;
    width: 100%;
    padding: 0.25rem 0.5rem;
    border: 0;
    border-radius: 6px;
    background: none;
    color: var(--text);
    font: inherit;
    font-weight: 400;
    text-align: start;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    cursor: pointer;
  }
  .menu button:hover,
  .menu button:focus-visible {
    background: var(--hover);
    outline: none;
  }
</style>
