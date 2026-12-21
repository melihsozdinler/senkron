/** What a tooltip says, with the shortcut set apart when the text ends in one. */
export interface TipText {
  label: string;
  keys: string | null;
}

const KEYS = /^(.*\S) \(((?:⌘|⇧|⌥|Ctrl\+|Shift\+|Alt\+)[^()]*)\)$/s;

/** Splits "Save (⌘S)" into the label and its shortcut; other text is all label. */
export function splitTip(text: string): TipText {
  const match = KEYS.exec(text.trim());
  return match ? { label: match[1], keys: match[2] } : { label: text.trim(), keys: null };
}

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** How far a tooltip stays from what it describes and from the window's edge. */
export const TIP_GAP = 6;
export const TIP_MARGIN = 4;

/**
 * Where a tooltip of `size` goes for `target`: centred under it, above when
 * there is no room below, and never beyond the edges of the window.
 */
export function placeTip(
  target: Box,
  size: { width: number; height: number },
  window: { width: number; height: number }
): { left: number; top: number } {
  const centred = target.left + target.width / 2 - size.width / 2;
  const furthest = Math.max(TIP_MARGIN, window.width - size.width - TIP_MARGIN);
  const left = Math.min(Math.max(centred, TIP_MARGIN), furthest);
  const below = target.top + target.height + TIP_GAP;
  const above = target.top - size.height - TIP_GAP;
  const top =
    below + size.height + TIP_MARGIN <= window.height || above < TIP_MARGIN ? below : above;
  return { left: Math.round(left), top: Math.round(top) };
}
