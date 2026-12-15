<script lang="ts">
  import { excerpt, type DocNotes, type Note } from '$lib/core/notes';
  import { basename } from '$lib/core/paths';
  import { t } from '$lib/state/i18n.svelte';

  interface Props {
    /** The documents of the folder that have notes. */
    items: DocNotes[];
    loading: boolean;
    /** The folder, to show where in it a document is. */
    root: string | null;
    /** Asks to open a document, at the text of `note` when one is given. */
    onopen: (path: string, note: Note | null) => void;
  }

  let { items, loading, root, onopen }: Props = $props();

  let showResolved = $state(false);

  const resolvedCount = $derived(
    items.reduce((sum, doc) => sum + doc.notes.filter((note) => note.resolved).length, 0)
  );
  const visible = $derived(
    items
      .map((doc) => ({
        path: doc.path,
        notes: doc.notes.filter((note) => showResolved || !note.resolved)
      }))
      .filter((doc) => doc.notes.length > 0)
  );

  /** The folder a document is in, counted from the open folder; empty at its top. */
  function place(path: string): string {
    const inside = root !== null && path.startsWith(root) ? path.slice(root.length) : path;
    return inside.replace(/^[\\/]+/, '').slice(0, -basename(path).length).replace(/[\\/]+$/, '');
  }
</script>

<div class="all">
  {#if resolvedCount > 0}
    <label class="resolved-toggle">
      <input type="checkbox" bind:checked={showResolved} />
      {t('notes.showResolved', { count: resolvedCount })}
    </label>
  {/if}
  {#if visible.length === 0}
    <p class="hint">{loading ? t('notes.folderLoading') : t('notes.folderEmpty')}</p>
  {:else}
    {#each visible as doc (doc.path)}
      <section aria-label={basename(doc.path)}>
        <button type="button" class="doc" title={doc.path} onclick={() => onopen(doc.path, null)}>
          <span class="name">{basename(doc.path)}</span>
          {#if place(doc.path) !== ''}<span class="place">{place(doc.path)}</span>{/if}
          <span class="count">{doc.notes.length}</span>
        </button>
        <ul>
          {#each doc.notes as note (note.id)}
            <li class:resolved={note.resolved}>
              <button type="button" class="note" onclick={() => onopen(doc.path, note)}>
                {#if note.anchor !== null}
                  <span class="quote">{excerpt(note.anchor.quote, 80)}</span>
                {/if}
                <span class="text">{excerpt(note.text, 200)}</span>
              </button>
            </li>
          {/each}
        </ul>
      </section>
    {/each}
  {/if}
</div>

<style>
  .all {
    display: flex;
    flex-direction: column;
    gap: 0.7rem;
    padding: 0 0.3rem;
  }
  .hint {
    margin: 0 0.3rem;
    color: var(--text-muted);
  }
  .resolved-toggle {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    margin: 0 0.3rem;
    color: var(--text-muted);
    font-size: 0.9em;
  }
  section {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
  }
  ul {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  button {
    width: 100%;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: start;
    cursor: pointer;
  }
  .doc {
    display: flex;
    align-items: baseline;
    gap: 0.4rem;
    padding: 0.2rem 0.3rem;
    border-radius: 6px;
    color: var(--text-strong);
    font-weight: 600;
  }
  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .place {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    color: var(--text-muted);
    font-size: 0.82em;
    font-weight: 400;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .count {
    margin-inline-start: auto;
    color: var(--text-muted);
    font-size: 0.82em;
    font-weight: 400;
  }
  .note {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    padding: 0.45rem 0.5rem;
    border: 1px solid var(--border);
    border-radius: 8px;
    background: var(--surface);
  }
  .doc:hover,
  .note:hover {
    background: var(--hover);
  }
  .quote {
    padding: 0.1rem 0.45rem;
    border-inline-start: 3px solid var(--note-line);
    background: var(--note-tint);
    font-size: 0.9em;
    overflow-wrap: anywhere;
  }
  .text {
    color: var(--text-strong);
    overflow-wrap: anywhere;
  }
  li.resolved {
    opacity: 0.65;
  }
  li.resolved .text {
    text-decoration: line-through;
  }
  button:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 1px;
  }
</style>
