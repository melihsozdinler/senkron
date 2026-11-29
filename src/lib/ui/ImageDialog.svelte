<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import {
    CROP_HANDLES,
    DEFAULT_QUALITY,
    clampCrop,
    dragCrop,
    followCrop,
    formatBytes,
    formatOf,
    fullCrop,
    hasQuality,
    isFullCrop,
    scaleBy,
    scaleSize,
    type CropHandle,
    type ImageFormat,
    type Rect,
    type Size
  } from '$lib/core/image-edit';
  import { formatZoom } from '$lib/core/zoom';
  import { i18n, t } from '$lib/state/i18n.svelte';
  import type { EditableImage } from '$lib/state/images';
  import type { DecodedImage, ImageCodec } from './image-codec';

  interface Props {
    image: EditableImage;
    codec: ImageCodec;
    /** How long to wait after a change before working out the new file size. */
    estimateDelay?: number;
    onsave: (bytes: Uint8Array, format: ImageFormat) => unknown;
    onclose: () => void;
  }

  let { image, codec, estimateDelay = 250, onsave, onclose }: Props = $props();

  const SCALES = [0.25, 0.5, 0.75, 1];
  const FORMAT_NAMES: Record<ImageFormat, string> = { png: 'PNG', jpeg: 'JPEG', webp: 'WebP' };

  let decoded = $state.raw<DecodedImage | null>(null);
  let formats = $state<ImageFormat[]>([]);
  let error = $state<string | null>(null);
  let crop = $state.raw<Rect>({ x: 0, y: 0, width: 1, height: 1 });
  let size = $state.raw<Size>({ width: 1, height: 1 });
  let keepRatio = $state(true);
  // svelte-ignore state_referenced_locally
  let format = $state<ImageFormat>(formatOf(image.name));
  let quality = $state(Math.round(DEFAULT_QUALITY * 100));
  /** The size in bytes of the file the current settings give, once known. */
  let resultBytes = $state<number | null>(null);
  let saving = $state(false);
  let closed = false;

  let dialog: HTMLDivElement;
  let stage = $state<HTMLDivElement>();
  let drag: { handle: CropHandle; crop: Rect; size: Size; x: number; y: number; sx: number; sy: number } | null =
    null;

  const ready = $derived(decoded !== null && formats.includes(format));
  const percent = (part: number, whole: number) => `${(part / whole) * 100}%`;
  const frame = $derived(
    decoded
      ? `left:${percent(crop.x, decoded.width)};top:${percent(crop.y, decoded.height)};` +
          `width:${percent(crop.width, decoded.width)};height:${percent(crop.height, decoded.height)}`
      : ''
  );

  onMount(async () => {
    dialog.focus();
    try {
      const available = await codec.formats();
      const opened = await codec.decode(image.bytes, image.mimeType);
      if (closed) return opened.close();
      formats = available;
      if (!available.includes(format)) format = available[0] ?? 'png';
      decoded = opened;
      crop = fullCrop(opened);
      size = scaleBy(crop, 1);
    } catch {
      error = t('image.cannotOpen');
    }
  });

  onDestroy(() => {
    closed = true;
    decoded?.close();
  });

  // Work out the new file size a moment after the last change.
  $effect(() => {
    const source = decoded;
    const settings = { crop, size, format, quality: quality / 100 };
    resultBytes = null;
    if (!source || !formats.includes(format)) return;
    let current = true;
    const timer = setTimeout(async () => {
      try {
        const bytes = await codec.encode(
          source,
          settings.crop,
          settings.size,
          settings.format,
          settings.quality
        );
        if (current) resultBytes = bytes.length;
      } catch {
        // Saving reports it; the size simply stays unknown.
      }
    }, estimateDelay);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  });

  function setCrop(next: Rect, from: { crop: Rect; size: Size } = { crop, size }) {
    if (!decoded) return;
    crop = clampCrop(next, decoded);
    size = followCrop(from.size, from.crop, crop);
  }

  const field = (event: Event) => event.currentTarget as HTMLInputElement;

  // A typed number that is out of range leaves the value as it was, so the
  // field is put right by hand: nothing changed for Svelte to redraw.
  function typeCrop(event: Event, side: keyof Rect) {
    setCrop({ ...crop, [side]: Number(field(event).value) });
    field(event).value = String(crop[side]);
  }

  function typeSize(event: Event, side: keyof Size) {
    const value = Number(field(event).value);
    size = scaleSize(crop, size, side === 'width' ? { width: value } : { height: value }, keepRatio);
    field(event).value = String(size[side]);
  }

  function toggleRatio() {
    keepRatio = !keepRatio;
    if (keepRatio) size = scaleSize(crop, size, { width: size.width }, true);
  }

  function grab(event: PointerEvent, handle: CropHandle) {
    if (!decoded || !stage || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const box = stage.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) return;
    drag = {
      handle,
      crop,
      size,
      x: event.clientX,
      y: event.clientY,
      sx: decoded.width / box.width,
      sy: decoded.height / box.height
    };
  }

  function onpointermove(event: PointerEvent) {
    if (!drag || !decoded) return;
    const dx = (event.clientX - drag.x) * drag.sx;
    const dy = (event.clientY - drag.y) * drag.sy;
    setCrop(dragCrop(drag.crop, drag.handle, dx, dy, decoded), drag);
  }

  function release() {
    drag = null;
  }

  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (!decoded || !ready || saving) return;
    saving = true;
    error = null;
    try {
      const bytes = await codec.encode(decoded, crop, size, format, quality / 100);
      await onsave(bytes, format);
    } catch {
      error = t('image.cannotWrite');
    } finally {
      saving = false;
    }
  }

  function onkeydown(event: KeyboardEvent) {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    onclose();
  }
