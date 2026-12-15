<script lang="ts">
  import { untrack } from 'svelte';

  interface Props {
    title: string;
    /** What the list is a list of. */
    label: string;
    options: { value: string; label: string }[];
    /** What the button says. */
    action: string;
    onsubmit: (value: string) => void;
    onclose: () => void;
  }

  let { title, label, options, action, onsubmit, onclose }: Props = $props();

  // The dialog is made anew for every question, so the first option is where it starts.
  let value = $state(untrack(() => options[0]?.value ?? ''));
  let select: HTMLSelectElement;

  $effect(() => select.focus());

  function submit(event: SubmitEvent) {
    event.preventDefault();
    if (options.length === 0) return;
    onsubmit(value);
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
      <select aria-label={label} bind:value bind:this={select}>
        {#each options as option (option.value)}
          <option value={option.value}>{option.label}</option>
        {/each}
      </select>
      <button type="submit" disabled={options.length === 0}>{action}</button>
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
  select {
    flex: 1;
    min-width: 0;
    padding: 0.45rem 0.6rem;
    border: 1px solid var(--border-strong);
    border-radius: 8px;
    background: var(--surface);
    color: var(--text);
    font: inherit;
  }
  select:focus-visible,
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
