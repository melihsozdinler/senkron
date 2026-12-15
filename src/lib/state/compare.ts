import type { Doc } from '$lib/core/document';
import { basename } from '$lib/core/paths';
import { decodeText } from '$lib/core/text-format';
import type { DocVersion, Platform } from '$lib/platform/port';

/** The open document set against another version of the text. */
export interface Comparison {
  /** What the document is compared with: its saved file, another file, or an earlier version. */
  source: 'saved' | 'file' | 'version';
  /** The other file's name, shown above the comparison. */
  name: string;
  path: string;
  /** The other version and the editor's text at the time of comparing. */
  other: string;
  current: string;
}

/**
 * Compares the text in the editor with the file it was saved to, or with a
 * file the user picks. Resolves to null when there is nothing to compare with:
 * the picker was cancelled, or the document was never saved.
 */
export async function compare(
  doc: Doc,
  source: 'saved' | 'file',
  platform: Platform
): Promise<Comparison | null> {
  const path = source === 'saved' ? doc.path : await platform.pickFile();
  if (path === null) return null;
  const other = decodeText(await platform.readTextFile(path)).text;
  return { source, name: basename(path), path, other, current: doc.text };
}

/** Sets the text in the editor against an earlier version of the document. */
export async function compareVersion(
  doc: Doc,
  version: DocVersion,
  name: string,
  platform: Platform
): Promise<Comparison | null> {
  if (doc.path === null) return null;
  const other = decodeText(await platform.readVersion(doc.path, version.id)).text;
  return { source: 'version', name, path: doc.path, other, current: doc.text };
}
