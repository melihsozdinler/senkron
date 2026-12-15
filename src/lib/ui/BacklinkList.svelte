<script lang="ts">
  import type { FileItem } from '$lib/core/fuzzy';
  import { t } from '$lib/state/i18n.svelte';

  interface Props {
    /** The documents that link to the open one. */
    items: FileItem[];
    onopen: (path: string) => void;
  }

  let { items, onopen }: Props = $props();
</script>

<section class="backlinks" aria-label={t('links.from')}>
  <h3>{t('links.from')}</h3>
  {#if items.length === 0}
    <p>{t('links.none')}</p>
  {:else}
    <ul>
      {#each items as item (item.path)}
        <li>
          <button type="button" title={item.path} onclick={() => onopen(item.path)}>
            <span class="name">{item.name}</span>
            {#if item.location}<span class="location">{item.location}</span>{/if}
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  .backlinks {
    margin-top: 0.8rem;
    padding-top: 0.6rem;
    border-top: 1px solid var(--border);
  }
  h3 {
    margin: 0 0 0.3rem;
    padding: 0 0.6rem;
    color: var(--text-muted);
    font-size: 0.72rem;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }
  p {
    margin: 0;
    padding: 0.2rem 0.6rem;
    color: var(--text-muted);
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  button {
    display: flex;
    align-items: baseline;
    gap: 0.4rem;
    width: 100%;
    box-sizing: border-box;
    padding: 0.26rem 0.6rem;
    border: 0;
    border-radius: 6px;
    background: none;
    color: var(--text);
    font: inherit;
    text-align: start;
    cursor: pointer;
  }
  button:hover {
    background: var(--hover);
  }
  button:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: -2px;
  }
  .name,
  .location {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .name {
    flex: none;
    max-width: 100%;
  }
  .location {
    min-width: 0;
    color: var(--text-muted);
    font-size: 0.85em;
  }
</style>
