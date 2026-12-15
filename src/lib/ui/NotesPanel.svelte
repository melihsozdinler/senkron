<script lang="ts">
  import { excerpt, sortNotes, type LiveNote } from '$lib/core/notes';
  import { i18n, t } from '$lib/state/i18n.svelte';
  import Icon from './Icon.svelte';

  interface Props {
    notes: LiveNote[];
    /** The selected text, which a new note becomes a comment on; empty without a selection. */
    selected: string;
    /** The comment the cursor is in, if any. */
    active: string | null;
    /** The name of the notes file; null while the document has no file. */
    file: string | null;
    /** Set when the notes file cannot be used: notes are switched off. */
    problem: boolean;
    /** Changes whenever the box for a new note should take the focus. */
    focusRequest?: number;
    onadd: (text: string) => void;
    onedit: (id: string, text: string) => void;
    onremove: (id: string) => void;
    /** Marks a note as dealt with, or as open again. */
    onresolve?: (id: string, resolved: boolean) => void;
    /** Asks to see the text a comment is on. */
    onshow: (note: LiveNote) => void;
  }

  let {
    notes,
    selected,
    active,
    file,
    problem,
    focusRequest = 0,
    onadd,
    onedit,
    onremove,
    onresolve,
    onshow
  }: Props = $props();

  let draft = $state('');
  let box = $state<HTMLTextAreaElement>();
  /** The note being rewritten, and its text so far. */
  let editing = $state<{ id: string; text: string } | null>(null);

  /** Notes that were dealt with stay out of the way until asked for. */
  let showResolved = $state(false);

  const sorted = $derived(sortNotes(notes));
  const resolvedCount = $derived(notes.filter((note) => note.resolved).length);
  const visible = $derived(sorted.filter((note) => showResolved || !note.resolved));
  const quote = $derived(excerpt(selected));
  const dates = $derived(
    new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' })
  );

  function when(note: LiveNote): string {
    const date = new Date(note.updated ?? note.created);
    return Number.isNaN(date.getTime()) ? '' : dates.format(date);
  }

  $effect(() => {
    if (focusRequest > 0) box?.focus();
  });

  function add(event: Event) {
    event.preventDefault();
    if (draft.trim() === '') return;
    onadd(draft);
    draft = '';
  }

  function saveEdit(event: Event) {
    event.preventDefault();
    if (editing === null || editing.text.trim() === '') return;
    onedit(editing.id, editing.text);
    editing = null;
  }

  /** Cmd/Ctrl+Enter sends the form the box is in; Escape leaves an edit. */
  function onkeydown(event: KeyboardEvent) {
    const target = event.currentTarget as HTMLTextAreaElement;
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      target.form?.requestSubmit();
    } else if (event.key === 'Escape' && editing !== null && target !== box) {
      event.preventDefault();
      editing = null;
    }
  }
</script>

