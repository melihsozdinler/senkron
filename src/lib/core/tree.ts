import { isInside, isMarkdownPath } from './paths';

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
 * hidden entries skipped, folders first.
 */
export function buildTree(root: string, paths: Iterable<string>): FileEntry[] {
  const base = root.replace(/\/+$/, '');
  const top: FileEntry[] = [];

  for (const path of paths) {
    if (path === base || !isInside(base, path) || !isMarkdownPath(path)) continue;
    const segments = path.slice(base.length + 1).split('/');
    if (segments.some((segment) => segment.startsWith('.'))) continue;

    let level = top;
    let current = base;
    segments.forEach((segment, index) => {
      current = `${current}/${segment}`;
      const isFile = index === segments.length - 1;
      let entry = level.find((e) => e.name === segment);
      if (!entry) {
        entry = isFile
          ? { name: segment, path: current, kind: 'file' }
          : { name: segment, path: current, kind: 'dir', children: [] };
        level.push(entry);
      }
      level = entry.children ?? [];
    });
  }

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
