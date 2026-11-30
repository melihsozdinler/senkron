import { expect } from 'vitest';
import { crc32, type ZipEntry } from '$lib/core/export/zip';

/** Reads an archive back by its directory, the way any ZIP reader does. */
export function unzip(archive: Uint8Array): ZipEntry[] {
  const view = new DataView(archive.buffer, archive.byteOffset, archive.byteLength);
  const end = archive.length - 22;
  expect(view.getUint32(end, true)).toBe(0x06054b50);
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  expect(at + view.getUint32(end + 12, true)).toBe(end);
  const entries: ZipEntry[] = [];
  for (let index = 0; index < count; index++) {
    expect(view.getUint32(at, true)).toBe(0x02014b50);
    const size = view.getUint32(at + 24, true);
    const nameLength = view.getUint16(at + 28, true);
    const local = view.getUint32(at + 42, true);
    const name = new TextDecoder().decode(archive.subarray(at + 46, at + 46 + nameLength));
    expect(view.getUint32(local, true)).toBe(0x04034b50);
    expect(view.getUint16(local + 26, true)).toBe(nameLength);
    const start = local + 30 + nameLength + view.getUint16(local + 28, true);
    const data = archive.slice(start, start + size);
    expect(crc32(data)).toBe(view.getUint32(at + 16, true));
    expect(view.getUint32(local + 14, true)).toBe(view.getUint32(at + 16, true));
    entries.push({ name, data });
    at += 46 + nameLength;
  }
  expect(at).toBe(end);
  return entries;
}
