/** Reading what kind of image some bytes are and how large it is, without decoding it. */

/** The kinds of image a Word document can hold everywhere it is opened. */
export type RasterType = 'png' | 'jpeg' | 'gif' | 'bmp';

export interface ImageInfo {
  type: RasterType;
  width: number;
  height: number;
}

const starts = (bytes: Uint8Array, signature: number[]) =>
  bytes.length >= signature.length && signature.every((byte, index) => bytes[index] === byte);

function jpegSize(bytes: Uint8Array, view: DataView): { width: number; height: number } | null {
  let at = 2;
  while (at + 9 <= bytes.length) {
    if (bytes[at] !== 0xff) return null;
    const marker = bytes[at + 1];
    // Padding before a marker, and markers that stand alone.
    if (marker === 0xff) {
      at += 1;
      continue;
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
      at += 2;
      continue;
    }
    // A start-of-frame segment holds the size; the other three in the range hold tables.
    const frame = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
    if (frame) return { height: view.getUint16(at + 5), width: view.getUint16(at + 7) };
    at += 2 + view.getUint16(at + 2);
  }
  return null;
}

/** The type and pixel size of a PNG, JPEG, GIF or BMP image; null for anything else. */
export function imageInfo(bytes: Uint8Array): ImageInfo | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let found: ImageInfo | null = null;
  if (starts(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) && bytes.length >= 24) {
    found = { type: 'png', width: view.getUint32(16), height: view.getUint32(20) };
  } else if (starts(bytes, [0x47, 0x49, 0x46, 0x38]) && bytes.length >= 10) {
    found = { type: 'gif', width: view.getUint16(6, true), height: view.getUint16(8, true) };
  } else if (starts(bytes, [0x42, 0x4d]) && bytes.length >= 26) {
    // A negative height only says the rows are stored top to bottom.
    const height = Math.abs(view.getInt32(22, true));
    found = { type: 'bmp', width: view.getInt32(18, true), height };
  } else if (starts(bytes, [0xff, 0xd8])) {
    const size = jpegSize(bytes, view);
    if (size) found = { type: 'jpeg', ...size };
  }
  return found && found.width > 0 && found.height > 0 ? found : null;
}
