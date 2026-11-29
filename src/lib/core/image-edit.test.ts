import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  CROP_HANDLES,
  MAX_SIDE,
  clampCrop,
  dragCrop,
  editableImage,
  editablePath,
  editedName,
  formatBytes,
  formatMimeType,
  formatOf,
  followCrop,
  fullCrop,
  hasQuality,
  isFullCrop,
  retarget,
  scaleBy,
  scaleSize,
  type CropHandle
} from './image-edit';
import { resolveImageSource } from './images';

const natural = { width: 200, height: 100 };

describe('which images can be edited', () => {
  it('offers the tools for bitmap formats only', () => {
    for (const name of ['a.png', 'a.JPG', 'a.jpeg', 'a.webp', 'a.bmp', 'a.avif']) {
      expect(editableImage(`/w/${name}`)).toBe(true);
    }
    for (const name of ['a.svg', 'a.gif', 'a.ico', 'a', 'a.md']) {
      expect(editableImage(`/w/${name}`)).toBe(false);
    }
  });

  it('needs a file on this computer', () => {
    expect(editablePath('assets/a.png', '/w/doc.md')).toBe('/w/assets/a.png');
    expect(editablePath('assets/a.svg', '/w/doc.md')).toBeNull();
    expect(editablePath('https://example.com/a.png', '/w/doc.md')).toBeNull();
    expect(editablePath('data:image/png;base64,AAAA', '/w/doc.md')).toBeNull();
    expect(editablePath('assets/a.png', null)).toBeNull();
  });

  it('starts from the format of the file where it can be written', () => {
    expect(formatOf('a.jpg')).toBe('jpeg');
    expect(formatOf('a.JPEG')).toBe('jpeg');
    expect(formatOf('a.webp')).toBe('webp');
    expect(formatOf('a.png')).toBe('png');
    expect(formatOf('a.bmp')).toBe('png');
    expect(formatOf('a')).toBe('png');
  });

  it('knows the type and the quality setting of each format', () => {
    expect(formatMimeType('jpeg')).toBe('image/jpeg');
    expect(formatMimeType('png')).toBe('image/png');
    expect(hasQuality('png')).toBe(false);
    expect(hasQuality('jpeg')).toBe(true);
    expect(hasQuality('webp')).toBe(true);
  });
});

