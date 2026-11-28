import { foldCase } from './text';
import type { FileEntry } from './tree';

export interface FileItem {
  name: string;
  path: string;
  /** Path relative to the open folder, shown next to the name. */
  location: string;
}

/** Every file of the tree in display order. */
export function flattenTree(entries: FileEntry[], root: string): FileItem[] {
  const files: FileItem[] = [];
  const prefix = root.replace(/[\\/]+$/, '').length + 1;
  const walk = (list: FileEntry[]) => {
    for (const entry of list) {
      if (entry.kind === 'dir') walk(entry.children ?? []);
      else {
        const relative = entry.path.slice(prefix);
        files.push({
          name: entry.name,
          path: entry.path,
          location: relative.slice(0, Math.max(0, relative.length - entry.name.length - 1))
        });
      }
    }
  };
  walk(entries);
  return files;
}

/**
 * Scores how well `query` matches `text` when its characters appear in
 * order, not necessarily next to each other. Higher is better; null means
 * no match. Runs of adjacent characters and matches at the start of a word
 * score higher, so "wel" prefers "Welcome.md" over "new-file.md".
 */
export function fuzzyScore(query: string, text: string): number | null {
  const needle = foldCase(query).replace(/\s+/g, '');
  const haystack = foldCase(text);
  if (needle === '') return 0;

  let score = 0;
  let position = 0;
  let run = 0;
  for (const char of needle) {
    const found = haystack.indexOf(char, position);
    if (found < 0) return null;
    run = found === position && position > 0 ? run + 1 : 0;
    const wordStart = found === 0 || /[\s\-_./\\]/.test(haystack[found - 1]);
    score += 1 + run * 3 + (wordStart ? 4 : 0) - Math.min(found - position, 5) * 0.2;
    position = found + 1;
  }
  return score - haystack.length * 0.01;
}

/**
 * The files to show in the quick-open list. With no query: recently opened
 * files first, then the rest. With a query: the best matches on the name,
 * falling back to the whole relative path.
 */
export function rankFiles(files: FileItem[], query: string, recent: string[], limit = 50): FileItem[] {
  if (query.trim() === '') {
    const order = new Map(recent.map((path, index) => [path, index]));
    return files
      .map((file, index) => ({ file, rank: order.get(file.path) ?? recent.length + index }))
      .sort((a, b) => a.rank - b.rank)
      .slice(0, limit)
      .map((item) => item.file);
  }

  const scored: { file: FileItem; score: number }[] = [];
  for (const file of files) {
    const byName = fuzzyScore(query, file.name);
    const byPath = byName === null ? fuzzyScore(query, `${file.location}/${file.name}`) : null;
    const score = byName !== null ? byName + 10 : byPath;
    if (score !== null) scored.push({ file, score: score + (recent.includes(file.path) ? 2 : 0) });
  }
  return scored
    .sort((a, b) => b.score - a.score || a.file.name.localeCompare(b.file.name))
    .slice(0, limit)
    .map((item) => item.file);
}
