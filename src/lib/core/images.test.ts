import { describe, expect, it } from 'vitest';
import { imageUrl, remoteHost, resolveImageSource } from './images';

const DOC = '/w/notes/doc.md';

describe('resolveImageSource', () => {
  it.each([
    ['https://example.com/a.png'],
    ['HTTP://example.com/a.png'],
    ['data:image/png;base64,AAAA']
  ])('uses %s as it is', (target) => {
    expect(resolveImageSource(target, DOC)).toEqual({ kind: 'url', url: target });
  });

  it.each([
    ['pic.png', '/w/notes/pic.png'],
    ['./img/pic.png', '/w/notes/img/pic.png'],
    ['../assets/pic.png', '/w/assets/pic.png'],
    ['my%20pic.png', '/w/notes/my pic.png'],
    ['<my pic.png>', '/w/notes/my pic.png'],
    ['  pic.png ', '/w/notes/pic.png'],
    ['/abs/pic.png', '/abs/pic.png'],
    ['file:///abs/my%20pic.png', '/abs/my pic.png'],
    ['file://localhost/abs/pic.png', '/abs/pic.png'],
    ['C:\\img\\pic.png', 'C:\\img\\pic.png']
  ])('resolves %s to the file %s', (target, path) => {
    expect(resolveImageSource(target, DOC)).toEqual({ kind: 'file', path });
  });

  it('resolves against a Windows document path', () => {
    expect(resolveImageSource('..\\pic.png', 'C:\\w\\notes\\doc.md')).toEqual({
      kind: 'file',
      path: 'C:\\w\\pic.png'
    });
  });

  it('keeps a badly escaped name instead of failing', () => {
    expect(resolveImageSource('100%.png', DOC)).toEqual({ kind: 'file', path: '/w/notes/100%.png' });
  });

  it.each([[''], ['<>'], ['javascript:alert(1)'], ['ftp://host/a.png'], ['//host/a.png'], ['file://relative.png'], ['data:text/html,x']])(
    'refuses %s',
    (target) => {
      expect(resolveImageSource(target, DOC)).toEqual({ kind: 'unresolved' });
    }
  );

  it('cannot resolve a relative path for an unsaved document', () => {
    expect(resolveImageSource('pic.png', null)).toEqual({ kind: 'unresolved' });
    expect(resolveImageSource('/abs/pic.png', null)).toEqual({ kind: 'file', path: '/abs/pic.png' });
  });
});

describe('imageUrl', () => {
  const assetUrl = (path: string) => `asset://${path}`;

  it('passes web images through and converts files', () => {
    expect(imageUrl('https://x/a.png', DOC, assetUrl)).toBe('https://x/a.png');
    expect(imageUrl('a.png', DOC, assetUrl)).toBe('asset:///w/notes/a.png');
    expect(imageUrl('javascript:x', DOC, assetUrl)).toBeNull();
  });
});

describe('remoteHost', () => {
  it('names the server of a web image', () => {
    expect(remoteHost('https://example.com/a.png')).toBe('example.com');
    expect(remoteHost(' HTTP://Img.Example.COM:8080/a.png?x=1')).toBe('img.example.com');
    expect(remoteHost('https://user:secret@example.com/a.png')).toBe('example.com');
    expect(remoteHost('https://example.com')).toBe('example.com');
  });

  it('is null for anything that is not fetched from the web', () => {
    for (const url of ['data:image/png;base64,AAAA', 'asset://localhost/a.png', 'blob:http://x/1', '/a.png', '']) {
      expect([url, remoteHost(url)]).toEqual([url, null]);
    }
  });
});
