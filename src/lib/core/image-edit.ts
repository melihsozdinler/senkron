/** Arithmetic and naming for the image tools. No canvas here; that is in the UI layer. */

import { resolveImageSource } from './images';

export interface Size {
  width: number;
  height: number;
}

export interface Rect extends Size {
  x: number;
  y: number;
}

export type ImageFormat = 'png' | 'jpeg' | 'webp';

export const IMAGE_FORMATS: readonly ImageFormat[] = ['png', 'jpeg', 'webp'];

/** The longest side an edited image may have; browsers refuse larger canvases. */
export const MAX_SIDE = 16384;

export const DEFAULT_QUALITY = 0.85;

/** The part of the crop frame being dragged: the whole frame, an edge or a corner. */
export type CropHandle = 'move' | 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

export const CROP_HANDLES: readonly CropHandle[] = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];

const EXTENSIONS: Record<ImageFormat, string> = { png: 'png', jpeg: 'jpg', webp: 'webp' };
const MIME_TYPES: Record<ImageFormat, string> = {
  png: 'image/png',
  jpeg: 'image/jpeg',
  webp: 'image/webp'
};

/** Formats that would lose something the tools cannot keep: vectors and animation. */
const EDITABLE = ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'avif'];

const whole = (value: number) => (Number.isFinite(value) ? Math.round(value) : 0);
const between = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

function extension(path: string): string {
  return /\.([a-z0-9]+)$/i.exec(path)?.[1].toLowerCase() ?? '';
}

export function formatMimeType(format: ImageFormat): string {
  return MIME_TYPES[format];
}

/** Whether the tools can work on the file at `path` without losing what makes it useful. */
export function editableImage(path: string): boolean {
  return EDITABLE.includes(extension(path));
}

/** The file behind a Markdown image target when the tools can work on it, else null. */
export function editablePath(target: string, docPath: string | null): string | null {
  const source = resolveImageSource(target, docPath);
  return source.kind === 'file' && editableImage(source.path) ? source.path : null;
}

/** The format an edited copy of `path` starts out with: its own where we can write it. */
export function formatOf(path: string): ImageFormat {
  const ext = extension(path);
  if (ext === 'jpg' || ext === 'jpeg') return 'jpeg';
  return ext === 'webp' ? 'webp' : 'png';
}

/** Only these formats trade size for quality. */
export function hasQuality(format: ImageFormat): boolean {
  return format !== 'png';
}

/** A crop in whole pixels that lies inside the image and is at least one pixel each way. */
export function clampCrop(rect: Rect, natural: Size): Rect {
  const maxWidth = Math.max(1, whole(natural.width));
  const maxHeight = Math.max(1, whole(natural.height));
  const x = between(whole(rect.x), 0, maxWidth - 1);
  const y = between(whole(rect.y), 0, maxHeight - 1);
  return {
    x,
    y,
    width: between(whole(rect.width), 1, maxWidth - x),
    height: between(whole(rect.height), 1, maxHeight - y)
  };
}

export function fullCrop(natural: Size): Rect {
  return clampCrop({ x: 0, y: 0, width: natural.width, height: natural.height }, natural);
}

export function isFullCrop(crop: Rect, natural: Size): boolean {
  const full = fullCrop(natural);
  return crop.x === 0 && crop.y === 0 && crop.width === full.width && crop.height === full.height;
}

/**
 * The crop after dragging `handle` by (`dx`, `dy`) image pixels from where
 * the drag began. Moving keeps the size; an edge stops one pixel short of
 * the opposite edge rather than crossing it.
 */
