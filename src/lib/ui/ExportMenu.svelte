<script lang="ts" module>
  export type ExportAction = 'html' | 'docx' | 'pdf' | 'text' | 'copy';

  const ACTIONS: ExportAction[] = ['html', 'docx', 'pdf', 'text', 'copy'];
</script>

<script lang="ts">
  import { t } from '$lib/state/i18n.svelte';

  interface Props {
    disabled: boolean;
    busy: boolean;
    onexport: (action: ExportAction) => void;
    /** How many notes the document has; with any, the menu offers to take them along. */
    notes?: number;
    includeNotes?: boolean;
    onincludenotes?: (include: boolean) => void;
  }

  let {
    disabled,
    busy,
    onexport,
    notes = 0,
    includeNotes = false,
    onincludenotes
  }: Props = $props();

  let open = $state(false);
  let root: HTMLDivElement;

  function choose(action: ExportAction) {
    open = false;
    onexport(action);
  }

  function onkeydown(event: KeyboardEvent) {
    if (!open) return;
    if (event.key === 'Escape') {
      open = false;
      root.querySelector<HTMLButtonElement>('.trigger')?.focus();
      return;
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const items = [...root.querySelectorAll<HTMLButtonElement>('[role^="menuitem"]')];
    const current = items.indexOf(document.activeElement as HTMLButtonElement);
    const step = event.key === 'ArrowDown' ? 1 : -1;
    items[(current + step + items.length) % items.length]?.focus();
  }

  function onwindowclick(event: MouseEvent) {
    if (open && !root.contains(event.target as Node)) open = false;
  }
</script>

<!-- On the window: WebKit does not focus a button when it is clicked. -->
<svelte:window onclick={onwindowclick} {onkeydown} />

<div class="export" bind:this={root}>
  <button
    type="button"
    class="trigger"
    aria-haspopup="menu"
    aria-expanded={open}
    disabled={disabled || busy}
    onclick={() => (open = !open)}
  >
    {busy ? t('export.busy') : t('export.button')}
  </button>

  {#if open}
    <div class="menu" role="menu" aria-label={t('export.button')}>
      {#each ACTIONS as action (action)}
        <button type="button" role="menuitem" onclick={() => choose(action)}>
          <span class="label">{t(`export.${action}`)}</span>
          <span class="hint">{t(`export.${action}Hint`)}</span>
        </button>
      {/each}
      {#if notes > 0}
        <button
          type="button"
          class="notes"
          role="menuitemcheckbox"
          aria-checked={includeNotes}
          onclick={() => onincludenotes?.(!includeNotes)}
        >
          <span class="label">{includeNotes ? '✓ ' : ''}{t('export.notes')}</span>
          <span class="hint">{t('export.notesHint')}</span>
        </button>
      {/if}
    </div>
  {/if}
</div>

<style>
  .notes {
    margin-top: 0.25rem;
    border-top: 1px solid var(--border) !important;
    border-radius: 0 0 6px 6px !important;
  }
  .export {
    position: relative;
  }
  button {
    font: inherit;
    color: inherit;
    cursor: pointer;
  }
  button:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 1px;
  }
  .trigger {
    padding: 0.3rem 0.9rem;
    border: 1px solid var(--border-strong);
    border-radius: 6px;
    background: var(--surface);
  }
  .trigger:hover:not(:disabled),
  .trigger[aria-expanded='true'] {
    background: var(--hover);
  }
  .trigger:disabled {
    opacity: 0.45;
    cursor: default;
  }
  .menu {
    position: absolute;
    top: calc(100% + 6px);
    inset-inline-end: 0;
    z-index: 20;
    display: grid;
    min-width: 15rem;
    padding: 0.3rem;
    border: 1px solid var(--border-strong);
    border-radius: 9px;
    background: var(--surface);
    box-shadow: 0 8px 24px rgb(0 0 0 / 14%);
  }
  .menu button {
    display: grid;
    gap: 0.05rem;
    padding: 0.4rem 0.6rem;
    border: 0;
    border-radius: 6px;
    background: none;
    text-align: start;
  }
  .menu button:hover,
  .menu button:focus-visible {
    background: var(--hover);
    outline: none;
  }
  .hint {
    font-size: 0.78rem;
    color: var(--text-muted);
  }
</style>
