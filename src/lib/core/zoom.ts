/** The scales the interface can be shown at; 1 is the actual size. */
export const ZOOM_LEVELS = [0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3] as const;

export const DEFAULT_ZOOM = 1;
const MIN_ZOOM = ZOOM_LEVELS[0];
const MAX_ZOOM = ZOOM_LEVELS[ZOOM_LEVELS.length - 1];
/** Scales this close together count as the same step. */
const TOLERANCE = 0.005;

/** The sizes offered for the interface around the document. */
export const UI_SCALES = [0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2] as const;
export const MAX_DOCUMENT_ZOOMS = 200;

/**
 * Remembers the scale a document was last read at. The actual size is the
 * default, so it is not stored; the oldest entries go beyond the limit.
 */
export function rememberZoom(
  zooms: Record<string, number>,
  path: string,
  zoom: number,
  max = MAX_DOCUMENT_ZOOMS
): Record<string, number> {
  const rest = Object.entries(zooms).filter(([key]) => key !== path);
  if (zoom === DEFAULT_ZOOM) return Object.fromEntries(rest);
  return Object.fromEntries([...rest.slice(-(max - 1)), [path, zoom]]);
}

/** A usable scale from any stored or typed value. */
export function clampZoom(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_ZOOM;
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(value * 100) / 100));
}

/** The next larger step, or the largest when there is none. */
export function zoomIn(zoom: number): number {
  return ZOOM_LEVELS.find((level) => level > zoom + TOLERANCE) ?? MAX_ZOOM;
}

/** The next smaller step, or the smallest when there is none. */
export function zoomOut(zoom: number): number {
  return [...ZOOM_LEVELS].reverse().find((level) => level < zoom - TOLERANCE) ?? MIN_ZOOM;
}

/** "125%", written the way the language writes percentages. */
export function formatZoom(zoom: number, language: string): string {
  return new Intl.NumberFormat(language, { style: 'percent', maximumFractionDigits: 0 }).format(
    zoom
  );
}

/** The steps to offer in a list, with the current scale added when it is not one of them. */
export function zoomChoices(zoom: number, steps: readonly number[] = ZOOM_LEVELS): number[] {
  const levels: number[] = [...steps];
  if (!levels.some((level) => Math.abs(level - zoom) < TOLERANCE)) levels.push(zoom);
  return levels.sort((a, b) => a - b);
}
