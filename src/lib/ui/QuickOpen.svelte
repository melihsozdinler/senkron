<script lang="ts">
  import { rankFiles, type FileItem } from '$lib/core/fuzzy';
  import { t } from '$lib/state/i18n.svelte';

  interface Props {
    /** Null when no folder is open. */
    files: FileItem[] | null;
    recent: string[];
    onopen: (path: string) => void;
    onclose: () => void;
  }

  let { files, recent, onopen, onclose }: Props = $props();

  let query = $state('');
  let active = $state(0);
  let input: HTMLInputElement;
  let list = $state<HTMLUListElement>();

  const matches = $derived(files ? rankFiles(files, query, recent, 30) : []);

  $effect(() => {
    // Typing starts the selection from the best match again.
    void query;
    active = 0;
  });

  $effect(() => {
    input.focus();
  });

  $effect(() => {
    list?.children[active]?.scrollIntoView?.({ block: 'nearest' });
  });

  function choose(file: FileItem | undefined) {
    if (!file) return;
    onclose();
    onopen(file.path);
  }

  function onkeydown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.preventDefault();
      onclose();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      choose(matches[active]);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (matches.length === 0) return;
      const step = event.key === 'ArrowDown' ? 1 : -1;
      active = (active + step + matches.length) % matches.length;
    }
  }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="backdrop" onclick={onclose}>
  <div
    class="palette"
    role="dialog"
    tabindex="-1"
    aria-modal="true"
    aria-label={t('quickOpen.label')}
    onclick={(event) => event.stopPropagation()}
    {onkeydown}
  >
    <input
      type="text"
      role="combobox"
      aria-expanded="true"
      aria-controls="quick-open-list"
      aria-activedescendant={matches[active] ? `quick-open-${active}` : undefined}
      aria-label={t('quickOpen.label')}
      placeholder={t('quickOpen.placeholder')}
      autocomplete="off"
      spellcheck="false"
      bind:value={query}
      bind:this={input}
    />
    {#if files === null}
      <p class="hint">{t('quickOpen.noFolder')}</p>
    {:else if matches.length === 0}
      <p class="hint">{t('quickOpen.noMatch')}</p>
    {:else}
      <ul id="quick-open-list" role="listbox" bind:this={list}>
        {#each matches as file, index (file.path)}
          <li
            id="quick-open-{index}"
            role="option"
            aria-selected={index === active}
            class:active={index === active}
            onclick={() => choose(file)}
            onmousemove={() => (active = index)}
          >
            <span class="name">{file.name}</span>
            <span class="location">{file.location}</span>
          </li>
        {/each}
      </ul>
    {/if}
  </div>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 50;
    display: flex;
    justify-content: center;
    align-items: flex-start;
    padding-top: 12vh;
    background: rgb(0 0 0 / 18%);
  }
  .palette {
    width: min(34rem, 100% - 2rem);
    overflow: hidden;
    border: 1px solid var(--border-strong);
    border-radius: 12px;
    background: var(--surface);
    box-shadow: 0 16px 48px rgb(0 0 0 / 22%);
  }
  input {
    width: 100%;
    box-sizing: border-box;
    padding: 0.8rem 1rem;
    border: 0;
    border-bottom: 1px solid var(--border);
    outline: 0;
    background: none;
    color: var(--text);
    font: inherit;
    font-size: 1rem;
  }
  ul {
    list-style: none;
    max-height: 22rem;
    margin: 0;
    padding: 0.3rem;
    overflow: auto;
  }
  li {
    display: flex;
    align-items: baseline;
    gap: 0.7rem;
    padding: 0.4rem 0.7rem;
    border-radius: 7px;
    cursor: pointer;
  }
  li.active {
    background: var(--selection);
  }
  .name {
    color: var(--text-strong);
    white-space: nowrap;
  }
  .location {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 0.8rem;
    color: var(--text-muted);
  }
  .hint {
    margin: 0;
    padding: 0.9rem 1rem;
    color: var(--text-muted);
  }
</style>
