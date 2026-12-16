<script lang="ts">
  import { shortcutLabel } from '$lib/core/shortcuts';
  import { TOUR_STEPS, tourStep } from '$lib/core/tour';
  import { t } from '$lib/state/i18n.svelte';
  import Icon from './Icon.svelte';

  interface Props {
    mac: boolean;
    /** Leaving the tour in any way: finished, skipped or dismissed. */
    onclose: () => void;
  }

  let { mac, onclose }: Props = $props();

  let index = $state(0);
  let dialog: HTMLDivElement;
  let forward: HTMLButtonElement;

  const step = $derived(TOUR_STEPS[index]);
  const last = $derived(index === TOUR_STEPS.length - 1);
  const text = $derived(
    step.shortcut ? t(step.text, { shortcut: shortcutLabel(step.shortcut, mac) }) : t(step.text)
  );

  $effect(() => {
    forward.focus();
  });

  /**
   * Keeps the keyboard in the tour. At launch the page moves the focus to its
   * body right after the tour opened; Tab must not wander behind it either.
   */
  function onfocusout(event: FocusEvent) {
    if (event.relatedTarget instanceof Node && dialog.contains(event.relatedTarget)) return;
    queueMicrotask(() => {
      if (dialog?.isConnected && !dialog.contains(document.activeElement)) forward.focus();
    });
  }

  function move(by: number) {
    index = tourStep(index, by);
  }

  function next() {
    if (last) onclose();
    else move(1);
  }

  function onkeydown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.preventDefault();
      onclose();
      return;
    }
    // The arrows follow the direction the text is read in.
    const rtl = getComputedStyle(dialog).direction === 'rtl';
    const steps: Record<string, number> = { ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1 };
    if (!(event.key in steps)) return;
    event.preventDefault();
    move(steps[event.key]);
  }
</script>

<div class="backdrop">
  <div
    class="dialog"
    role="dialog"
    tabindex="-1"
    aria-modal="true"
    aria-label={t('tour.title')}
    bind:this={dialog}
    {onkeydown}
    {onfocusout}
  >
    <div class="step" aria-live="polite">
      <div class="icon"><Icon name={step.icon} size={28} /></div>
      <h2>{t(step.title)}</h2>
      <p>{text}</p>
    </div>

    <div class="progress">
      <span class="dots" aria-hidden="true">
        {#each TOUR_STEPS as item, at (item.id)}
          <span class="dot" class:current={at === index}></span>
        {/each}
      </span>
      <span class="count">{t('tour.step', { n: index + 1, total: TOUR_STEPS.length })}</span>
    </div>

    <div class="buttons">
      {#if !last}
        <button type="button" class="quiet" onclick={onclose}>{t('tour.skip')}</button>
      {/if}
      <span class="gap"></span>
      {#if index > 0}
        <button type="button" onclick={() => move(-1)}>{t('tour.back')}</button>
      {/if}
      <button type="button" class="primary" bind:this={forward} onclick={next}>
        {last ? t('tour.done') : t('tour.next')}
      </button>
    </div>
  </div>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 60;
    display: grid;
    place-items: center;
    padding: 1rem;
    background: rgb(0 0 0 / 28%);
  }
  .dialog {
    width: min(27rem, 100%);
    padding: 1.75rem 1.5rem 1.25rem;
    border: 1px solid var(--border-strong);
    border-radius: 14px;
    background: var(--surface);
    color: var(--text);
    box-shadow: 0 20px 60px rgb(0 0 0 / 26%);
  }
  .dialog:focus-visible {
    outline: none;
  }
  .step {
    min-height: 12.5rem;
  }
  .icon {
    display: grid;
    place-items: center;
    width: 3.25rem;
    height: 3.25rem;
    border-radius: 12px;
    background: color-mix(in srgb, var(--accent) 14%, transparent);
    color: var(--accent);
  }
  h2 {
    margin: 1rem 0 0.5rem;
    font-size: 1.2rem;
    letter-spacing: -0.01em;
    color: var(--text-strong);
  }
  p {
    margin: 0;
    line-height: 1.55;
  }
  .progress {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    margin-top: 1rem;
    font-size: 0.8rem;
    color: var(--text-muted);
  }
  .dots {
    display: flex;
    gap: 0.35rem;
  }
  .dot {
    width: 0.4rem;
    height: 0.4rem;
    border-radius: 50%;
    background: var(--border-strong);
  }
  .dot.current {
    background: var(--accent);
  }
  .buttons {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin-top: 1.1rem;
  }
  .gap {
    flex: 1;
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
  button:hover {
    background: var(--hover);
  }
  button:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
  .quiet {
    padding-inline: 0.4rem;
    border-color: transparent;
    background: none;
    color: var(--text-muted);
  }
  .primary {
    border-color: var(--accent);
    background: var(--accent);
    color: var(--on-accent);
  }
  .primary:hover {
    background: var(--accent);
    filter: brightness(1.08);
  }
</style>
