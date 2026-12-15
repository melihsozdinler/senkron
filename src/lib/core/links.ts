import { markdownParser } from './markdown/syntax';
import {
  dirname,
  isAbsolutePath,
  isMarkdownPath,
  movedPath,
  relativePath,
  resolvePath,
  stem
} from './paths';
import { foldCase } from './text';

/** A place in a document that points at another file. */
export interface LinkRef {
  kind: 'link' | 'image' | 'wiki';
  /** Where the target is written: the address of a link, or the name in `[[name]]`. */
  from: number;
  to: number;
  target: string;
}

const HOLDERS: Record<string, LinkRef['kind']> = {
  Link: 'link',
  Image: 'image',
  LinkReference: 'link'
};

/** Every link, image and `[[document link]]` of a document, in order. Code is skipped. */
export function findLinks(text: string): LinkRef[] {
  const links: LinkRef[] = [];
  if (!/\]\(|\]:|\[\[/.test(text)) return links;
  markdownParser.parse(text).iterate({
    enter(node) {
      if (node.name === 'WikiTarget') {
        links.push({
          kind: 'wiki',
          from: node.from,
          to: node.to,
          target: text.slice(node.from, node.to)
        });
      } else if (node.name === 'URL') {
        const kind = HOLDERS[node.node.parent?.name ?? ''];
        if (kind) {
          links.push({
            kind,
            from: node.from,
            to: node.to,
            target: text.slice(node.from, node.to)
          });
        }
      }
    }
  });
  return links;
}

function decode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/** Writes a path so that it can stand as the address of a Markdown link. */
export function encodeTarget(path: string): string {
  return path.replace(
    /[\s()<>%#?]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`
  );
}

interface Parts {
  wrapped: boolean;
  /** The file part, decoded. */
  path: string;
  /** What follows it: `#heading` or `?query`. */
  rest: string;
}

/** Takes the address of a link apart; null when it does not name a file relative to the document. */
function localParts(target: string): Parts | null {
  const trimmed = target.trim();
  const wrapped = trimmed.startsWith('<') && trimmed.endsWith('>');
  const inner = wrapped ? trimmed.slice(1, -1).trim() : trimmed;
  const cut = inner.search(/[#?]/);
  const raw = cut < 0 ? inner : inner.slice(0, cut);
  if (raw === '' || raw.startsWith('//') || /^[a-z][a-z0-9+.-]+:/i.test(raw)) return null;
  const path = wrapped ? raw : decode(raw);
  if (isAbsolutePath(path)) return null;
  return { wrapped, path, rest: cut < 0 ? '' : inner.slice(cut) };
}

/** The file a link or image address points at, or null for the web and for a bare `#heading`. */
export function linkedPath(target: string, docPath: string): string | null {
  const parts = localParts(target);
  return parts === null ? null : resolvePath(dirname(docPath), parts.path);
}

/** The document part of `[[Name#Heading]]`. */
export function wikiName(target: string): string {
  const cut = target.indexOf('#');
  return (cut < 0 ? target : target.slice(0, cut)).trim();
}

/** The heading part of `[[Name#Heading]]`, or null. */
export function wikiHeading(target: string): string | null {
  const cut = target.indexOf('#');
  const heading = cut < 0 ? '' : target.slice(cut + 1).trim();
  return heading === '' ? null : heading;
}

/**
 * The document `[[name]]` means, out of `files`: the one with that name
 * (with or without its extension, ignoring case), or whose path ends with
 * it when it holds folders. Among several, one beside `docPath` wins, then
 * the one nearest the top.
 */
export function resolveWiki(name: string, docPath: string | null, files: string[]): string | null {
  const wanted = foldCase(name.trim().replace(/\\/g, '/').replace(/^\/+/, ''));
  if (wanted === '') return null;
  const matches = files.filter((file) => {
    const path = foldCase(file.replace(/\\/g, '/'));
    for (const candidate of [path, path.replace(/\.[^./]+$/, '')]) {
      if (candidate === wanted || candidate.endsWith(`/${wanted}`)) return true;
    }
    return false;
  });
  if (matches.length === 0) return null;
  const beside = docPath === null ? null : dirname(docPath);
  const depth = (path: string) => path.split(/[\\/]/).length;
  return matches.sort(
    (a, b) =>
      Number(dirname(b) === beside) - Number(dirname(a) === beside) ||
      depth(a) - depth(b) ||
      a.localeCompare(b)
  )[0];
}

/** The files a document points at, each once. `files` are the documents `[[names]]` can mean. */
export function linkedPaths(text: string, docPath: string, files: string[]): string[] {
  const paths = new Set<string>();
  for (const link of findLinks(text)) {
    const path =
      link.kind === 'wiki'
        ? resolveWiki(wikiName(link.target), docPath, files)
        : linkedPath(link.target, docPath);
    if (path !== null) paths.add(path);
  }
  return [...paths];
}

export interface Move {
  /** The file or folder that moved, and where it is now. */
  from: string;
  to: string;
  /** The documents there were before the move; they settle what a `[[name]]` meant. */
  files: string[];
}

/**
 * The text of the document that was at `docPath` and is now at `newPath`,
 * with its links following a move: addresses of files that moved, addresses
 * that are relative to a document that itself changed folder, and `[[names]]`
 * of a document that got another name. Everything else is left as written.
 */
export function relink(text: string, docPath: string, newPath: string, move: Move): string {
  const oldDir = dirname(docPath);
  const newDir = dirname(newPath);
  let result = '';
  let last = 0;
  for (const link of findLinks(text)) {
    const next = link.kind === 'wiki' ? rewiki(link.target, docPath, move) : readdress(link.target);
    if (next === null || next === link.target) continue;
    result += text.slice(last, link.from) + next;
    last = link.to;
  }
  return result + text.slice(last);

  function readdress(target: string): string | null {
    const parts = localParts(target);
    if (parts === null) return null;
    const pointed = resolvePath(oldDir, parts.path);
    const now = movedPath(pointed, move.from, move.to) ?? pointed;
    // An address that still leads to the same place stays as it was written.
    if (resolvePath(newDir, parts.path) === now) return null;
    const path = relativePath(newDir, now);
    return parts.wrapped ? `<${path}${parts.rest}>` : encodeTarget(path) + parts.rest;
  }
}

function rewiki(target: string, docPath: string, move: Move): string | null {
  if (stem(move.from) === stem(move.to) || !isMarkdownPath(move.from)) return null;
  const name = wikiName(target);
  if (resolveWiki(name, docPath, move.files) !== move.from) return null;
  // Only the name itself changes; folders, the extension and the heading stay.
  const cut = Math.max(name.lastIndexOf('/'), name.lastIndexOf('\\')) + 1;
  const last = name.slice(cut);
  const extension = isMarkdownPath(last) ? last.slice(last.lastIndexOf('.')) : '';
  const at = target.indexOf(name);
  return (
    target.slice(0, at) +
    name.slice(0, cut) +
    stem(move.to) +
    extension +
    target.slice(at + name.length)
  );
}
