<script lang="ts">
  import { tick } from 'svelte';
  import { placeTip, splitTip, type TipText } from '$lib/core/tooltip';

  /** How long the pointer rests on something before its tooltip shows. */
  const DELAY = 450;

  let shown = $state<TipText | null>(null);
  let position = $state({ left: 0, top: 0 });
  let bubble = $state<HTMLDivElement>();

  /** What the tooltip is about, and the `title` taken from it meanwhile. */
  let target: Element | null = null;
  let taken: string | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const titled = (node: EventTarget | null) =>
    node instanceof Element ? node.closest('[title]') : null;

  async function show(element: Element) {
    const text = element.getAttribute('title') ?? '';
    if (text.trim() === '' || !element.isConnected) return;
    hide();
    // The system's own tooltip must not show beside this one.
    target = element;
    taken = text;
    element.removeAttribute('title');
    shown = splitTip(text);
    await tick();
    if (!bubble || target !== element) return;
    position = placeTip(
      element.getBoundingClientRect(),
      { width: bubble.offsetWidth, height: bubble.offsetHeight },
      { width: window.innerWidth, height: window.innerHeight }
    );
  }

  function hide() {
    clearTimeout(timer);
    // The title goes back, unless it was given a new one in the meantime.
    if (target && taken !== null && !target.hasAttribute('title')) {
      target.setAttribute('title', taken);
    }
    target = null;
    taken = null;
    shown = null;
  }

  function onmouseover(event: MouseEvent) {
    if (target?.contains(event.target as Node)) return;
    const element = titled(event.target);
    hide();
    if (element) timer = setTimeout(() => void show(element), DELAY);
  }

  function onfocusin(event: FocusEvent) {
    const element = event.target instanceof Element ? event.target : null;
    // The keyboard gets the tooltip at once; a click has no need of it.
    if (element?.hasAttribute('title') && element.matches(':focus-visible')) void show(element);
  }

  function onkeydown(event: KeyboardEvent) {
    if (event.key === 'Escape') hide();
  }
</script>

<svelte:window
  {onmouseover}
  {onfocusin}
  onfocusout={hide}
  onpointerdown={hide}
  onwheel={hide}
  onblur={hide}
  {onkeydown}
/>
<svelte:document onmouseleave={hide} />

{#if shown}
  <div
    class="tip"
    role="tooltip"
    style:left="{position.left}px"
    style:top="{position.top}px"
    bind:this={bubble}
  >
    <span>{shown.label}</span>
    {#if shown.keys}<kbd>{shown.keys}</kbd>{/if}
  </div>
{/if}

<style>
  .tip {
    position: fixed;
    z-index: 100;
    display: flex;
    align-items: center;
    gap: 0.5rem;
    max-width: min(24rem, 100vw - 8px);
    padding: 0.25rem 0.5rem;
    border-radius: 6px;
    background: var(--text-strong);
    color: var(--surface);
    font-size: 0.75rem;
    line-height: 1.4;
    overflow-wrap: anywhere;
    pointer-events: none;
    box-shadow: 0 4px 12px rgb(0 0 0 / 7%);
    animation: appear 120ms ease-out;
  }
  kbd {
    flex: 0 0 auto;
    padding: 0 0.25rem;
    border-radius: 4px;
    background: color-mix(in srgb, var(--surface) 22%, transparent);
    font: inherit;
    white-space: nowrap;
  }
  @keyframes appear {
    from {
      opacity: 0;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .tip {
      animation: none;
    }
  }
</style>
