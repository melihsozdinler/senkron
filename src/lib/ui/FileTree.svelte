<script lang="ts" module>
  export type TreeAction = 'newFile' | 'newFolder' | 'rename' | 'trash';

  const ACTIONS: Record<FileEntry['kind'], TreeAction[]> = {
    dir: ['newFile', 'newFolder', 'rename', 'trash'],
    file: ['rename', 'trash']
  };

  const MENU = Symbol('file-tree-menu');
</script>

<script lang="ts">
  import { getContext, setContext, tick } from 'svelte';
  import type { FileEntry } from '$lib/core/tree';
  import { t } from '$lib/state/i18n.svelte';
  import FileTree from './FileTree.svelte';
  import Icon from './Icon.svelte';

  interface Props {
    entries: FileEntry[];
    activePath: string | null;
    onopen: (path: string) => void;
    /** Without it the tree only opens files. */
    onaction?: (action: TreeAction, entry: FileEntry) => void;
    depth?: number;
  }

  let { entries, activePath, onopen, onaction, depth = 0 }: Props = $props();

  // One menu at most is open in the whole tree, so its state is shared by every level.
  const inherited = getContext<{ path: string | null } | undefined>(MENU);
  const own = $state<{ path: string | null }>({ path: null });
  const menu = inherited ?? own;
  if (!inherited) setContext(MENU, own);

  let list: HTMLUListElement;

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

<ul class="tree" role={depth === 0 ? 'tree' : 'group'} bind:this={list}>
  {#each entries as entry (entry.path)}
    <li role="treeitem" aria-selected={entry.path === activePath}>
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
        <details open>
          <summary
            style:padding-inline-start="{0.5 + depth * 0.9}rem"
            oncontextmenu={(event) => oncontextmenu(event, entry)}
            onkeydown={(event) => onrowkeydown(event, entry)}
          >
            {entry.name}
          </summary>
          <FileTree
            entries={entry.children ?? []}
            {activePath}
            {onopen}
            {onaction}
            depth={depth + 1}
          />
        </details>
      {:else}
        <button
          type="button"
          class="file"
          class:active={entry.path === activePath}
          style:padding-inline-start="{1.4 + depth * 0.9}rem"
          title={entry.path}
          onclick={() => onopen(entry.path)}
          oncontextmenu={(event) => oncontextmenu(event, entry)}
          onkeydown={(event) => onrowkeydown(event, entry)}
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
  li {
    position: relative;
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
    padding: 0.3rem;
    border: 1px solid var(--border-strong);
    border-radius: 9px;
    background: var(--surface);
    box-shadow: 0 8px 24px rgb(0 0 0 / 14%);
  }
  .menu button {
    display: block;
    width: 100%;
    padding: 0.32rem 0.6rem;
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
