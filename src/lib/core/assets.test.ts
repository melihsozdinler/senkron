import { describe, expect, it } from 'vitest';
import { assetFileName, imageMarkdown } from './assets';
import { resolveImageSource } from './images';

const NOW = new Date(2026, 10, 28, 9, 5, 7);

describe('assetFileName', () => {
  it.each([
    ['photo.PNG', 'image/png', 'photo.png'],
    ['My Holiday Photo.jpeg', 'image/jpeg', 'My-Holiday-Photo.jpg'],
    ['diagram.svg', 'image/svg+xml', 'diagram.svg'],
    ['a/b\\c:d*e?.png', 'image/png', 'abcde.png'],
    ['.hidden.png', 'image/png', 'hidden.png'],
    ['report.final.webp', 'image/webp', 'report.final.webp'],
    ['scan.tiff', 'image/tiff', 'scan.tiff'],
    ['çiçek resmi.png', 'image/png', 'çiçek-resmi.png']
  ])('%s (%s) -> %s', (name, type, expected) => {
    expect(assetFileName(name, type, NOW)).toBe(expected);
  });

  it.each([
    ['image.png', 'image/png', 'image-20261128-090507.png'],
    ['', 'image/jpeg', 'image-20261128-090507.jpg'],
    ['???', '', 'image-20261128-090507.png']
  ])('names an unnamed image %j by the time', (name, type, expected) => {
    expect(assetFileName(name, type, NOW)).toBe(expected);
  });
});

describe('imageMarkdown', () => {
  it('writes an image with the file name as its description', () => {
    expect(imageMarkdown('assets/photo.png')).toBe('![photo](assets/photo.png)');
  });

  it('escapes characters that would break the link', () => {
    expect(imageMarkdown('assets/my photo (1).png')).toBe('![my photo (1)](assets/my%20photo%20(1).png)');
    expect(imageMarkdown('assets/a[b].png')).toBe('![ab](assets/a%5Bb%5D.png)');
  });

  it('produces a target the editor resolves back to the same file', () => {
    const markdown = imageMarkdown('assets/çiçek resmi.png');
    const target = /\]\((.*)\)$/.exec(markdown)?.[1] ?? '';
    expect(resolveImageSource(target, '/w/doc.md')).toEqual({
      kind: 'file',
      path: '/w/assets/çiçek resmi.png'
    });
  });
});
