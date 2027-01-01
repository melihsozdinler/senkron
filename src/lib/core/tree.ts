import { dirname, isInside, isMarkdownPath } from './paths';

export interface FileEntry {
  name: string;
  path: string;
  kind: 'file' | 'dir';
  children?: FileEntry[];
}

export function compareEntries(a: FileEntry, b: FileEntry): number {
  if (a.kind !== b.kind) return a.kind === 'dir' ? -1 : 1;
  const byName = a.name.toLowerCase().localeCompare(b.name.toLowerCase());
  return byName !== 0 ? byName : a.name.localeCompare(b.name);
}

/**
 * Builds the sidebar tree for `root` from a flat list of POSIX file paths.
 * Mirrors what the Rust `list_tree` command returns: Markdown files only,
 * hidden entries skipped, folders first. `emptyFolders` are folders with
 * nothing in them, which are shown as well. `keep` chooses other files than
 * Markdown, as `list_files` does.
 */
export function buildTree(
  root: string,
  paths: Iterable<string>,
  emptyFolders: Iterable<string> = [],
  keep: (path: string) => boolean = isMarkdownPath
): FileEntry[] {
  const base = root.replace(/\/+$/, '');
  const top: FileEntry[] = [];

  const add = (path: string, kind: FileEntry['kind']) => {
    if (path === base || !isInside(base, path)) return;
    const segments = path.slice(base.length + 1).split('/');
    if (segments.some((segment) => segment.startsWith('.'))) return;

    let level = top;
    let current = base;
    segments.forEach((segment, index) => {
      current = `${current}/${segment}`;
      const isFile = kind === 'file' && index === segments.length - 1;
      let entry = level.find((e) => e.name === segment);
      if (!entry) {
        entry = isFile
          ? { name: segment, path: current, kind: 'file' }
          : { name: segment, path: current, kind: 'dir', children: [] };
        level.push(entry);
      }
      level = entry.children ?? [];
    });
  };

  for (const path of paths) if (keep(path)) add(path, 'file');
  for (const path of emptyFolders) add(path, 'dir');

  const sort = (entries: FileEntry[]): FileEntry[] => {
    entries.sort(compareEntries);
    for (const entry of entries) if (entry.children) sort(entry.children);
    return entries;
  };
  return sort(top);
}

export function countFiles(entries: FileEntry[]): number {
  return entries.reduce(
    (total, entry) => total + (entry.kind === 'file' ? 1 : countFiles(entry.children ?? [])),
    0
  );
}

/**
 * Keeps the files whose name contains `query` (ignoring case) and the
 * folders leading to them. A folder whose own name matches keeps everything
 * inside it.
 */
export function filterTree(entries: FileEntry[], query: string): FileEntry[] {
  const needle = query.trim().toLowerCase();
  if (needle === '') return entries;
  const result: FileEntry[] = [];
  for (const entry of entries) {
    const matches = entry.name.toLowerCase().includes(needle);
    if (entry.kind === 'file') {
      if (matches) result.push(entry);
    } else if (matches) {
      result.push(entry);
    } else {
      const children = filterTree(entry.children ?? [], needle);
      if (children.length > 0) result.push({ ...entry, children });
    }
  }
  return result;
}

/** Whether `entry` can be moved into `folder`: not where it already is, and not into itself. */
export function canMoveInto(entry: FileEntry, folder: string): boolean {
  if (dirname(entry.path) === folder) return false;
  return entry.kind === 'file' || !isInside(entry.path, folder);
}

/**
 * The folders `entry` can be moved into: the open folder `root` first, then
 * every folder under it in the order the tree shows them. `label` is the
 * way there from the open folder; the open folder itself has an empty one.
 */
export function moveTargets(
  entries: FileEntry[],
  root: string,
  entry: FileEntry
): { path: string; label: string }[] {
  const base = root.replace(/[\\/]+$/, '');
  const folders = [base];
  const walk = (list: FileEntry[]) => {
    for (const item of list) {
      if (item.kind !== 'dir') continue;
      folders.push(item.path);
      walk(item.children ?? []);
    }
  };
  walk(entries);
  return folders
    .filter((folder) => canMoveInto(entry, folder))
    .map((path) => ({ path, label: path.slice(base.length + 1) }));
}

/** Keeps the files `keep` says yes to, and the folders that still hold one. */
export function keepFiles(entries: FileEntry[], keep: (path: string) => boolean): FileEntry[] {
  const result: FileEntry[] = [];
  for (const entry of entries) {
    if (entry.kind === 'file') {
      if (keep(entry.path)) result.push(entry);
    } else {
      const children = keepFiles(entry.children ?? [], keep);
      if (children.length > 0) result.push({ ...entry, children });
    }
  }
  return result;
}