<div class="notes">
  {#if problem}
    <p class="hint" role="alert">{t('notes.unreadable', { name: file ?? '' })}</p>
  {:else}
    <form class="new" onsubmit={add}>
      {#if quote !== ''}
        <blockquote data-testid="note-selection">{quote}</blockquote>
      {/if}
      <textarea
        rows="3"
        aria-label={t('notes.placeholder')}
        placeholder={t('notes.placeholder')}
        bind:value={draft}
        bind:this={box}
        {onkeydown}
      ></textarea>
      <button type="submit" class="primary" disabled={draft.trim() === ''}>
        {quote === '' ? t('notes.add') : t('notes.comment')}
      </button>
    </form>

    {#if sorted.length === 0}
      <p class="hint">{t('notes.empty')}</p>
    {:else}
      {#if resolvedCount > 0}
        <label class="resolved-toggle">
          <input type="checkbox" bind:checked={showResolved} />
          {t('notes.showResolved', { count: resolvedCount })}
        </label>
      {/if}
      <ul>
        {#each visible as note (note.id)}
          <li class:active={note.id === active} class:resolved={note.resolved} data-note={note.id}>
            {#if note.anchor !== null && note.range !== null}
              <button
                type="button"
                class="quote"
                title={note.anchor.quote}
                onclick={() => onshow(note)}
              >
                {excerpt(note.anchor.quote)}
              </button>
            {:else if note.anchor !== null}
              <p class="quote lost" title={t('notes.orphan')}>
                <span>{excerpt(note.anchor.quote)}</span>
                <small>{t('notes.orphan')}</small>
              </p>
            {/if}
            {#if editing?.id === note.id}
              <form class="edit" onsubmit={saveEdit}>
                <!-- svelte-ignore a11y_autofocus -->
                <textarea
                  rows="3"
                  aria-label={t('notes.edit')}
                  autofocus
                  bind:value={editing.text}
                  {onkeydown}
                ></textarea>
                <div class="row">
                  <button type="submit" class="primary" disabled={editing.text.trim() === ''}>
                    {t('toolbar.save')}
                  </button>
                  <button type="button" onclick={() => (editing = null)}>
                    {t('image.cancel')}
                  </button>
                </div>
              </form>
            {:else}
              <p class="text">{note.text}</p>
              <div class="row">
                <time datetime={note.updated ?? note.created}>{when(note)}</time>
                {#if onresolve}
                  <button
                    type="button"
                    class="icon check"
                    aria-pressed={note.resolved === true}
                    aria-label={note.resolved ? t('notes.reopen') : t('notes.resolve')}
                    title={note.resolved ? t('notes.reopen') : t('notes.resolve')}
                    onclick={() => onresolve(note.id, !note.resolved)}
                  >
                    <span aria-hidden="true">✓</span>
                  </button>
                {/if}
                <button
                  type="button"
                  class="icon"
                  aria-label={t('notes.edit')}
                  title={t('notes.edit')}
                  onclick={() => (editing = { id: note.id, text: note.text })}
                >
                  <Icon name="edit" size={14} />
                </button>
                <button
                  type="button"
                  class="icon"
                  aria-label={t('notes.delete')}
                  title={t('notes.delete')}
                  onclick={() => onremove(note.id)}
                >
                  <Icon name="trash" size={14} />
                </button>
              </div>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}

    <p class="where" data-testid="notes-file">
      {file === null ? t('notes.unsaved') : t('notes.storedIn', { name: file })}
    </p>
  {/if}
</div>

<style>
  .notes {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
    padding: 0 0.3rem;
  }
  .hint,
  .where {
    margin: 0 0.3rem;
    color: var(--text-muted);
  }
  .where {
    font-size: 0.82em;
    overflow-wrap: anywhere;
  }
  form {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
  }
  textarea {
    box-sizing: border-box;
    width: 100%;
    padding: 0.4rem 0.5rem;
    border: 1px solid var(--border-strong);
    border-radius: 7px;
    background: var(--surface);
    color: var(--text);
    font: inherit;
    resize: vertical;
  }
  blockquote,
  .quote {
    margin: 0;
    padding: 0.15rem 0.5rem;
    border: 0;
    border-inline-start: 3px solid var(--note-line);
    border-radius: 0 4px 4px 0;
    background: var(--note-tint);
    color: var(--text);
    font: inherit;
    font-size: 0.9em;
    text-align: start;
    overflow-wrap: anywhere;
  }
  button.quote {
    display: block;
    width: 100%;
    cursor: pointer;
  }
  .quote.lost {
    border-inline-start-color: var(--border-strong);
    background: none;
    color: var(--text-muted);
  }
  .quote.lost span {
    text-decoration: line-through;
  }
  .quote.lost small {
    display: block;
  }
  ul {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    padding: 0.5rem;
    border: 1px solid var(--border);
    border-radius: 8px;
    background: var(--surface);
  }
  li.resolved {
    opacity: 0.65;
  }
  li.resolved .text {
    text-decoration: line-through;
  }
  .resolved-toggle {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    margin: 0 0.3rem;
    color: var(--text-muted);
    font-size: 0.9em;
  }
  button.check {
    width: 1.6rem;
    height: 1.6rem;
    font-weight: 700;
    line-height: 1;
  }
  button.check[aria-pressed='true'] {
    color: var(--accent);
  }
  li.active {
    border-color: var(--note-line);
    box-shadow: 0 0 0 1px var(--note-line);
  }
  .text {
    margin: 0;
    color: var(--text-strong);
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 0.3rem;
  }
  time {
    flex: 1;
    min-width: 0;
    color: var(--text-muted);
    font-size: 0.82em;
  }
  button {
    padding: 0.3rem 0.7rem;
    border: 1px solid var(--border-strong);
    border-radius: 7px;
    background: var(--surface);
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
  button.primary:not(:disabled) {
    border-color: var(--accent);
    background: var(--accent);
    color: var(--on-accent);
  }
  button.icon {
    display: grid;
    place-items: center;
    padding: 0.25rem;
    border-color: transparent;
    background: none;
    color: var(--text-muted);
  }
  button.icon:hover {
    background: var(--hover);
    color: var(--text);
  }
  button:disabled {
    opacity: 0.45;
    cursor: default;
  }
  textarea:focus-visible,
  button:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 1px;
  }
</style>
