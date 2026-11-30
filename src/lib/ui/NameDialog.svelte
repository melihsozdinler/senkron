<script lang="ts">
  import { untrack } from 'svelte';
  import { t } from '$lib/state/i18n.svelte';

  interface Props {
    title: string;
    /** The label of the field, also shown as its placeholder. */
    label: string;
    /** The name to start from, as when renaming. */
    value?: string;
    /** What the button says; "Create" unless told otherwise. */
    action?: string;
    isValid: (name: string) => boolean;
    onsubmit: (name: string) => void;
    onclose: () => void;
  }

  let { title, label, value = '', action, isValid, onsubmit, onclose }: Props = $props();

  // The dialog is made anew for every name, so the first value is the only one.
  let name = $state(untrack(() => value));
  let input: HTMLInputElement;
  const valid = $derived(isValid(name));

  $effect(() => {
    input.focus();
    // Typing replaces the name and leaves the extension.
    const dot = untrack(() => value).lastIndexOf('.');
    if (dot > 0) input.setSelectionRange(0, dot);
    else input.select();
  });

  function submit(event: SubmitEvent) {
    event.preventDefault();
    if (!valid) return;
    // The owner may still need what it opened the dialog for.
    onsubmit(name);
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
    aria-label={title}
    onclick={(event) => event.stopPropagation()}
    {onkeydown}
  >
    <h2>{title}</h2>
    <form class="row" onsubmit={submit}>
      <input
        type="text"
        aria-label={label}
        placeholder={label}
        autocomplete="off"
        spellcheck="false"
        bind:value={name}
        bind:this={input}
      />
      <button type="submit" disabled={!valid}>{action ?? t('workspace.create')}</button>
    </form>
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
  .row {
    display: flex;
    gap: 0.5rem;
  }
  input {
    flex: 1;
    min-width: 0;
    padding: 0.45rem 0.6rem;
    border: 1px solid var(--border-strong);
    border-radius: 8px;
    background: var(--surface);
    color: var(--text);
    font: inherit;
  }
  input:focus-visible,
  button:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 1px;
  }
  button {
    padding: 0.45rem 1rem;
    border: 1px solid var(--border-strong);
    border-radius: 8px;
    background: var(--surface);
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
  button:disabled {
    opacity: 0.45;
    cursor: default;
  }
</style>
