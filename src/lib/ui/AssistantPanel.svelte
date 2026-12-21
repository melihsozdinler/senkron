<script lang="ts">
  import { tick } from 'svelte';
  import type { ChatMessage } from '$lib/core/assistant';
  import { i18n, t } from '$lib/state/i18n.svelte';
  import Icon from './Icon.svelte';

  interface Props {
    /** The user turned the assistant on. */
    enabled: boolean;
    /** Whether Claude Code is installed; null while that is looked up. */
    available: boolean | null;
    /** A folder is open for the assistant to work in. */
    folder: boolean;
    /** Where the Claude Code that answers is installed. */
    program?: string | null;
    /** The name of the folder it works in. */
    where?: string | null;
    messages: ChatMessage[];
    busy: boolean;
    onenable: (enabled: boolean) => void;
    onsend: (text: string) => void;
    onstop: () => void;
    onreset: () => void;
  }

  let {
    enabled,
    available,
    folder,
    program = null,
    where = null,
    messages,
    busy,
    onenable,
    onsend,
    onstop,
    onreset
  }: Props = $props();

  let draft = $state('');
  let log = $state<HTMLDivElement>();

  // The newest message is kept in view.
  $effect(() => {
    void messages.length;
    void busy;
    void tick().then(() => log?.scrollTo?.({ top: log.scrollHeight }));
  });

  /** Seconds the answer has been waited for. */
  let waited = $state(0);
  $effect(() => {
    if (!busy) return;
    waited = 0;
    const since = Date.now();
    const timer = setInterval(() => (waited = Math.floor((Date.now() - since) / 1000)), 1000);
    return () => clearInterval(timer);
  });
  const seconds = $derived(
    new Intl.NumberFormat(i18n.language, {
      style: 'unit',
      unit: 'second',
      unitDisplay: 'narrow'
    }).format(waited)
  );

  let field = $state<HTMLTextAreaElement>();
  // The field grows with what is written, up to a limit set in the styles.
  $effect(() => {
    void draft;
    if (!field) return;
    field.style.height = 'auto';
    field.style.height = `${field.scrollHeight}px`;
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
    <p class="hint searching" aria-busy="true">
      <span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>
      {t('assistant.searching')}
    </p>
  {:else if !available}
    <p class="hint" role="alert">{t('assistant.missing')}</p>
    <button type="button" onclick={() => onenable(false)}>{t('assistant.disable')}</button>
  {:else if !folder}
    <p class="hint">{t('assistant.noFolder')}</p>
    <button type="button" onclick={() => onenable(false)}>{t('assistant.disable')}</button>
  {:else}
    <div class="connector" class:busy role="group" aria-label={t('assistant.connector')}>
      <span class="mark"><Icon name="assistant" size={18} /></span>
      <span class="who">
        <strong>Claude Code</strong>
        <span class="state">
          <span class="lamp" aria-hidden="true"></span>{t('assistant.connected')}
        </span>
      </span>
      {#if program}<span class="path" dir="ltr" title={program}>{program}</span>{/if}
      <span class="scope">
        {#if where}
          <span class="chip" title={where}>
            <Icon name="folder" size={13} />
            <span class="name">{t('assistant.worksIn', { folder: where })}</span>
          </span>
        {/if}
        <span class="chip"><Icon name="file" size={13} />{t('assistant.tools')}</span>
      </span>
    </div>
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
        <p class="working" aria-live="polite">
          <span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>
          <span class="shimmer">{t('assistant.working')}</span>
          {#if waited > 0}<span class="waited" aria-hidden="true">{seconds}</span>{/if}
        </p>
      {/if}
    </div>
    <form class="composer" onsubmit={send}>
      <textarea
        rows="1"
        aria-label={t('assistant.placeholder')}
        placeholder={t('assistant.placeholder')}
        bind:value={draft}
        bind:this={field}
        {onkeydown}
      ></textarea>
      <div class="row">
        <button type="button" class="quiet" disabled={messages.length === 0} onclick={onreset}>
          {t('assistant.reset')}
        </button>
        {#if busy}
          <button type="button" class="primary" onclick={onstop}>{t('assistant.stop')}</button>
        {:else}
          <button type="submit" class="primary" disabled={draft.trim() === ''}>
            {t('assistant.send')}
          </button>
        {/if}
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
    gap: 0.75rem;
    padding: 0.25rem 0.5rem 0.5rem;
  }
  .lead,
  .hint,
  .where {
    margin: 0 0.25rem;
  }
  .hint,
  .where,
  .facts {
    color: var(--text-muted);
  }
  .where {
    font-size: 0.75rem;
    line-height: 1.45;
  }
  .facts {
    margin: 0;
    padding-inline-start: 1.25rem;
    font-size: 0.92em;
  }
  .facts li + li {
    margin-top: 0.25rem;
  }
  .log {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    max-height: 55vh;
    padding: 0.25rem 0.125rem;
    overflow: auto;
  }
  .log p {
    margin: 0;
    padding: 0.5rem 0.75rem;
    border-radius: 12px;
    line-height: 1.55;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .log .hint {
    padding: 0 0.25rem;
  }
  .user {
    align-self: flex-end;
    max-width: 88%;
    border-end-end-radius: 4px;
    background: color-mix(in srgb, var(--accent) 13%, var(--surface));
    color: var(--text-strong);
  }
  .log .assistant {
    align-self: stretch;
    padding: 0 0.125rem;
    color: var(--text-strong);
  }
  /* Who answers, above each answer. */
  .log .assistant::before {
    content: 'Claude Code';
    display: block;
    margin-bottom: 0.25rem;
    font-size: 0.75rem;
    font-weight: 600;
    letter-spacing: 0.03em;
    text-transform: uppercase;
    color: var(--text-muted);
  }
  .error {
    border: 1px solid color-mix(in srgb, var(--danger) 35%, transparent);
    background: var(--danger-bg);
    color: var(--danger);
  }
  .log .working {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    align-self: flex-start;
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--border);
    border-radius: 999px;
    background: var(--surface);
    color: var(--text-muted);
    white-space: nowrap;
  }
  .shimmer {
    background: linear-gradient(
      90deg,
      var(--text-muted) 0%,
      var(--text-muted) 35%,
      var(--text-strong) 50%,
      var(--text-muted) 65%,
      var(--text-muted) 100%
    );
    background-size: 250% 100%;
    background-clip: text;
    -webkit-background-clip: text;
    color: transparent;
    animation: shimmer 1.8s linear infinite;
  }
  .waited {
    font-size: 0.85em;
    font-variant-numeric: tabular-nums;
  }
  .dots {
    display: inline-flex;
    gap: 3px;
  }
  .dots i {
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: var(--accent);
    animation: bounce 1.2s ease-in-out infinite;
  }
  .dots i:nth-child(2) {
    animation-delay: 0.15s;
  }
  .dots i:nth-child(3) {
    animation-delay: 0.3s;
  }
  .searching {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }
  @keyframes shimmer {
    from {
      background-position: 100% 0;
    }
    to {
      background-position: -150% 0;
    }
  }
  @keyframes bounce {
    0%,
    60%,
    100% {
      transform: translateY(0);
      opacity: 0.45;
    }
    30% {
      transform: translateY(-3px);
      opacity: 1;
    }
  }
  @keyframes pulse {
    0%,
    100% {
      box-shadow: 0 0 0 0 color-mix(in srgb, var(--accent) 45%, transparent);
    }
    50% {
      box-shadow: 0 0 0 4px transparent;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .shimmer,
    .dots i,
    .connector.busy .lamp {
      animation: none;
    }
    .shimmer {
      color: var(--text-muted);
    }
  }
  .connector {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    align-items: center;
    gap: 0.5rem 0.75rem;
    padding: 0.75rem;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: var(--surface);
  }
  .mark {
    display: grid;
    place-items: center;
    width: 2.25rem;
    height: 2.25rem;
    border-radius: 8px;
    background: color-mix(in srgb, var(--accent) 14%, transparent);
    color: var(--accent);
  }
  .who {
    display: flex;
    flex-direction: column;
    gap: 0.125rem;
    min-width: 0;
    line-height: 1.3;
  }
  .who strong {
    overflow: hidden;
    color: var(--text-strong);
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .path {
    grid-column: 1 / -1;
    overflow: hidden;
    font-family: var(--font-mono);
    font-size: 0.75rem;
    color: var(--text-muted);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .state {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    font-size: 0.75rem;
    color: var(--text-muted);
  }
  .lamp {
    width: 0.5rem;
    height: 0.5rem;
    border-radius: 50%;
    background: #2e9e58;
  }
  .connector.busy .lamp {
    background: var(--accent);
    animation: pulse 1.2s ease-in-out infinite;
  }
  .scope {
    grid-column: 1 / -1;
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem;
  }
  .chip {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    max-width: 100%;
    padding: 0.125rem 0.5rem;
    border-radius: 999px;
    background: var(--chrome);
    font-size: 0.75rem;
    color: var(--text-muted);
  }
  .chip .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .composer {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    padding: 0.5rem;
    border: 1px solid var(--border-strong);
    border-radius: 12px;
    background: var(--surface);
  }
  .composer:focus-within {
    border-color: var(--accent);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 18%, transparent);
  }
  textarea {
    box-sizing: border-box;
    width: 100%;
    min-height: 2.6rem;
    max-height: 30vh;
    padding: 0.125rem 0.25rem;
    border: 0;
    background: none;
    color: var(--text);
    font: inherit;
    line-height: 1.5;
    resize: none;
    outline: none;
  }
  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }
  button {
    padding: 0.25rem 0.75rem;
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
  button.quiet {
    padding-inline: 0.25rem;
    border-color: transparent;
    background: none;
    font-size: 0.88em;
    color: var(--text-muted);
  }
  button.quiet:not(:disabled):hover {
    color: var(--text);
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
  button:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 1px;
  }
</style>
