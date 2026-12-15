import { basename } from './paths';
import { DEFAULT_FORMAT, decodeText, encodeText, type TextFormat } from './text-format';

export interface Doc {
  /** Changes whenever a different document is loaded into the editor. */
  id: number;
  /** Null until the document has been saved somewhere. */
  path: string | null;
  text: string;
  savedText: string;
  format: TextFormat;
  /** False when the file on disk mixed line-break styles. */
  lossless: boolean;
}

let nextId = 1;

export const UNTITLED_NAME = 'Untitled.md';

export function newDoc(): Doc {
  return {
    id: nextId++,
    path: null,
    text: '',
    savedText: '',
    format: { ...DEFAULT_FORMAT },
    lossless: true
  };
}

export function openDoc(path: string, raw: string): Doc {
  const { text, format, lossless } = decodeText(raw);
  return { id: nextId++, path, text, savedText: text, format, lossless };
}

/** The same document with other text, as a document the editor loads anew. */
export function rewriteDoc(doc: Doc, text: string, savedText: string): Doc {
  return { ...doc, id: nextId++, text, savedText };
}

export function isDirty(doc: Doc): boolean {
  return doc.text !== doc.savedText;
}

export function docName(doc: Doc): string {
  return doc.path === null ? UNTITLED_NAME : basename(doc.path);
}

/** The exact string to write to disk for the document's current text. */
export function serializeDoc(doc: Doc, text: string = doc.text): string {
  return encodeText(text, doc.format);
}

export function windowTitle(doc: Doc | null, appName = 'Senkron'): string {
  if (!doc) return appName;
  return `${isDirty(doc) ? '● ' : ''}${docName(doc)} — ${appName}`;
}