describe('crop', () => {
  it('keeps a crop inside the image in whole pixels', () => {
    expect(clampCrop({ x: -5, y: 10.4, width: 500, height: 20.6 }, natural)).toEqual({
      x: 0,
      y: 10,
      width: 200,
      height: 21
    });
    expect(clampCrop({ x: 999, y: 999, width: 0, height: -3 }, natural)).toEqual({
      x: 199,
      y: 99,
      width: 1,
      height: 1
    });
    expect(clampCrop({ x: NaN, y: 0, width: NaN, height: Infinity }, natural)).toEqual({
      x: 0,
      y: 0,
      width: 1,
      height: 1
    });
  });

  it('recognises the whole image', () => {
    expect(fullCrop(natural)).toEqual({ x: 0, y: 0, width: 200, height: 100 });
    expect(isFullCrop(fullCrop(natural), natural)).toBe(true);
    expect(isFullCrop({ x: 0, y: 0, width: 199, height: 100 }, natural)).toBe(false);
    expect(isFullCrop({ x: 1, y: 0, width: 199, height: 100 }, natural)).toBe(false);
    expect(isFullCrop({ x: 0, y: 1, width: 200, height: 99 }, natural)).toBe(false);
    expect(isFullCrop({ x: 0, y: 0, width: 200, height: 99 }, natural)).toBe(false);
  });

  it('moves the frame without changing its size and stops at the edges', () => {
    const start = { x: 10, y: 10, width: 50, height: 40 };
    expect(dragCrop(start, 'move', 20, 5, natural)).toEqual({
      x: 30,
      y: 15,
      width: 50,
      height: 40
    });
    expect(dragCrop(start, 'move', 999, 999, natural)).toEqual({
      x: 150,
      y: 60,
      width: 50,
      height: 40
    });
    expect(dragCrop(start, 'move', -999, -999, natural)).toEqual({
      x: 0,
      y: 0,
      width: 50,
      height: 40
    });
  });

  it('drags edges and corners', () => {
    const start = { x: 10, y: 10, width: 50, height: 40 };
    expect(dragCrop(start, 'e', 15, 99, natural)).toEqual({ x: 10, y: 10, width: 65, height: 40 });
    expect(dragCrop(start, 'w', 5, 99, natural)).toEqual({ x: 15, y: 10, width: 45, height: 40 });
    expect(dragCrop(start, 'n', 99, -4, natural)).toEqual({ x: 10, y: 6, width: 50, height: 44 });
    expect(dragCrop(start, 's', 99, 10, natural)).toEqual({ x: 10, y: 10, width: 50, height: 50 });
    expect(dragCrop(start, 'se', 10, 10, natural)).toEqual({ x: 10, y: 10, width: 60, height: 50 });
    expect(dragCrop(start, 'nw', -10, -10, natural)).toEqual({ x: 0, y: 0, width: 60, height: 50 });
    expect(dragCrop(start, 'ne', 10, 5, natural)).toEqual({ x: 10, y: 15, width: 60, height: 35 });
    expect(dragCrop(start, 'sw', 5, 5, natural)).toEqual({ x: 15, y: 10, width: 45, height: 45 });
  });

  it('never lets an edge cross the opposite one or leave the image', () => {
    const start = { x: 10, y: 10, width: 50, height: 40 };
    expect(dragCrop(start, 'w', 500, 0, natural)).toEqual({ x: 59, y: 10, width: 1, height: 40 });
    expect(dragCrop(start, 'e', -500, 0, natural)).toEqual({ x: 10, y: 10, width: 1, height: 40 });
    expect(dragCrop(start, 'n', 0, 500, natural)).toEqual({ x: 10, y: 49, width: 50, height: 1 });
    expect(dragCrop(start, 's', 0, -500, natural)).toEqual({ x: 10, y: 10, width: 50, height: 1 });
    expect(dragCrop(start, 'se', 500, 500, natural)).toEqual({
      x: 10,
      y: 10,
      width: 190,
      height: 90
    });
  });

  it('always yields a crop inside the image', () => {
    const number = fc.double({ min: -1e6, max: 1e6, noNaN: true });
    const handle = fc.constantFrom<CropHandle>('move', ...CROP_HANDLES);
    const size = fc.record({
      width: fc.integer({ min: 1, max: 5000 }),
      height: fc.integer({ min: 1, max: 5000 })
    });
    const rect = fc.record({ x: number, y: number, width: number, height: number });
    fc.assert(
      fc.property(rect, handle, number, number, size, (start, grabbed, dx, dy, image) => {
        const crop = dragCrop(start, grabbed, dx, dy, image);
        expect(Number.isInteger(crop.x + crop.y + crop.width + crop.height)).toBe(true);
        expect(crop.x).toBeGreaterThanOrEqual(0);
        expect(crop.y).toBeGreaterThanOrEqual(0);
        expect(crop.width).toBeGreaterThanOrEqual(1);
        expect(crop.height).toBeGreaterThanOrEqual(1);
        expect(crop.x + crop.width).toBeLessThanOrEqual(image.width);
        expect(crop.y + crop.height).toBeLessThanOrEqual(image.height);
      })
    );
  });
});

