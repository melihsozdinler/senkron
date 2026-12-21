<script lang="ts" module>
  export interface MenuItem {
    id: string;
    label: string;
    /** Shown beside the label, already formatted for the system. */
    shortcut?: string;
    /** A detail such as the folder of a recent document. */
    hint?: string;
    disabled?: boolean;
    run: () => unknown;
  }

  export interface MenuSection {
    id: string;
    /** A heading above the items; a plain separator without one. */
    title?: string;
    items: MenuItem[];
  }
</script>

<script lang="ts">
  import { t } from '$lib/state/i18n.svelte';
  import Icon from './Icon.svelte';

  let { sections }: { sections: MenuSection[] } = $props();

  let open = $state(false);
  let root: HTMLDivElement;

  const items = () => [
    ...root.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)')
  ];

  function choose(item: MenuItem) {
    open = false;
    void item.run();
  }

  function onkeydown(event: KeyboardEvent) {
    if (!open) return;
    if (event.key === 'Escape') {
      open = false;
      root.querySelector<HTMLButtonElement>('.trigger')?.focus();
      return;
    }
    const steps: Record<string, number> = { ArrowDown: 1, ArrowUp: -1 };
    const all = items();
    const current = all.indexOf(document.activeElement as HTMLButtonElement);
    let next: number;
    if (event.key in steps) next = (current + steps[event.key] + all.length) % all.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = all.length - 1;
    else return;
    event.preventDefault();
    all[next]?.focus();
  }

  function onwindowclick(event: MouseEvent) {
    if (open && !root.contains(event.target as Node)) open = false;
  }
</script>

<!-- On the window: WebKit does not focus a button when it is clicked. -->
<svelte:window onclick={onwindowclick} {onkeydown} />

<div class="app-menu" bind:this={root}>
  <button
    type="button"
    class="trigger"
    aria-label={t('menu.button')}
    aria-haspopup="menu"
    aria-expanded={open}
    title={t('menu.button')}
    onclick={() => (open = !open)}
  >
    <Icon name="menu" />
  </button>

  {#if open}
    <div class="menu" role="menu" aria-label={t('menu.button')}>
      {#each sections as section (section.id)}
        {#if section.items.length > 0}
          <div class="section" role="group" aria-label={section.title}>
            {#if section.title}<div class="title" aria-hidden="true">{section.title}</div>{/if}
            {#each section.items as item (item.id)}
              <button
                type="button"
                role="menuitem"
                data-id={item.id}
                disabled={item.disabled}
                title={item.hint}
                aria-keyshortcuts={item.shortcut}
                onclick={() => choose(item)}
              >
                <span class="label">{item.label}</span>
                {#if item.hint}<span class="hint" dir="ltr">{item.hint}</span>{/if}
                {#if item.shortcut}<kbd aria-hidden="true">{item.shortcut}</kbd>{/if}
              </button>
            {/each}
          </div>
        {/if}
      {/each}
    </div>
  {/if}
</div>

<style>
  .app-menu {
    position: relative;
  }
  button {
    font: inherit;
    color: inherit;
    cursor: pointer;
  }
  .trigger {
    display: grid;
    place-items: center;
    width: 2rem;
    height: 2rem;
    border: 0;
    border-radius: 6px;
    background: none;
    color: var(--text-muted);
  }
  .trigger:hover,
  .trigger[aria-expanded='true'] {
    background: var(--hover);
    color: var(--text);
  }
  .trigger:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 1px;
  }
  .menu {
    position: absolute;
    top: calc(100% + 6px);
    inset-inline-start: 0;
    z-index: 30;
    width: 19rem;
    max-height: calc(100vh - 5rem);
    overflow-y: auto;
    padding: 0.25rem;
    border: 1px solid var(--border-strong);
    border-radius: 9px;
    background: var(--surface);
    box-shadow: 0 8px 24px rgb(0 0 0 / 14%);
  }
  .section + .section {
    margin-top: 0.25rem;
    padding-top: 0.25rem;
    border-top: 1px solid var(--border);
  }
  .title {
    padding: 0.25rem 0.5rem 0.125rem;
    font-size: 0.7rem;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--text-muted);
  }
  .menu button {
    display: flex;
    align-items: baseline;
    gap: 0.5rem;
    width: 100%;
    padding: 0.25rem 0.5rem;
    border: 0;
    border-radius: 6px;
    background: none;
    text-align: start;
  }
  .menu button:hover:not(:disabled),
  .menu button:focus-visible {
    background: var(--hover);
    outline: none;
  }
  .menu button:disabled {
    opacity: 0.45;
    cursor: default;
  }
  .label {
    flex: 0 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .hint {
    flex: 1 1 0;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 0.78rem;
    color: var(--text-muted);
  }
  kbd {
    margin-inline-start: auto;
    font: inherit;
    font-size: 0.78rem;
    color: var(--text-muted);
    white-space: nowrap;
  }
</style>
