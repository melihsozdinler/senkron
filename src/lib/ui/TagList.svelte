<script lang="ts">
  import type { TagCount } from '$lib/core/catalog';
  import { foldCase } from '$lib/core/text';
  import { t } from '$lib/state/i18n.svelte';

  interface Props {
    tags: TagCount[];
    /** The tag the file list is narrowed to, or null. */
    active: string | null;
    /** Called with the tag that was pressed, or null when the active one was let go. */
    onselect: (tag: string | null) => void;
  }

  let { tags, active, onselect }: Props = $props();

  const isActive = (tag: string) => active !== null && foldCase(tag) === foldCase(active);
</script>

<div class="tags" role="group" aria-label={t('tags.label')}>
  {#each tags as item (item.tag)}
    <button
      type="button"
      aria-pressed={isActive(item.tag)}
      title={t('tags.documents', { count: item.count })}
      onclick={() => onselect(isActive(item.tag) ? null : item.tag)}
    >
      <span>#{item.tag}</span>
      <span class="count">{item.count}</span>
    </button>
  {/each}
</div>

<style>
  .tags {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem;
    max-height: 5.6rem;
    margin: 0 0 0.45rem;
    padding: 0 0.15rem;
    overflow-y: auto;
  }
  button {
    display: inline-flex;
    align-items: baseline;
    gap: 0.3rem;
    max-width: 100%;
    padding: 0.1rem 0.5rem;
    border: 1px solid var(--border);
    border-radius: 999px;
    background: none;
    color: var(--text-muted);
    font: inherit;
    font-size: 0.85em;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    cursor: pointer;
  }
  button:hover {
    background: var(--hover);
    color: var(--text);
  }
  button[aria-pressed='true'] {
    border-color: var(--accent);
    background: var(--selection);
    color: var(--text-strong);
  }
  button:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 1px;
  }
  .count {
    font-size: 0.85em;
    opacity: 0.7;
  }
</style>
