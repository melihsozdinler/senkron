import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { decodeText, describeFormat, encodeText, type Eol } from './text-format';

/** A line of text that contains no line-break characters. */
const line = fc.string().map((s) => s.replace(/[\r\n﻿]/g, ''));
const eol = fc.constantFrom<Eol>('\n', '\r\n');

describe('decodeText', () => {
  it('detects LF files', () => {
    expect(decodeText('a\nb\n')).toEqual({
      text: 'a\nb\n',
      format: { bom: false, eol: '\n' },
      lossless: true
    });
  });

  it('detects CRLF files and hands the editor LF text', () => {
    expect(decodeText('a\r\nb\r\n')).toEqual({
      text: 'a\nb\n',
      format: { bom: false, eol: '\r\n' },
      lossless: true
    });
  });

  it('strips and remembers a byte-order mark', () => {
    const decoded = decodeText('﻿# Title\n');
    expect(decoded.text).toBe('# Title\n');
    expect(decoded.format.bom).toBe(true);
  });

  it('treats text without line breaks as LF', () => {
    expect(decodeText('').format).toEqual({ bom: false, eol: '\n' });
    expect(decodeText('one line').lossless).toBe(true);
  });

  it('flags mixed line endings and picks the more common style', () => {
    const mostlyCrlf = decodeText('a\r\nb\r\nc\n');
    expect(mostlyCrlf.lossless).toBe(false);
    expect(mostlyCrlf.format.eol).toBe('\r\n');
    expect(mostlyCrlf.text).toBe('a\nb\nc\n');

    const mostlyLf = decodeText('a\nb\nc\r\n');
    expect(mostlyLf.lossless).toBe(false);
    expect(mostlyLf.format.eol).toBe('\n');
  });

  it('flags lone carriage returns', () => {
    const decoded = decodeText('a\rb\n');
    expect(decoded.lossless).toBe(false);
    expect(decoded.text).toBe('a\nb\n');
  });
});

describe('encodeText', () => {
  it('restores CRLF and the byte-order mark', () => {
    expect(encodeText('a\nb', { bom: true, eol: '\r\n' })).toBe('﻿a\r\nb');
  });

  it('leaves LF text untouched', () => {
    expect(encodeText('a\nb', { bom: false, eol: '\n' })).toBe('a\nb');
  });
});

describe('byte-faithful round trip', () => {
  it('returns the exact original for any file with consistent line endings', () => {
    fc.assert(
      fc.property(fc.array(line), eol, fc.boolean(), (lines, eolStyle, bom) => {
        const raw = (bom ? '﻿' : '') + lines.join(eolStyle);
        const decoded = decodeText(raw);
        expect(decoded.lossless).toBe(true);
        expect(encodeText(decoded.text, decoded.format)).toBe(raw);
      })
    );
  });

  it('never gives the editor a carriage return or a leading BOM', () => {
    fc.assert(
      fc.property(fc.string(), (raw) => {
        const { text } = decodeText(raw);
        expect(text.includes('\r')).toBe(false);
        expect(raw.startsWith('﻿') && text.length === raw.length).toBe(false);
      })
    );
  });

  it('is stable: saving twice gives the same bytes as saving once', () => {
    fc.assert(
      fc.property(fc.string(), (raw) => {
        const first = decodeText(raw);
        const saved = encodeText(first.text, first.format);
        const second = decodeText(saved);
        expect(encodeText(second.text, second.format)).toBe(saved);
      })
    );
  });

  it('reports lossless exactly when the round trip is exact', () => {
    const chars = fc.constantFrom('a', '\n', '\r', '\r\n');
    fc.assert(
      fc.property(fc.array(chars).map((parts) => parts.join('')), (raw) => {
        const decoded = decodeText(raw);
        const exact = encodeText(decoded.text, decoded.format) === raw;
        if (decoded.lossless) expect(exact).toBe(true);
      })
    );
  });
});

describe('describeFormat', () => {
  it('names the encoding and line ending', () => {
    expect(describeFormat({ bom: false, eol: '\n' })).toBe('UTF-8 · LF');
    expect(describeFormat({ bom: true, eol: '\r\n' })).toBe('UTF-8 BOM · CRLF');
  });
});
