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

/** Whether `name` can be given to a file or folder that the file list shows. */
export function isEntryName(name: string): boolean {
  // A leading dot would hide it from the list straight away.
  return isFolderName(name) && !name.startsWith('.');
}

/**
 * The file name for a document the user called `typed`: a name that is not
 * Markdown gets the extension of `like` (the name it had before), or `.md`.
 */
export function markdownName(typed: string, like = ''): string {
  if (isMarkdownPath(typed)) return typed;
  const extension = isMarkdownPath(like) ? like.slice(like.lastIndexOf('.')) : '.md';
  return typed + extension;
}

/**
 * The name a file called `like` gets when the user types `typed` for it. A
 * document stays a document; any other file keeps its extension when none
 * was typed, so a picture stays a picture.
 */
export function renamedName(typed: string, like: string): string {
  if (isMarkdownPath(like)) return markdownName(typed, like);
  const dot = like.lastIndexOf('.');
  return dot <= 0 || typed.lastIndexOf('.') > 0 ? typed : typed + like.slice(dot);
}

/**
 * Where `path` is after the file or folder `from` became `to`; null when
 * `path` is neither `from` nor inside it.
 */
export function movedPath(path: string, from: string, to: string): string | null {
  return isInside(from, path) ? to + path.slice(trimTrailing(from).length) : null;
}

/**
 * How to get from the folder `dir` to `path`, with `/` between the parts and
 * `..` for every step up. Paths on different drives have no such way; then
 * `path` is returned as it is.
 */
export function relativePath(dir: string, path: string): string {
  const from = trimTrailing(dir).split(SEPARATORS);
  const to = path.split(SEPARATORS);
  if (from[0] !== to[0]) return path;
  let shared = 0;
  while (shared < from.length && shared < to.length - 1 && from[shared] === to[shared]) shared++;
  return [...from.slice(shared).map(() => '..'), ...to.slice(shared)].join('/');
}

/** The name of a file without its extension: `plan` for `notes/plan.md`. */
export function stem(path: string): string {
  const name = basename(path);
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(0, dot) : name;
}
