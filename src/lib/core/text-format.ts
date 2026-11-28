/**
 * Keeps files byte-faithful across an edit session.
 *
 * The editor works on text with `\n` line breaks and no byte-order mark.
 * `decodeText` records what the file on disk used, and `encodeText` puts it
 * back on save, so a file that was only opened and saved is unchanged.
 */

export type Eol = '\n' | '\r\n';

export interface TextFormat {
  bom: boolean;
  eol: Eol;
}

export interface DecodedText {
  /** Editor text: no BOM, `\n` line breaks only. */
  text: string;
  format: TextFormat;
  /** False when the file mixes line-break styles, which saving will unify. */
  lossless: boolean;
}

export const DEFAULT_FORMAT: TextFormat = { bom: false, eol: '\n' };

const BOM = '﻿';

export function decodeText(raw: string): DecodedText {
  const bom = raw.startsWith(BOM);
  const body = bom ? raw.slice(1) : raw;

  const crlf = body.match(/\r\n/g)?.length ?? 0;
  const lf = (body.match(/\n/g)?.length ?? 0) - crlf;
  const cr = (body.match(/\r/g)?.length ?? 0) - crlf;

  const eol: Eol = crlf > lf ? '\r\n' : '\n';
  const text = body.replace(/\r\n?/g, '\n');
  const lossless = cr === 0 && (crlf === 0 || lf === 0);

  return { text, format: { bom, eol }, lossless };
}

export function encodeText(text: string, format: TextFormat): string {
  const body = format.eol === '\n' ? text : text.replace(/\n/g, '\r\n');
  return format.bom ? BOM + body : body;
}

export function describeFormat(format: TextFormat): string {
  return `UTF-8${format.bom ? ' BOM' : ''} · ${format.eol === '\n' ? 'LF' : 'CRLF'}`;
}