</script>

<svelte:window {onpointermove} onpointerup={release} onpointercancel={release} />

<div class="backdrop">
  <div
    class="dialog"
    role="dialog"
    tabindex="-1"
    aria-modal="true"
    aria-label={t('image.edit')}
    bind:this={dialog}
    {onkeydown}
  >
    <h2>{t('image.edit')} <span class="name">{image.name}</span></h2>

    <form class="body" onsubmit={save}>
      <div class="preview">
        <div class="stage" bind:this={stage}>
          <img src={image.url} alt={image.name} draggable="false" />
          {#if decoded}
            <div class="shade"><div style={frame}></div></div>
            <!-- svelte-ignore a11y_no_static_element_interactions -->
            <div
              class="frame"
              data-testid="crop-frame"
              title={t('image.cropFrame')}
              style={frame}
              onpointerdown={(event) => grab(event, 'move')}
            >
              {#each CROP_HANDLES as handle (handle)}
                <span
                  class="handle {handle}"
                  data-testid="crop-{handle}"
                  onpointerdown={(event) => grab(event, handle)}
                ></span>
              {/each}
            </div>
          {/if}
        </div>
      </div>

      <div class="controls">
        <fieldset disabled={!decoded}>
          <legend>{t('image.crop')}</legend>
          <div class="grid">
            <label>
              <span>{t('image.cropLeft')}</span>
              <input
                type="number"
                min="0"
                step="1"
                value={crop.x}
                onchange={(event) => typeCrop(event, 'x')}
              />
            </label>
            <label>
              <span>{t('image.cropTop')}</span>
              <input
                type="number"
                min="0"
                step="1"
                value={crop.y}
                onchange={(event) => typeCrop(event, 'y')}
              />
            </label>
            <label>
              <span>{t('image.width')}</span>
              <input
                type="number"
                min="1"
                step="1"
                value={crop.width}
                onchange={(event) => typeCrop(event, 'width')}
              />
            </label>
            <label>
              <span>{t('image.height')}</span>
              <input
                type="number"
                min="1"
                step="1"
                value={crop.height}
                onchange={(event) => typeCrop(event, 'height')}
              />
            </label>
          </div>
          <button
            type="button"
            class="plain"
            disabled={!decoded || isFullCrop(crop, decoded)}
            onclick={() => decoded && setCrop(fullCrop(decoded))}
          >
            {t('image.cropReset')}
          </button>
        </fieldset>

        <fieldset disabled={!decoded}>
          <legend>{t('image.size')}</legend>
          <div class="grid">
            <label>
              <span>{t('image.width')}</span>
              <input
                type="number"
                min="1"
                step="1"
                value={size.width}
                onchange={(event) => typeSize(event, 'width')}
              />
            </label>
            <label>
              <span>{t('image.height')}</span>
              <input
                type="number"
                min="1"
                step="1"
                value={size.height}
                onchange={(event) => typeSize(event, 'height')}
              />
            </label>
          </div>
          <label class="check">
            <input type="checkbox" checked={keepRatio} onchange={toggleRatio} />
            <span>{t('image.keepRatio')}</span>
          </label>
          <div class="scales">
            {#each SCALES as scale (scale)}
              <button type="button" class="plain" onclick={() => (size = scaleBy(crop, scale))}>
                {formatZoom(scale, i18n.language)}
              </button>
            {/each}
          </div>
        </fieldset>

        <fieldset disabled={!decoded}>
          <legend>{t('image.format')}</legend>
          <select aria-label={t('image.format')} bind:value={format}>
            {#each formats as choice (choice)}
              <option value={choice}>{FORMAT_NAMES[choice]}</option>
            {/each}
          </select>
          {#if hasQuality(format)}
            <div class="quality">
              <span id="image-quality">{t('image.quality')}</span>
              <input
                type="range"
                min="10"
                max="100"
                step="5"
                aria-labelledby="image-quality"
                bind:value={quality}
              />
              <output>{formatZoom(quality / 100, i18n.language)}</output>
            </div>
          {/if}
        </fieldset>

        <div class="summary">
          {#if decoded}
            <p data-testid="image-original">
              {t('image.original', {
                width: decoded.width,
                height: decoded.height,
                size: formatBytes(image.bytes.length, i18n.language)
              })}
            </p>
            <p data-testid="image-result" aria-live="polite">
              {#if resultBytes === null}
                {t('image.resultPending', { width: size.width, height: size.height })}
              {:else}
                {t('image.result', {
                  width: size.width,
                  height: size.height,
                  size: formatBytes(resultBytes, i18n.language)
                })}
              {/if}
            </p>
          {/if}
          <p class="note">{t('image.keepsOriginal')}</p>
          {#if error}
            <p class="error" role="alert">{error}</p>
          {/if}
        </div>

        <div class="actions">
          <button type="button" onclick={onclose}>{t('image.cancel')}</button>
          <button type="submit" class="primary" disabled={!ready || saving}>{t('image.save')}</button>
        </div>
      </div>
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
    padding-top: 6vh;
    background: rgb(0 0 0 / 18%);
  }
  .dialog {
    width: min(54rem, 100% - 2rem);
    max-height: 88vh;
    overflow: auto;
    padding: 1rem;
    border: 1px solid var(--border-strong);
    border-radius: 12px;
    background: var(--surface);
    color: var(--text);
    box-shadow: 0 16px 48px rgb(0 0 0 / 22%);
  }
  .dialog:focus {
    outline: none;
  }
  h2 {
    margin: 0 0 0.75rem;
    font-size: 1rem;
    color: var(--text-strong);
  }
  .name {
    font-weight: 400;
    opacity: 0.7;
    unicode-bidi: plaintext;
  }
  .body {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 16rem;
    gap: 1rem;
    align-items: start;
  }
  @media (max-width: 40rem) {
    .body {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  .preview {
    display: grid;
    place-items: center;
    min-height: 8rem;
    padding: 0.75rem;
    border: 1px solid var(--border-strong);
    border-radius: 8px;
  }
  /* Image coordinates run left to right whatever the language. */
  .stage {
    position: relative;
    display: inline-block;
    direction: ltr;
    line-height: 0;
    touch-action: none;
    user-select: none;
  }
  .stage img {
    display: block;
    max-width: 100%;
    max-height: 62vh;
  }
  .frame {
    position: absolute;
    box-sizing: border-box;
    border: 1px solid #fff;
    outline: 1px dashed rgb(0 0 0 / 70%);
    outline-offset: -1px;
    cursor: move;
  }
  /* Darkens what the crop leaves out. Clipped to the image, unlike the
     frame, whose handles reach over the edge. */
  .shade {
    position: absolute;
    inset: 0;
    overflow: hidden;
    pointer-events: none;
  }
  .shade div {
    position: absolute;
    box-shadow: 0 0 0 9999px rgb(0 0 0 / 45%);
  }
  .handle {
    position: absolute;
    width: 12px;
    height: 12px;
    margin: -6px;
    border: 1px solid rgb(0 0 0 / 70%);
    border-radius: 2px;
    background: #fff;
  }
  .n,
  .s {
    left: 50%;
    cursor: ns-resize;
  }
  .e,
  .w {
    top: 50%;
    cursor: ew-resize;
  }
  .n,
  .ne,
  .nw {
    top: 0;
  }
  .s,
  .se,
  .sw {
    top: 100%;
  }
  .w,
  .nw,
  .sw {
    left: 0;
  }
  .e,
  .ne,
  .se {
    left: 100%;
  }
  .ne,
  .sw {
    cursor: nesw-resize;
  }
  .nw,
  .se {
    cursor: nwse-resize;
  }
  .controls {
    display: grid;
    gap: 0.75rem;
  }
  fieldset {
    display: grid;
    gap: 0.5rem;
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }
  legend {
    padding: 0;
    margin-bottom: 0.35rem;
    font-size: 0.8rem;
    font-weight: 600;
    color: var(--text-strong);
  }
  .grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.5rem;
  }
  label {
    display: grid;
    gap: 0.2rem;
    font-size: 0.8rem;
  }
  .check {
    display: flex;
    align-items: center;
    gap: 0.4rem;
  }
  .quality {
    display: grid;
    font-size: 0.8rem;
    grid-template-columns: auto 1fr auto;
    align-items: center;
    gap: 0.5rem;
  }
  input[type='number'],
  select {
    width: 100%;
    min-width: 0;
    box-sizing: border-box;
    padding: 0.35rem 0.5rem;
    border: 1px solid var(--border-strong);
    border-radius: 8px;
    background: var(--surface);
    color: var(--text);
    font: inherit;
  }
  .scales {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
  }
  button {
    padding: 0.4rem 0.9rem;
    border: 1px solid var(--border-strong);
    border-radius: 8px;
    background: var(--surface);
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
  button.plain {
    padding: 0.25rem 0.55rem;
    font-size: 0.8rem;
    justify-self: start;
  }
  button.primary {
    border-color: var(--accent);
    background: var(--accent);
    color: #fff;
  }
  button:disabled {
    opacity: 0.45;
    cursor: default;
  }
  input:focus-visible,
  select:focus-visible,
  button:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 1px;
  }
  .summary p {
    margin: 0 0 0.25rem;
    font-size: 0.8rem;
  }
  .note {
    opacity: 0.7;
  }
  .error {
    color: var(--danger);
  }
  .actions {
    display: flex;
    justify-content: flex-end;
    gap: 0.5rem;
  }
</style>
