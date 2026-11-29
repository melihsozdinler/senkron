/** Path helpers that accept both `/` and `\` separators. */

const SEPARATORS = /[\\/]+/;

function trimTrailing(path: string): string {
  const trimmed = path.replace(/[\\/]+$/, '');
  return trimmed === '' ? path.slice(0, 1) : trimmed;
}

export function basename(path: string): string {
  const parts = trimTrailing(path).split(SEPARATORS);
  return parts[parts.length - 1] ?? '';
}

export function dirname(path: string): string {
  const trimmed = trimTrailing(path);
  const index = Math.max(trimmed.lastIndexOf('/'), trimmed.lastIndexOf('\\'));
  if (index < 0) return '';
  if (index === 0) return trimmed[0];
  return trimmed.slice(0, index);
}

export function joinPath(dir: string, name: string): string {
  if (dir === '') return name;
  const separator = dir.includes('\\') && !dir.includes('/') ? '\\' : '/';
  return /[\\/]$/.test(dir) ? dir + name : dir + separator + name;
}

/** True when `path` is `dir` itself or lies anywhere beneath it. */
export function isInside(dir: string, path: string): boolean {
  const base = trimTrailing(dir);
  if (path === base) return true;
  return path.startsWith(base) && /[\\/]/.test(path.charAt(base.length));
}

const MARKDOWN_EXTENSIONS = ['md', 'markdown', 'mdx', 'mdown'];

export function isMarkdownPath(path: string): boolean {
  const name = basename(path);
  const dot = name.lastIndexOf('.');
  if (dot <= 0) return false;
  return MARKDOWN_EXTENSIONS.includes(name.slice(dot + 1).toLowerCase());
}

export function isAbsolutePath(path: string): boolean {
  return /^([\\/]|[A-Za-z]:[\\/])/.test(path);
}

/** Resolves `relative` (which may contain `.` and `..`) against the absolute folder `dir`. */
export function resolvePath(dir: string, relative: string): string {
  const separator = dir.includes('\\') && !dir.includes('/') ? '\\' : '/';
  const [root, ...rest] = dir.split(SEPARATORS);
  const stack = rest.filter((segment) => segment !== '');
  for (const segment of relative.split(SEPARATORS)) {
    if (segment === '' || segment === '.') continue;
    if (segment === '..') stack.pop();
    else stack.push(segment);
  }
  return root + separator + stack.join(separator);
}

/** Whether `name` can be the name of a new folder on every system. */
export function isFolderName(name: string): boolean {
  const trimmed = name.trim();
  if (trimmed === '' || trimmed !== name || trimmed.length > 100) return false;
  if (trimmed === '.' || trimmed === '..' || trimmed.endsWith('.')) return false;
  // eslint-disable-next-line no-control-regex
  return !/[\\/:*?"<>|\u0000-\u001f]/.test(trimmed);
}
