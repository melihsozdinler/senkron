/**
 * Compares two texts line by line. Everything here is plain data, so the
 * comparison view only has to draw what these functions return.
 */

export type DiffKind = 'same' | 'removed' | 'added';

/** One step of turning sequence `a` into `b`; `a` and `b` index the item it concerns. */
export interface DiffOp {
  kind: DiffKind;
  a: number;
  b: number;
}

/**
 * The shortest list of removals and additions that turns `a` into `b`
 * (Myers' algorithm). Removals come before the additions that replace them.
 */
export function diffSequence<T>(a: readonly T[], b: readonly T[]): DiffOp[] {
  // What both ends have in common needs no searching.
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--;
    endB--;
  }

  const ops: DiffOp[] = [];
  for (let i = 0; i < start; i++) ops.push({ kind: 'same', a: i, b: i });
  for (const op of diffMiddle(a.slice(start, endA), b.slice(start, endB))) {
    ops.push({ kind: op.kind, a: op.a + start, b: op.b + start });
  }
  for (let i = endA, j = endB; i < a.length; i++, j++) ops.push({ kind: 'same', a: i, b: j });
  return ops;
}

/**
 * How many edits the search follows before giving up. Its memory grows with
 * the square of this (about 64 MB at the limit), and texts that far apart
 * have little worth showing side by side anyway.
 */
export const MAX_DISTANCE = 4000;

function diffMiddle<T>(a: readonly T[], b: readonly T[]): DiffOp[] {
  const n = a.length;
  const m = b.length;
  if (n === 0) return b.map((_, j) => ({ kind: 'added', a: 0, b: j }));
  if (m === 0) return a.map((_, i) => ({ kind: 'removed', a: i, b: 0 }));

  // furthest[k + offset] is the furthest x reached on diagonal k (x - y = k).
  const offset = n + m;
  const furthest = new Int32Array(2 * offset + 2);
  // history[d] is what the diagonals -d..d held before round d; that is all the walk back needs.
  const history: Int32Array[] = [];
  const limit = Math.min(n + m, MAX_DISTANCE);
  let distance = 0;
  let found = false;
  search: for (; distance <= limit; distance++) {
    const before = furthest.slice(offset - distance, offset + distance + 1);
    history.push(before);
    for (let k = -distance; k <= distance; k += 2) {
      const down =
        k === -distance || (k !== distance && before[k - 1 + distance] < before[k + 1 + distance]);
      let x = down ? before[k + 1 + distance] : before[k - 1 + distance] + 1;
      let y = x - k;
      while (x < n && y < m && a[x] === b[y]) {
        x++;
        y++;
      }
      furthest[k + offset] = x;
      if (x >= n && y >= m) {
        found = true;
        break search;
      }
    }
  }
  // Too different to be worth lining up: everything went, everything is new.
  if (!found) {
    return [
      ...a.map((_, i): DiffOp => ({ kind: 'removed', a: i, b: 0 })),
      ...b.map((_, j): DiffOp => ({ kind: 'added', a: n, b: j }))
    ];
  }

  // Walk back from the end, one edit at a time.
  const reversed: DiffOp[] = [];
  let x = n;
  let y = m;
  for (let d = distance; d > 0; d--) {
    const before = history[d];
    const k = x - y;
    const down = k === -d || (k !== d && before[k - 1 + d] < before[k + 1 + d]);
    const previousK = down ? k + 1 : k - 1;
    const previousX = before[previousK + d];
    const previousY = previousX - previousK;
    while (x > (down ? previousX : previousX + 1)) {
      x--;
      y--;
      reversed.push({ kind: 'same', a: x, b: y });
    }
    if (down) reversed.push({ kind: 'added', a: previousX, b: previousY });
    else reversed.push({ kind: 'removed', a: previousX, b: previousY });
    x = previousX;
    y = previousY;
  }
  // Nothing is left: the common start was cut off before the search.
  return groupEdits(reversed.reverse());
}

/** Within each run of edits, puts every removal before the additions. */
function groupEdits(ops: DiffOp[]): DiffOp[] {
  const result: DiffOp[] = [];
  let added: DiffOp[] = [];
  for (const op of ops) {
    if (op.kind === 'removed') result.push(op);
    else if (op.kind === 'added') added.push(op);
    else {
      for (const item of added) result.push(item);
      result.push(op);
      added = [];
    }
  }
  for (const item of added) result.push(item);
  return result;
}

/** A piece of a line; `changed` marks what the other side does not have. */
export interface DiffPart {
  text: string;
  changed: boolean;
}

export interface DiffLine {
  kind: DiffKind;
  /** Line numbers, from 1, on the side the line exists on. */
  left: number | null;
  right: number | null;
  text: string;
  /** For a line that replaced another: the text split into kept and changed pieces. */
  parts?: DiffPart[];
}

/** The lines of a text; a final line break does not start another line. */
export function splitLines(text: string): string[] {
  if (text === '') return [];
  const lines = text.split(/\r?\n/);
  if (lines[lines.length - 1] === '') lines.pop();
  return lines;
}

const TOKEN = /[\p{L}\p{N}_]+|\s+|[^\p{L}\p{N}_\s]/gu;

/** Splits two versions of a line into the pieces they share and the pieces only one has. */
export function diffWords(left: string, right: string): { left: DiffPart[]; right: DiffPart[] } {
  const a = left.match(TOKEN) ?? [];
  const b = right.match(TOKEN) ?? [];
  const parts = { left: [] as DiffPart[], right: [] as DiffPart[] };
  const push = (side: DiffPart[], text: string, changed: boolean) => {
    const last = side[side.length - 1];
    if (last && last.changed === changed) last.text += text;
    else side.push({ text, changed });
  };
  for (const op of diffSequence(a, b)) {
    if (op.kind !== 'added') push(parts.left, a[op.a], op.kind === 'removed');
    if (op.kind !== 'removed') push(parts.right, b[op.b], op.kind === 'added');
  }
  return parts;
}

