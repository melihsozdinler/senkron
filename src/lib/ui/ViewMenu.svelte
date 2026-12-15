<script lang="ts" module>
  export type ViewOption = 'autoSave' | 'focus' | 'typewriter' | 'spellcheck';

  const OPTIONS: ViewOption[] = ['autoSave', 'focus', 'typewriter', 'spellcheck'];
</script>

<script lang="ts">
  import { formatZoom, UI_SCALES, zoomChoices } from '$lib/core/zoom';
  import { i18n, t } from '$lib/state/i18n.svelte';
  import Icon from './Icon.svelte';

  interface Props {
    values: Record<ViewOption, boolean>;
    ontoggle: (option: ViewOption) => void;
    /** The size of the interface around the document. */
    scale: number;
    onscale: (scale: number) => void;
  }

  let { values, ontoggle, scale, onscale }: Props = $props();

  let open = $state(false);
  let root: HTMLDivElement;

  function onkeydown(event: KeyboardEvent) {
    if (open && event.key === 'Escape') open = false;
  }

  function onwindowclick(event: MouseEvent) {
    if (open && !root.contains(event.target as Node)) open = false;
  }
</script>

<svelte:window onclick={onwindowclick} {onkeydown} />

<div class="view" bind:this={root}>
  <button
    type="button"
    class="trigger"
    aria-label={t('view.button')}
    aria-haspopup="menu"
    aria-expanded={open}
    title={t('view.button')}
    onclick={() => (open = !open)}
  >
    <Icon name="eye" />
  </button>

  {#if open}
    <div class="menu" role="menu" aria-label={t('view.button')}>
      {#each OPTIONS as option (option)}
        <button
          type="button"
          role="menuitemcheckbox"
          aria-checked={values[option]}
          onclick={() => ontoggle(option)}
        >
          <span class="check" aria-hidden="true">{values[option] ? '✓' : ''}</span>
          <span class="label">{t(`view.${option}`)}</span>
          <span class="hint">{t(`view.${option}Hint`)}</span>
        </button>
      {/each}
      <label class="scale">
        <span class="label">{t('view.interfaceScale')}</span>
        <select
          data-testid="ui-scale"
          value={scale}
          onchange={(event) => onscale(Number(event.currentTarget.value))}
        >
          {#each zoomChoices(scale, UI_SCALES) as level (level)}
            <option value={level}>{formatZoom(level, i18n.language)}</option>
          {/each}
        </select>
      </label>
    </div>
  {/if}
</div>

<style>
  .view {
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
  .menu {
    position: absolute;
    top: calc(100% + 6px);
    inset-inline-end: 0;
    z-index: 20;
    display: grid;
    min-width: 17rem;
    padding: 0.3rem;
    border: 1px solid var(--border-strong);
    border-radius: 9px;
    background: var(--surface);
    box-shadow: 0 8px 24px rgb(0 0 0 / 14%);
  }
  .menu button {
    display: grid;
    grid-template-columns: 1.2rem 1fr;
    column-gap: 0.3rem;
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
  .scale {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    margin-top: 0.3rem;
    padding: 0.5rem 0.6rem 0.3rem calc(0.6rem + 1.5rem);
    border-top: 1px solid var(--border);
  }
  .scale select {
    padding: 0.15rem 0.3rem;
    border: 1px solid var(--border-strong);
    border-radius: 5px;
    background: var(--surface);
    color: inherit;
    font: inherit;
  }
  .check {
    grid-row: span 2;
    color: var(--accent);
    font-weight: 700;
  }
  .hint {
    grid-column: 2;
    font-size: 0.78rem;
    color: var(--text-muted);
  }
</style>
