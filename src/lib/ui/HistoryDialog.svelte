<script lang="ts">
  import { formatBytes } from '$lib/core/image-edit';
  import { formatMoment } from '$lib/core/moment';
  import type { DocVersion } from '$lib/platform/port';
  import { i18n, t } from '$lib/state/i18n.svelte';

  interface Props {
    /** The versions of the document, newest first; null while they are being read. */
    versions: DocVersion[] | null;
    onpick: (version: DocVersion) => void;
    /** Asks for every version to be deleted. */
    onclear: () => void;
    onclose: () => void;
  }

  let { versions, onpick, onclear, onclose }: Props = $props();

  let dialog: HTMLDivElement;
  $effect(() => dialog.focus());

  function pick(version: DocVersion) {
    onpick(version);
    onclose();
  }

  function onkeydown(event: KeyboardEvent) {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    onclose();
  }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="backdrop" onclick={onclose}>
  <div
    class="dialog"
    role="dialog"
    tabindex="-1"
    aria-modal="true"
    aria-label={t('history.title')}
    bind:this={dialog}
    onclick={(event) => event.stopPropagation()}
    {onkeydown}
  >
    <h2>{t('history.title')}</h2>
    {#if versions === null}
      <p aria-busy="true">…</p>
    {:else if versions.length === 0}
      <p>{t('history.empty')}</p>
    {:else}
      <ul>
        {#each versions as version (version.id)}
          <li>
            <button type="button" onclick={() => pick(version)}>
              <span>{formatMoment(version.id, i18n.language)}</span>
              <span class="size">{formatBytes(version.size, i18n.language)}</span>
            </button>
          </li>
        {/each}
      </ul>
    {/if}
    <p class="where">{t('history.kept')}</p>
    {#if versions !== null && versions.length > 0}
      <button type="button" class="clear" onclick={onclear}>{t('history.clear')}</button>
    {/if}
  </div>
</div>

<style>
.backdrop {
    position: fixed;
    inset: 0;
    z-index: 50;
    display: grid;
    place-items: start center;
    padding-top: 18vh;
    background: rgb(0 0 0 / 18%);
  }
  .dialog {
    width: min(26rem, 100% - 2rem);
    padding: 1rem;
    border: 1px solid var(--border-strong);
    border-radius: 12px;
    background: var(--surface);
    color: var(--text);
    box-shadow: 0 16px 48px rgb(0 0 0 / 22%);
  }
  h2 {
    margin: 0 0 0.75rem;
    font-size: 1rem;
    color: var(--text-strong);
  }
  .dialog {
    outline: none;
  }
  p {
    margin: 0.4rem 0;
    color: var(--text-muted);
  }
  .where {
    margin-top: 0.8rem;
    font-size: 0.85em;
  }
  ul {
    max-height: 50vh;
    margin: 0;
    padding: 0;
    overflow-y: auto;
    list-style: none;
  }
  li button {
    display: flex;
    justify-content: space-between;
    gap: 1rem;
    width: 100%;
    padding: 0.4rem 0.6rem;
    border: 0;
    border-radius: 6px;
    background: none;
    color: var(--text);
    font: inherit;
    text-align: start;
    cursor: pointer;
  }
  li button:hover,
  li button:focus-visible {
    background: var(--hover);
    outline: none;
  }
  .clear {
    margin-top: 0.5rem;
    padding: 0.375rem 0.75rem;
    border: 1px solid var(--border-strong);
    border-radius: 6px;
    background: none;
    color: var(--danger, #c0392b);
    font: inherit;
    cursor: pointer;
  }
  .clear:hover,
  .clear:focus-visible {
    background: var(--hover);
  }
  .size {
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
  }
</style>