/** Lines that share less than this much of their text are shown as wholly different. */
const MIN_SHARED = 0.3;

function sharedShare(parts: DiffPart[]): number {
  let shared = 0;
  let total = 0;
  for (const part of parts) {
    const size = part.text.trim().length;
    total += size;
    if (!part.changed) shared += size;
  }
  return total === 0 ? 0 : shared / total;
}

/** Compares two texts; `left` is the older or other version, `right` the current one. */
export function diffLines(left: string, right: string): DiffLine[] {
  const a = splitLines(left);
  const b = splitLines(right);
  const lines: DiffLine[] = diffSequence(a, b).map((op) =>
    op.kind === 'same'
      ? { kind: 'same', left: op.a + 1, right: op.b + 1, text: b[op.b] }
      : op.kind === 'removed'
        ? { kind: 'removed', left: op.a + 1, right: null, text: a[op.a] }
        : { kind: 'added', left: null, right: op.b + 1, text: b[op.b] }
  );

  // Where as many lines were added as removed, each pair is one edited line.
  for (let i = 0; i < lines.length;) {
    let removed = i;
    while (removed < lines.length && lines[removed].kind === 'removed') removed++;
    let added = removed;
    while (added < lines.length && lines[added].kind === 'added') added++;
    const count = removed - i;
    if (count > 0 && added - removed === count) {
      for (let pair = 0; pair < count; pair++) {
        const before = lines[i + pair];
        const after = lines[removed + pair];
        const parts = diffWords(before.text, after.text);
        if (sharedShare(parts.left) < MIN_SHARED || sharedShare(parts.right) < MIN_SHARED) continue;
        before.parts = parts.left;
        after.parts = parts.right;
      }
    }
    i = Math.max(added, i + 1);
  }
  return lines;
}

export interface DiffStats {
  added: number;
  removed: number;
}

export function diffStats(lines: readonly DiffLine[]): DiffStats {
  const stats = { added: 0, removed: 0 };
  for (const line of lines) if (line.kind !== 'same') stats[line.kind]++;
  return stats;
}

/** Compares two lists of blocks (such as paragraphs); a block is the same only when identical. */
export function diffBlocks(left: readonly string[], right: readonly string[]): DiffLine[] {
  return diffSequence(left, right).map((op) =>
    op.kind === 'same'
      ? { kind: 'same', left: op.a + 1, right: op.b + 1, text: right[op.b] }
      : op.kind === 'removed'
        ? { kind: 'removed', left: op.a + 1, right: null, text: left[op.a] }
        : { kind: 'added', left: null, right: op.b + 1, text: right[op.b] }
  );
}

/** One row of the side-by-side view: the old line, the new line, or both. */
export interface DiffRow {
  left: DiffLine | null;
  right: DiffLine | null;
  changed: boolean;
}

/** Lays the lines out in two columns, each removed line beside the line that replaced it. */
export function pairRows(lines: readonly DiffLine[]): DiffRow[] {
  const rows: DiffRow[] = [];
  for (let i = 0; i < lines.length;) {
    if (lines[i].kind === 'same') {
      rows.push({ left: lines[i], right: lines[i], changed: false });
      i++;
      continue;
    }
    let removed = i;
    while (removed < lines.length && lines[removed].kind === 'removed') removed++;
    let added = removed;
    while (added < lines.length && lines[added].kind === 'added') added++;
    for (let pair = 0; pair < Math.max(removed - i, added - removed); pair++) {
      rows.push({
        left: i + pair < removed ? lines[i + pair] : null,
        right: removed + pair < added ? lines[removed + pair] : null,
        changed: true
      });
    }
    i = added;
  }
  return rows;
}

/** A stretch of the comparison: items to show, or unchanged items left out. */
export type Section<T> = { kind: 'items'; items: T[] } | { kind: 'gap'; count: number };

/**
 * Keeps every changed item with `context` unchanged items around it and
 * replaces the rest with gaps. Without any change there are no sections at all.
 */
export function collapse<T>(
  items: readonly T[],
  isChanged: (item: T) => boolean,
  context = 3
): Section<T>[] {
  const keep = new Array<boolean>(items.length).fill(false);
  items.forEach((item, index) => {
    if (!isChanged(item)) return;
    const from = Math.max(0, index - context);
    const to = Math.min(items.length - 1, index + context);
    for (let i = from; i <= to; i++) keep[i] = true;
  });
  if (!keep.includes(true)) return [];

  const sections: Section<T>[] = [];
  for (let i = 0; i < items.length;) {
    let end = i;
    while (end < items.length && keep[end] === keep[i]) end++;
    // Hiding a single item saves nothing: the gap takes a line itself.
    if (keep[i] || end - i === 1) {
      const last = sections[sections.length - 1];
      if (last?.kind === 'items') for (let at = i; at < end; at++) last.items.push(items[at]);
      else sections.push({ kind: 'items', items: items.slice(i, end) });
    } else {
      sections.push({ kind: 'gap', count: end - i });
    }
    i = end;
  }
  return sections;
}

export const lineSections = (lines: readonly DiffLine[], context?: number) =>
  collapse(lines, (line) => line.kind !== 'same', context);

export const rowSections = (rows: readonly DiffRow[], context?: number) =>
  collapse(rows, (row) => row.changed, context);