export function dragCrop(
  start: Rect,
  handle: CropHandle,
  dx: number,
  dy: number,
  natural: Size
): Rect {
  const from = clampCrop(start, natural);
  const full = fullCrop(natural);
  if (handle === 'move') {
    return {
      ...from,
      x: between(from.x + whole(dx), 0, full.width - from.width),
      y: between(from.y + whole(dy), 0, full.height - from.height)
    };
  }
  let left = from.x;
  let top = from.y;
  let right = from.x + from.width;
  let bottom = from.y + from.height;
  if (handle.includes('w')) left = between(left + whole(dx), 0, right - 1);
  if (handle.includes('e')) right = between(right + whole(dx), left + 1, full.width);
  if (handle.includes('n')) top = between(top + whole(dy), 0, bottom - 1);
  if (handle.includes('s')) bottom = between(bottom + whole(dy), top + 1, full.height);
  return { x: left, y: top, width: right - left, height: bottom - top };
}

function side(value: number): number {
  return between(whole(value), 1, MAX_SIDE);
}

/** Shrinks a size that is too long for a canvas, keeping its proportions. */
function fit(size: Size): Size {
  const longest = Math.max(size.width, size.height);
  if (longest <= MAX_SIDE) return { width: side(size.width), height: side(size.height) };
  const factor = MAX_SIDE / longest;
  return { width: side(size.width * factor), height: side(size.height * factor) };
}

/** The output size for a crop scaled by `factor` (1 keeps every pixel). */
export function scaleBy(crop: Size, factor: number): Size {
  const by = Number.isFinite(factor) && factor > 0 ? factor : 1;
  return fit({ width: crop.width * by, height: crop.height * by });
}

/** The output size after the crop changed: scaled the way it was before. */
export function followCrop(size: Size, before: Size, after: Size): Size {
  return fit({
    width: (after.width * size.width) / before.width,
    height: (after.height * size.height) / before.height
  });
}

/**
 * The output size after typing a new width or height. With `keepRatio` the
 * other side follows the proportions of the crop; without it, it stays.
 */
export function scaleSize(
  crop: Size,
  current: Size,
  typed: { width: number } | { height: number },
  keepRatio: boolean
): Size {
  if ('width' in typed) {
    const width = side(typed.width);
    if (!keepRatio) return { width, height: side(current.height) };
    return fit({ width, height: (width * crop.height) / crop.width });
  }
  const height = side(typed.height);
  if (!keepRatio) return { width: side(current.width), height };
  return fit({ width: (height * crop.width) / crop.height, height });
}

/** The file name for an edited copy: the same name with the extension of its format. */
export function editedName(original: string, format: ImageFormat): string {
  const stem = original.replace(/\.[a-z0-9]{1,5}$/i, '') || 'image';
  return `${stem}.${EXTENSIONS[format]}`;
}

function encodeName(name: string): string {
  // Brackets would end the Markdown link early.
  return encodeURIComponent(name).replace(/\(/g, '%28').replace(/\)/g, '%29');
}

/**
 * The target of a Markdown image pointed at `savedName` in the same folder.
 * The folder part and any `<...>` wrapping stay as they were written.
 */
export function retarget(target: string, savedName: string): string {
  const trimmed = target.trim();
  const wrapped = trimmed.startsWith('<') && trimmed.endsWith('>');
  const inner = wrapped ? trimmed.slice(1, -1).trim() : trimmed;
  const cut = Math.max(inner.lastIndexOf('/'), inner.lastIndexOf('\\')) + 1;
  const next = inner.slice(0, cut) + encodeName(savedName);
  return wrapped ? `<${next}>` : next;
}

const UNITS = ['byte', 'kilobyte', 'megabyte', 'gigabyte'] as const;

/** A file size the way the reader's language writes it, such as "240 kB". */
export function formatBytes(bytes: number, language: string): string {
  let value = Math.max(0, bytes);
  let unit = 0;
  while (value >= 1000 && unit < UNITS.length - 1) {
    value /= 1000;
    unit += 1;
  }
  const options: Intl.NumberFormatOptions = {
    style: 'unit',
    unit: UNITS[unit],
    unitDisplay: unit === 0 ? 'long' : 'short',
    maximumFractionDigits: unit === 0 || value >= 100 ? 0 : 1
  };
  try {
    return new Intl.NumberFormat(language, options).format(value);
  } catch {
    return new Intl.NumberFormat('en', options).format(value);
  }
}
