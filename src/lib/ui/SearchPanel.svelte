<script lang="ts">
  import { countMatches, type FileMatches, type LineMatch } from '$lib/core/search';
  import { t, tCount } from '$lib/state/i18n.svelte';
  import Icon from './Icon.svelte';

  interface Props {
    onsearch: (query: string) => Promise<FileMatches[]>;
    onopen: (path: string, match: LineMatch) => void;
    /** Changes whenever the panel should take the keyboard focus. */
    focusRequest?: number;
  }

  let { onsearch, onopen, focusRequest = 0 }: Props = $props();

  const DELAY = 200;

  let query = $state('');
  let results = $state<FileMatches[]>([]);
  /** The query the shown results belong to; empty until a search has finished. */
  let searched = $state('');
  let input: HTMLInputElement;

  $effect(() => {
    const text = query.trim();
    if (text === '') {
      results = [];
      searched = '';
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      const found = await onsearch(text).catch(() => []);
      // A slower, older search must not replace the results of a newer one.
      if (cancelled) return;
      results = found;
      searched = text;
    }, DELAY);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  });

  $effect(() => {
    void focusRequest;
    input?.focus();
    input?.select();
  });
</script>

<label class="field">
  <Icon name="search" size={14} />
  <input
    type="search"
    placeholder={t('search.placeholder')}
    aria-label={t('search.placeholder')}
    bind:value={query}
    bind:this={input}
  />
</label>

{#if searched !== ''}
  {#if results.length === 0}
    <p class="hint">{t('search.noResults', { query: searched })}</p>
  {:else}
    <p class="summary" role="status">{tCount('search.summary', countMatches(results))}</p>
    <ul class="results">
      {#each results as file (file.path)}
        <li>
          <h3 title={file.path}>{file.name}</h3>
          <ul>
            {#each file.matches as match (match.line)}
              <li>
                <button type="button" title="{file.name}:{match.line}" onclick={() => onopen(file.path, match)}>
                  <span class="line">{match.line}</span>
                  <span class="text"
                    >{match.preview.slice(0, match.previewFrom)}<mark
                      >{match.preview.slice(match.previewFrom, match.previewTo)}</mark
                    >{match.preview.slice(match.previewTo)}</span
                  >
                </button>
              </li>
            {/each}
          </ul>
        </li>
      {/each}
    </ul>
  {/if}
{/if}

<style>
  .field {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    margin: 0 0.2rem 0.5rem;
    padding: 0 0.5rem;
    border: 1px solid var(--border);
    border-radius: 6px;
    background: var(--surface);
    color: var(--text-muted);
  }
  .field:focus-within {
    border-color: var(--accent);
  }
  input {
    flex: 1;
    min-width: 0;
    padding: 0.3rem 0;
    border: 0;
    outline: 0;
    background: none;
    color: var(--text);
    font: inherit;
  }
  .hint,
  .summary {
    margin: 0.5rem 0.6rem;
    color: var(--text-muted);
  }
  .summary {
    font-size: 0.78rem;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  h3 {
    margin: 0.6rem 0.6rem 0.15rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 0.85rem;
    font-weight: 600;
    color: var(--text);
  }
  button {
    display: flex;
    gap: 0.5rem;
    width: 100%;
    box-sizing: border-box;
    padding: 0.22rem 0.6rem;
    border: 0;
    border-radius: 6px;
    background: none;
    color: var(--text-muted);
    font: inherit;
    font-size: 0.82rem;
    text-align: left;
    cursor: pointer;
  }
  button:hover {
    background: var(--hover);
    color: var(--text);
  }
  button:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: -2px;
  }
  .line {
    flex: 0 0 1.8rem;
    text-align: right;
    font-variant-numeric: tabular-nums;
    opacity: 0.7;
  }
  .text {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  mark {
    border-radius: 2px;
    background: var(--match);
    color: var(--text-strong);
  }
</style>
