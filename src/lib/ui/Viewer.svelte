<script lang="ts">
  import { fileType, previewText, type Place } from '$lib/core/media';
  import { basename } from '$lib/core/paths';
  import { t } from '$lib/state/i18n.svelte';
  import Icon from './Icon.svelte';

  interface Props {
    /** The file on show. */
    path: string;
    /** Where the window can load it from. */
    url: string;
    /** Where it is among the files of the list; null when it is not one of them. */
    place: Place | null;
    readText: (path: string) => Promise<string>;
    /** Goes to the file before or after this one. */
    onopen: (path: string) => void;
    onreveal: () => void;
    onclose: () => void;
  }

  let { path, url, place, readText, onopen, onreveal, onclose }: Props = $props();

  const type = $derived(fileType(path));
  /** The picture shown at its actual size, and the file that could not be drawn or played. */
  let actual = $state<string | null>(null);
  let failed = $state<string | null>(null);
  /** The text that was read, with the file it belongs to. */
  let read = $state<{ path: string; text: string; cut: boolean } | null>(null);

  $effect(() => {
    const wanted = path;
    if (type !== 'text') return;
    readText(wanted).then(
      (text) => {
        if (wanted === path) read = { path: wanted, ...previewText(text) };
      },
      () => {
        if (wanted === path) failed = wanted;
      }
    );
  });

  const text = $derived(read?.path === path ? read : null);
  const broken = $derived(failed === path);

  function onkeydown(event: KeyboardEvent) {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
    const target = event.target;
    // Keys pressed in a field, a player, a menu or a dialog are meant for those.
    if (
      target instanceof Element &&
      target.closest('input, textarea, select, video, audio, [contenteditable], [role="menu"], [role="dialog"]')
    ) {
      return;
    }
    const go = { ArrowLeft: place?.previous, ArrowRight: place?.next }[event.key];
    if (event.key === 'Escape') onclose();
    else if (go != null) onopen(go);
    else return;
    event.preventDefault();
  }
</script>

<svelte:window {onkeydown} />

<section class="viewer" aria-label={basename(path)} data-testid="viewer" data-type={type}>
  <header>
    <h2 title={path}>{basename(path)}</h2>
    {#if place}
      <span class="place" data-testid="viewer-place">{place.index} / {place.count}</span>
    {/if}
    <span class="spacer"></span>
    {#if place}
      <button
        type="button"
        class="previous"
        aria-label={t('viewer.previous')}
        title={t('viewer.previous')}
        disabled={place.previous === null}
        onclick={() => place.previous !== null && onopen(place.previous)}
      >
        <Icon name="chevron" size={16} />
      </button>
      <button
        type="button"
        class="next"
        aria-label={t('viewer.next')}
        title={t('viewer.next')}
        disabled={place.next === null}
        onclick={() => place.next !== null && onopen(place.next)}
      >
        <Icon name="chevron" size={16} />
      </button>
    {/if}
    {#if type === 'image' && !broken}
      <button
        type="button"
        aria-label={t('viewer.actual')}
        title={t('viewer.actual')}
        aria-pressed={actual === path}
        onclick={() => (actual = actual === path ? null : path)}
      >
        <Icon name="fit" size={16} />
      </button>
    {/if}
    <button type="button" aria-label={t('viewer.reveal')} title={t('viewer.reveal')} onclick={onreveal}>
      <Icon name="folder" size={16} />
    </button>
    <button type="button" aria-label={t('viewer.close')} title={t('viewer.close')} onclick={onclose}>
      <Icon name="close" size={16} />
    </button>
  </header>

  <div class="stage" class:actual={actual === path} class:text={text !== null}>
    {#if broken}
      <p class="message">{t('viewer.failed')}</p>
    {:else if type === 'image'}
      {#key path}
        <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
        <img
          src={url}
          alt={basename(path)}
          draggable="false"
          onclick={() => (actual = actual === path ? null : path)}
          onerror={() => (failed = path)}
        />
      {/key}
    {:else if type === 'video'}
      {#key path}
        <!-- svelte-ignore a11y_media_has_caption -->
        <video src={url} controls preload="metadata" onerror={() => (failed = path)}></video>
      {/key}
    {:else if type === 'audio'}
      {#key path}
        <div class="sound">
          <Icon name="audio" size={48} />
          <audio src={url} controls preload="metadata" onerror={() => (failed = path)}></audio>
        </div>
      {/key}
    {:else if type === 'text'}
      {#if text}
        <div class="page">
          <!-- Focusable, so that a long text can be scrolled from the keyboard. -->
          <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
          <pre tabindex="0">{text.text}</pre>
          {#if text.cut}<p class="message">{t('viewer.truncated')}</p>{/if}
        </div>
      {/if}
    {:else}
      <p class="message">{t('viewer.noPreview')}</p>
    {/if}
  </div>
</section>

<style>
  .viewer {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    background: var(--surface);
  }
  header {
    flex: none;
    display: flex;
    align-items: center;
    gap: 0.25rem;
    min-height: 2.5rem;
    padding: 0 0.5rem 0 1rem;
    border-bottom: 1px solid var(--border);
    background: var(--chrome);
  }
  h2 {
    min-width: 0;
    margin: 0;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    font-size: 0.9rem;
    font-weight: 600;
    color: var(--text-strong);
  }
  .place {
    flex: none;
    margin-inline-start: 0.5rem;
    color: var(--text-muted);
    font-size: 0.78rem;
    font-variant-numeric: tabular-nums;
  }
  .spacer {
    flex: 1;
  }
  button {
    flex: none;
    display: grid;
    place-items: center;
    width: 2rem;
    height: 2rem;
    padding: 0;
    border: 0;
    border-radius: 6px;
    background: none;
    color: var(--text-muted);
    cursor: pointer;
  }
  button:hover:not(:disabled),
  button[aria-pressed='true'] {
    background: var(--hover);
    color: var(--text);
  }
  button:disabled {
    opacity: 0.4;
    cursor: default;
  }
  button:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: -2px;
  }
  .previous :global(svg),
  :global([dir='rtl']) .next :global(svg) {
    transform: scaleX(-1);
  }
  :global([dir='rtl']) .previous :global(svg) {
    transform: none;
  }
  .stage {
    flex: 1;
    min-height: 0;
    display: grid;
    place-items: center;
    overflow: auto;
    padding: 1rem;
    box-sizing: border-box;
  }
  img,
  video {
    max-width: 100%;
    max-height: 100%;
    min-width: 0;
    min-height: 0;
    object-fit: contain;
    border-radius: 4px;
  }
  img {
    cursor: zoom-in;
    user-select: none;
  }
  /* At its actual size a picture may be larger than the window, which then scrolls. */
  .actual img {
    max-width: none;
    max-height: none;
    cursor: zoom-out;
  }
  video {
    width: 100%;
    height: 100%;
    background: #000;
  }
  .sound {
    display: grid;
    justify-items: center;
    gap: 1.5rem;
    width: min(100%, 32rem);
    color: var(--text-muted);
  }
  audio {
    width: 100%;
  }
  .stage.text {
    place-items: stretch;
    padding: 0;
  }
  .page {
    min-width: 0;
  }
  pre {
    margin: 0;
    padding: 1rem 1.5rem;
    color: var(--text);
    font-family: ui-monospace, 'SF Mono', Menlo, Consolas, monospace;
    font-size: 0.85rem;
    line-height: 1.5;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    outline: none;
    user-select: text;
  }
  .message {
    margin: 1rem;
    color: var(--text-muted);
    text-align: center;
  }
</style>
