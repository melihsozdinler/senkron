<script lang="ts" module>
  export type ExportAction = 'html' | 'pdf' | 'text' | 'copy';

  const ITEMS: { action: ExportAction; label: string; hint: string }[] = [
    { action: 'html', label: 'HTML file…', hint: 'One self-contained file' },
    { action: 'pdf', label: 'PDF or print…', hint: 'Through the print dialog' },
    { action: 'text', label: 'Plain text…', hint: 'Without any markup' },
    { action: 'copy', label: 'Copy as rich text', hint: 'For email or a word processor' }
  ];
</script>

<script lang="ts">
  interface Props {
    disabled: boolean;
    busy: boolean;
    onexport: (action: ExportAction) => void;
  }

  let { disabled, busy, onexport }: Props = $props();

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
    const items = [...root.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')];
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
    {busy ? 'Exporting…' : 'Export'}
  </button>

  {#if open}
    <div class="menu" role="menu" aria-label="Export">
      {#each ITEMS as item (item.action)}
        <button type="button" role="menuitem" onclick={() => choose(item.action)}>
          <span class="label">{item.label}</span>
          <span class="hint">{item.hint}</span>
        </button>
      {/each}
    </div>
  {/if}
</div>

<style>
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
    right: 0;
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
    text-align: left;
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
