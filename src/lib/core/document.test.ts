import { describe, expect, it } from 'vitest';
import { docName, isDirty, newDoc, openDoc, serializeDoc, windowTitle } from './document';

describe('newDoc', () => {
  it('starts empty, clean and unsaved', () => {
    const doc = newDoc();
    expect(doc).toMatchObject({ path: null, text: '', savedText: '', lossless: true });
    expect(isDirty(doc)).toBe(false);
    expect(docName(doc)).toBe('Untitled.md');
  });

  it('gives every document a distinct id and its own format object', () => {
    const a = newDoc();
    const b = newDoc();
    expect(a.id).not.toBe(b.id);
    expect(a.format).not.toBe(b.format);
  });
});

describe('openDoc', () => {
  it('decodes the file and starts clean', () => {
    const doc = openDoc('/w/note.md', '﻿a\r\nb');
    expect(doc.text).toBe('a\nb');
    expect(doc.format).toEqual({ bom: true, eol: '\r\n' });
    expect(isDirty(doc)).toBe(false);
    expect(docName(doc)).toBe('note.md');
  });

  it('records when the file mixes line endings', () => {
    expect(openDoc('/w/x.md', 'a\r\nb\n').lossless).toBe(false);
  });
});

describe('isDirty', () => {
  it('follows the text relative to the last save', () => {
    const doc = openDoc('/w/note.md', 'a');
    doc.text = 'ab';
    expect(isDirty(doc)).toBe(true);
    doc.text = 'a';
    expect(isDirty(doc)).toBe(false);
  });
});

describe('serializeDoc', () => {
  it('writes an untouched file back byte-for-byte', () => {
    const raw = '﻿# T\r\n\r\nbody\r\n';
    expect(serializeDoc(openDoc('/w/a.md', raw))).toBe(raw);
  });

  it('applies the file format to edited or explicitly given text', () => {
    const doc = openDoc('/w/a.md', 'a\r\n');
    doc.text = 'a\nb\n';
    expect(serializeDoc(doc)).toBe('a\r\nb\r\n');
    expect(serializeDoc(doc, 'x\n')).toBe('x\r\n');
  });
});

describe('windowTitle', () => {
  it('shows the app name alone when nothing is open', () => {
    expect(windowTitle(null)).toBe('Senkron');
  });

  it('shows the file name and marks unsaved changes', () => {
    const doc = openDoc('/w/note.md', 'a');
    expect(windowTitle(doc)).toBe('note.md — Senkron');
    doc.text = 'b';
    expect(windowTitle(doc)).toBe('● note.md — Senkron');
  });
});
