/**
 * Suggests which recent documents the user is likely to want next, from
 * nothing but their own history on this computer: how often and how lately a
 * document was opened, what they usually open after the current one, and
 * whether it belongs to the workspace they are in.
 */
import { isInside } from './paths';

export interface Visit {
  /** How many times the document was opened. */
  opens: number;
  /** When it was last opened, in milliseconds since the epoch. */
  last: number;
}

export type Visits = Record<string, Visit>;

/** For each document, how often each other document was opened right after it. */
export type Transitions = Record<string, Record<string, number>>;

export const MAX_VISITS = 100;
export const MAX_FOLLOWERS = 5;

/** Counts an opening of `path`, forgetting the documents left alone the longest. */
export function recordVisit(visits: Visits, path: string, now: number, max = MAX_VISITS): Visits {
  const updated = { ...visits, [path]: { opens: (visits[path]?.opens ?? 0) + 1, last: now } };
  const kept = Object.entries(updated)
    .sort(([, a], [, b]) => b.last - a.last)
    .slice(0, max);
  return Object.fromEntries(kept);
}

/** Notes that `to` was opened right after `from`, keeping only the commonest followers. */
export function recordTransition(transitions: Transitions, from: string, to: string): Transitions {
  if (from === to) return transitions;
  const followers = { ...transitions[from], [to]: (transitions[from]?.[to] ?? 0) + 1 };
  const kept = Object.entries(followers)
    .sort(([, a], [, b]) => b - a)
    .slice(0, MAX_FOLLOWERS);
  return { ...transitions, [from]: Object.fromEntries(kept) };
}

/** Drops whatever is known about documents that are no longer in `visits`, or about `path`. */
export function pruneTransitions(transitions: Transitions, visits: Visits): Transitions {
  const result: Transitions = {};
  for (const [from, followers] of Object.entries(transitions)) {
    if (!(from in visits)) continue;
    const kept = Object.entries(followers).filter(([to]) => to in visits);
    if (kept.length > 0) result[from] = Object.fromEntries(kept);
  }
  return result;
}

export function forgetVisit(visits: Visits, path: string): Visits {
  return Object.fromEntries(Object.entries(visits).filter(([key]) => key !== path));
}

const DAY = 24 * 60 * 60 * 1000;
/** After this long without being opened, a document counts half as much. */
const HALF_LIFE_DAYS = 7;
const FOLLOW_WEIGHT = 2;
const WORKSPACE_WEIGHT = 0.5;

export interface SuggestInput {
  visits: Visits;
  transitions: Transitions;
  /** The document being left: what usually follows it ranks higher. */
  after: string | null;
  /** A document not to suggest, such as the one that is open. */
  exclude: string | null;
  /** The open workspace: its documents rank a little higher. */
  folder: string | null;
  now: number;
  limit?: number;
}

/** How strongly `path` is suggested; higher is better. */
export function suggestionScore(path: string, input: SuggestInput): number {
  const visit = input.visits[path];
  if (!visit) return 0;
  const age = Math.max(0, input.now - visit.last) / DAY;
  const habit = Math.log2(1 + visit.opens) * 0.5 ** (age / HALF_LIFE_DAYS);

  const followers = input.after === null ? undefined : input.transitions[input.after];
  const total = Object.values(followers ?? {}).reduce((sum, count) => sum + count, 0);
  const follows = total === 0 ? 0 : (FOLLOW_WEIGHT * (followers?.[path] ?? 0)) / total;

  const nearby = input.folder !== null && isInside(input.folder, path) ? WORKSPACE_WEIGHT : 0;
  return habit + follows + nearby;
}

/** The documents most worth offering, best first. */
export function suggest(input: SuggestInput): string[] {
  return Object.keys(input.visits)
    .filter((path) => path !== input.exclude)
    .map((path) => ({ path, score: suggestionScore(path, input) }))
    .sort(
      (a, b) =>
        b.score - a.score ||
        input.visits[b.path].last - input.visits[a.path].last ||
        a.path.localeCompare(b.path)
    )
    .slice(0, input.limit ?? 3)
    .map((item) => item.path);
}
