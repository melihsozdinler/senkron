import { describe, expect, it } from 'vitest';
import { imageMimeType, toBase64, toDataUri } from './assets';

describe('imageMimeType', () => {
  it.each([
    ['/a/photo.PNG', 'image/png'],
    ['pic.jpeg', 'image/jpeg'],
    ['pic.jpg', 'image/jpeg'],
    ['logo.svg', 'image/svg+xml'],
    ['x.webp', 'image/webp']
  ])('%s -> %s', (path, mime) => {
    expect(imageMimeType(path)).toBe(mime);
  });

  it.each(['notes.md', 'archive.tar.gz', 'noextension', 'script.js'])('rejects %s', (path) => {
    expect(imageMimeType(path)).toBeNull();
  });
});

describe('toBase64', () => {
  it('encodes bytes', () => {
    expect(toBase64(new Uint8Array([]))).toBe('');
    expect(toBase64(new TextEncoder().encode('hello'))).toBe('aGVsbG8=');
    expect(toBase64(new Uint8Array([0, 255, 128]))).toBe('AP+A');
  });

  it('handles data larger than one chunk', () => {
    const bytes = new Uint8Array(100_000).map((_, i) => i % 251);
    const decoded = Uint8Array.from(atob(toBase64(bytes)), (c) => c.charCodeAt(0));
    expect(decoded).toEqual(bytes);
  });
});

describe('toDataUri', () => {
  it('builds a data URI', () => {
    expect(toDataUri(new TextEncoder().encode('hi'), 'image/png')).toBe(
      'data:image/png;base64,aGk='
    );
  });
});
