import { describe, expect, it } from 'vitest';
import { imageInfo } from './image-size';

const bytes = (...values: number[]) => new Uint8Array(values);
const be32 = (value: number) => [
  value >>> 24,
  (value >>> 16) & 255,
  (value >>> 8) & 255,
  value & 255
];
const le32 = (value: number) => be32(value >>> 0).reverse();

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const png = (width: number, height: number) =>
  bytes(...PNG, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, ...be32(width), ...be32(height), 8, 6);

/** A JPEG with some segments before the frame that holds the size. */
const jpeg = (width: number, height: number, frame = 0xc0) =>
  bytes(
    ...[0xff, 0xd8],
    ...[0xff, 0xe0, 0, 4, 1, 2],
    ...[0xff, 0xff, 0xd0],
    ...[0xff, 0xc4, 0, 3, 9],
    ...[0xff, frame, 0, 11, 8, height >> 8, height & 255, width >> 8, width & 255, 3, 0, 0]
  );

describe('imageInfo', () => {
  it('reads PNG', () => {
    expect(imageInfo(png(640, 480))).toEqual({ type: 'png', width: 640, height: 480 });
    expect(imageInfo(png(70000, 1))).toEqual({ type: 'png', width: 70000, height: 1 });
  });

  it('reads JPEG, baseline and progressive', () => {
    expect(imageInfo(jpeg(300, 200))).toEqual({ type: 'jpeg', width: 300, height: 200 });
    expect(imageInfo(jpeg(1024, 768, 0xc2))).toEqual({ type: 'jpeg', width: 1024, height: 768 });
  });

  it('reads GIF and BMP', () => {
    const gif = bytes(0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x2c, 0x01, 0x64, 0x00);
    expect(imageInfo(gif)).toEqual({ type: 'gif', width: 300, height: 100 });
    const bmp = (height: number) =>
      bytes(0x42, 0x4d, ...new Array(16).fill(0), ...le32(20), ...le32(height));
    expect(imageInfo(bmp(10))).toEqual({ type: 'bmp', width: 20, height: 10 });
    expect(imageInfo(bmp(-10))).toEqual({ type: 'bmp', width: 20, height: 10 });
  });

  it('reads a view into a larger buffer', () => {
    const padded = new Uint8Array([9, 9, 9, ...png(5, 6)]);
    expect(imageInfo(padded.subarray(3))).toEqual({ type: 'png', width: 5, height: 6 });
  });

  it('knows nothing about other files, or ones cut short', () => {
    const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>');
    for (const data of [
      svg,
      bytes(),
      bytes(0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50),
      png(1, 1).subarray(0, 20),
      bytes(0x47, 0x49, 0x46, 0x38, 0x39),
      bytes(0x42, 0x4d, 0, 0),
      png(0, 10),
      // A JPEG that ends before its frame, and one that is not made of segments.
      jpeg(10, 10).subarray(0, 12),
      bytes(0xff, 0xd8, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9),
      bytes(0xff, 0xd8, 0xff, 0xd9, 0xff, 0xe0, 0, 2, 0xff, 0xe1, 0, 2, 0)
    ]) {
      expect(imageInfo(data)).toBeNull();
    }
  });
});