describe('size', () => {
  it('scales by a factor', () => {
    expect(scaleBy(natural, 0.5)).toEqual({ width: 100, height: 50 });
    expect(scaleBy(natural, 1)).toEqual(natural);
    expect(scaleBy({ width: 3, height: 1 }, 0.1)).toEqual({ width: 1, height: 1 });
    expect(scaleBy(natural, 0)).toEqual(natural);
    expect(scaleBy(natural, NaN)).toEqual(natural);
  });

  it('keeps the proportions when one side is typed', () => {
    expect(scaleSize(natural, natural, { width: 50 }, true)).toEqual({ width: 50, height: 25 });
    expect(scaleSize(natural, natural, { height: 30 }, true)).toEqual({ width: 60, height: 30 });
    expect(scaleSize(natural, natural, { width: 0 }, true)).toEqual({ width: 1, height: 1 });
  });

  it('leaves the other side alone when the proportions are free', () => {
    const current = { width: 80, height: 70 };
    expect(scaleSize(natural, current, { width: 50 }, false)).toEqual({ width: 50, height: 70 });
    expect(scaleSize(natural, current, { height: 30 }, false)).toEqual({ width: 80, height: 30 });
  });

  it('keeps the scale when the crop changes', () => {
    const half = { width: 100, height: 50 };
    expect(followCrop(half, natural, { width: 80, height: 60 })).toEqual({ width: 40, height: 30 });
    expect(followCrop({ width: 400, height: 50 }, natural, { width: 100, height: 100 })).toEqual({
      width: 200,
      height: 50
    });
  });

  it('never exceeds the largest canvas', () => {
    expect(scaleSize(natural, natural, { width: 99999 }, false).width).toBe(MAX_SIDE);
    expect(scaleSize({ width: 1, height: 4 }, natural, { width: MAX_SIDE }, true)).toEqual({
      width: MAX_SIDE / 4,
      height: MAX_SIDE
    });
    expect(scaleSize({ width: 4, height: 1 }, natural, { height: MAX_SIDE }, true)).toEqual({
      width: MAX_SIDE,
      height: MAX_SIDE / 4
    });
    expect(scaleBy({ width: 10000, height: 5000 }, 4)).toEqual({
      width: MAX_SIDE,
      height: MAX_SIDE / 2
    });
  });
});

describe('names', () => {
  it('gives the copy the extension of its format', () => {
    expect(editedName('photo.png', 'jpeg')).toBe('photo.jpg');
    expect(editedName('photo.final.JPEG', 'webp')).toBe('photo.final.webp');
    expect(editedName('photo', 'png')).toBe('photo.png');
    expect(editedName('.png', 'png')).toBe('image.png');
  });

  it('points a Markdown target at the new file in the same folder', () => {
    expect(retarget('assets/photo.png', 'photo-2.jpg')).toBe('assets/photo-2.jpg');
    expect(retarget('photo.png', 'photo-2.jpg')).toBe('photo-2.jpg');
    expect(retarget('../img/my%20photo.png', 'my photo-2.png')).toBe('../img/my%20photo-2.png');
    expect(retarget(' <assets/my photo.png> ', 'my photo-2.png')).toBe('<assets/my%20photo-2.png>');
    expect(retarget('C:\\pics\\a.png', 'a-2.png')).toBe('C:\\pics\\a-2.png');
    expect(retarget('a.png', 'a (1).png')).toBe('a%20%281%29.png');
  });

  it('resolves to the new name next to the old file', () => {
    const name = fc.stringMatching(/^[A-Za-z0-9 ()çğıöşü_-]{1,12}\.(png|jpg|webp)$/);
    const folder = fc.constantFrom('', 'assets/', '../img/', 'a%20b/', './');
    fc.assert(
      fc.property(folder, name, name, (dir, before, after) => {
        const doc = '/w/notes/doc.md';
        const was = resolveImageSource(dir + encodeURIComponent(before), doc);
        const now = resolveImageSource(retarget(dir + encodeURIComponent(before), after), doc);
        if (was.kind !== 'file' || now.kind !== 'file') throw new Error('expected files');
        const parent = (path: string) => path.slice(0, path.lastIndexOf('/'));
        expect(parent(now.path)).toBe(parent(was.path));
        expect(now.path.slice(now.path.lastIndexOf('/') + 1)).toBe(after);
      })
    );
  });
});

describe('file sizes', () => {
  it('uses the unit that fits', () => {
    expect(formatBytes(0, 'en')).toBe('0 bytes');
    expect(formatBytes(999, 'en')).toBe('999 bytes');
    expect(formatBytes(1500, 'en')).toBe('1.5 kB');
    expect(formatBytes(240_000, 'en')).toBe('240 kB');
    expect(formatBytes(3_140_000, 'en')).toBe('3.1 MB');
    expect(formatBytes(5e12, 'en')).toBe('5,000 GB');
    expect(formatBytes(-5, 'en')).toBe('0 bytes');
  });

  it('follows the language and survives an unknown one', () => {
    expect(formatBytes(1500, 'tr')).toBe('1,5 kB');
    expect(formatBytes(1500, 'not a language')).toBe('1.5 kB');
  });
});
