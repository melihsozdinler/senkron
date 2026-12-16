<script lang="ts">
  import { tick } from 'svelte';
  import type { ChatMessage } from '$lib/core/assistant';
  import { t } from '$lib/state/i18n.svelte';

  interface Props {
    /** The user turned the assistant on. */
    enabled: boolean;
    /** Whether Claude Code is installed; null while that is looked up. */
    available: boolean | null;
    /** A folder is open for the assistant to work in. */
    folder: boolean;
    messages: ChatMessage[];
    busy: boolean;
    onenable: (enabled: boolean) => void;
    onsend: (text: string) => void;
    onstop: () => void;
    onreset: () => void;
  }

  let { enabled, available, folder, messages, busy, onenable, onsend, onstop, onreset }: Props =
    $props();

  let draft = $state('');
  let log = $state<HTMLDivElement>();

  // The newest message is kept in view.
  $effect(() => {
    void messages.length;
    void busy;
    void tick().then(() => log?.scrollTo?.({ top: log.scrollHeight }));
  });

  function send(event: Event) {
    event.preventDefault();
    if (busy || draft.trim() === '') return;
    onsend(draft);
    draft = '';
  }

  /** Enter sends; Shift+Enter starts a new line. */
  function onkeydown(event: KeyboardEvent) {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    (event.currentTarget as HTMLTextAreaElement).form?.requestSubmit();
  }
</script>

<div class="panel">
  {#if !enabled}
    <p class="lead">{t('assistant.intro')}</p>
    <ul class="facts">
      <li>{t('assistant.factFiles')}</li>
      <li>{t('assistant.factNetwork')}</li>
      <li>{t('assistant.factAccount')}</li>
    </ul>
    <button type="button" class="primary" onclick={() => onenable(true)}>
      {t('assistant.enable')}
    </button>
  {:else if available === null}
    <p class="hint" aria-busy="true">…</p>
  {:else if !available}
    <p class="hint" role="alert">{t('assistant.missing')}</p>
    <button type="button" onclick={() => onenable(false)}>{t('assistant.disable')}</button>
  {:else if !folder}
    <p class="hint">{t('assistant.noFolder')}</p>
    <button type="button" onclick={() => onenable(false)}>{t('assistant.disable')}</button>
  {:else}
    <div class="log" role="log" aria-label={t('assistant.conversation')} bind:this={log}>
      {#if messages.length === 0}
        <p class="hint">{t('assistant.empty')}</p>
      {/if}
      {#each messages as message (message.id)}
        <p class={message.role} role={message.role === 'error' ? 'alert' : undefined}>
          {message.text}
        </p>
      {/each}
      {#if busy}
        <p class="working" aria-live="polite">{t('assistant.working')}</p>
      {/if}
    </div>
    <form onsubmit={send}>
      <textarea
        rows="3"
        aria-label={t('assistant.placeholder')}
        placeholder={t('assistant.placeholder')}
        bind:value={draft}
        {onkeydown}
      ></textarea>
      <div class="row">
        {#if busy}
          <button type="button" class="primary" onclick={onstop}>{t('assistant.stop')}</button>
        {:else}
          <button type="submit" class="primary" disabled={draft.trim() === ''}>
            {t('assistant.send')}
          </button>
        {/if}
        <button type="button" disabled={messages.length === 0} onclick={onreset}>
          {t('assistant.reset')}
        </button>
      </div>
    </form>
    <p class="where">
      {t('assistant.note')}
      <button type="button" class="link" onclick={() => onenable(false)}>
        {t('assistant.disable')}
      </button>
    </p>
  {/if}
</div>

<style>
  .panel {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
    padding: 0 0.3rem;
  }
  .lead,
  .hint,
  .where {
    margin: 0 0.3rem;
  }
  .hint,
  .where,
  .facts {
    color: var(--text-muted);
  }
  .where {
    font-size: 0.82em;
  }
  .facts {
    margin: 0;
    padding-inline-start: 1.3rem;
    font-size: 0.92em;
  }
  .facts li + li {
    margin-top: 0.3rem;
  }
  .log {
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
    max-height: 55vh;
    overflow: auto;
  }
  .log p {
    margin: 0;
    padding: 0.45rem 0.55rem;
    border-radius: 8px;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .log .hint {
    padding: 0 0.3rem;
  }
  .user {
    align-self: flex-end;
    max-width: 92%;
    background: var(--accent);
    color: var(--on-accent);
  }
  .log .assistant {
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--text-strong);
  }
  .error {
    border: 1px solid var(--border-strong);
    color: var(--danger, #b3261e);
  }
  .working {
    color: var(--text-muted);
    font-style: italic;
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
  .row {
    display: flex;
    gap: 0.3rem;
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
  button.link {
    padding: 0;
    border: 0;
    background: none;
    color: var(--accent);
    text-decoration: underline;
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
