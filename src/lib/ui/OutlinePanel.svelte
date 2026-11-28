<script lang="ts">
  import type { OutlineItem } from '$lib/core/markdown/outline';

  interface Props {
    items: OutlineItem[];
    /** Index of the section the cursor is in, or -1. */
    current: number;
    onselect: (item: OutlineItem) => void;
  }

  let { items, current, onselect }: Props = $props();

  const topLevel = $derived(Math.min(...items.map((item) => item.level)));
</script>

<ul class="outline">
  {#each items as item, index (item.from)}
    <li>
      <button
        type="button"
        class:current={index === current}
        aria-current={index === current ? 'location' : undefined}
        style:padding-inline-start="{0.6 + (item.level - topLevel) * 0.8}rem"
        title={item.title}
        onclick={() => onselect(item)}
      >
        {item.title}
      </button>
    </li>
  {/each}
</ul>

<style>
  .outline {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  button {
    display: block;
    width: 100%;
    box-sizing: border-box;
    padding: 0.26rem 0.6rem;
    border: 0;
    border-inline-start: 2px solid transparent;
    border-radius: 0 6px 6px 0;
    background: none;
    color: var(--text-muted);
    font: inherit;
    text-align: start;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    cursor: pointer;
  }
  button:hover {
    background: var(--hover);
    color: var(--text);
  }
  button.current {
    border-inline-start-color: var(--accent);
    color: var(--text-strong);
    font-weight: 600;
  }
  button:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: -2px;
  }
</style>
