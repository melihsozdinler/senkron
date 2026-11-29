import { dirname, isAbsolutePath, resolvePath } from './paths';

export type ImageSource =
  { kind: 'url'; url: string } | { kind: 'file'; path: string } | { kind: 'unresolved' };

function decode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * Works out where the target of a Markdown image (`![alt](target)`) lives.
 * Web and inline images are used as they are; everything else is treated as
 * a file path relative to the document.
 */
export function resolveImageSource(target: string, docPath: string | null): ImageSource {
  let value = target.trim();
  if (value.startsWith('<') && value.endsWith('>')) value = value.slice(1, -1).trim();
  if (value === '') return { kind: 'unresolved' };

  if (/^https?:\/\//i.test(value) || /^data:image\//i.test(value)) {
    return { kind: 'url', url: value };
  }
  if (/^file:\/\//i.test(value)) {
    const path = decode(value.replace(/^file:\/\/(localhost)?/i, ''));
    return isAbsolutePath(path) ? { kind: 'file', path } : { kind: 'unresolved' };
  }
  // Any other scheme (javascript:, ftp:, ...) or a protocol-relative URL.
  if (/^[a-z][a-z0-9+.-]+:/i.test(value) && !isAbsolutePath(value)) return { kind: 'unresolved' };
  if (value.startsWith('//')) return { kind: 'unresolved' };

  const path = decode(value);
  if (isAbsolutePath(path)) return { kind: 'file', path };
  if (docPath === null) return { kind: 'unresolved' };
  return { kind: 'file', path: resolvePath(dirname(docPath), path) };
}

/**
 * The server an image would be fetched from, or null for an image that is on
 * this computer or inside the document. Fetching tells that server who is
 * reading and when, so it only happens when the reader asks for it.
 */
export function remoteHost(url: string): string | null {
  const match = /^https?:\/\/([^/?#]+)/i.exec(url.trim());
  if (!match) return null;
  // Without any sign-in part and port: the name a reader recognises.
  return match[1].replace(/^.*@/, '').replace(/:\d+$/, '').toLowerCase();
}

/** The URL an `<img>` can load for `target`, or null when there is none. */
export function imageUrl(
  target: string,
  docPath: string | null,
  assetUrl: (path: string) => string
): string | null {
  const source = resolveImageSource(target, docPath);
  if (source.kind === 'url') return source.url;
  if (source.kind === 'file') return assetUrl(source.path);
  return null;
}
