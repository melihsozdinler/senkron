/** Writing a ZIP archive, which is what a Word document is on the outside. */

export interface ZipEntry {
  /** The path inside the archive, with `/` between folders. */
  name: string;
  data: Uint8Array;
}

const CRC_TABLE = new Uint32Array(256).map((_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value >>> 0;
});

/** The CRC-32 checksum every ZIP entry carries. */
export function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of data) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

const UTF8_NAMES = 0x0800;
/** 1 January 1980, the earliest date the format knows: the same input gives the same file. */
const DOS_DATE = 0x0021;

/**
 * Packs the entries into one archive, in the order given. Nothing is
 * compressed: the text parts are small and images are compressed already.
 */
export function zip(entries: readonly ZipEntry[]): Uint8Array {
  const encoder = new TextEncoder();
  const files = entries.map((entry) => ({
    name: encoder.encode(entry.name),
    data: entry.data,
    crc: crc32(entry.data)
  }));
  const namesSize = files.reduce((total, file) => total + file.name.length, 0);
  const dataSize = files.reduce((total, file) => total + file.data.length, 0);
  const directorySize = 46 * files.length + namesSize;
  const out = new Uint8Array(30 * files.length + namesSize + dataSize + directorySize + 22);
  const view = new DataView(out.buffer);
  let at = 0;

  const u16 = (value: number) => {
    view.setUint16(at, value, true);
    at += 2;
  };
  const u32 = (value: number) => {
    view.setUint32(at, value, true);
    at += 4;
  };
  const bytes = (data: Uint8Array) => {
    out.set(data, at);
    at += data.length;
  };
  /** The fields the entry's own header and the directory have in common. */
  const describe = (file: (typeof files)[number]) => {
    u16(20); // version needed
    u16(UTF8_NAMES);
    u16(0); // stored
    u16(0); // time
    u16(DOS_DATE);
    u32(file.crc);
    u32(file.data.length);
    u32(file.data.length);
    u16(file.name.length);
    u16(0); // extra field
  };

  const offsets: number[] = [];
  for (const file of files) {
    offsets.push(at);
    u32(0x04034b50);
    describe(file);
    bytes(file.name);
    bytes(file.data);
  }

  const directory = at;
  files.forEach((file, index) => {
    u32(0x02014b50);
    u16(20); // version made by
    describe(file);
    u16(0); // comment
    u16(0); // disk
    u16(0); // internal attributes
    u32(0); // external attributes
    u32(offsets[index]);
    bytes(file.name);
  });

  u32(0x06054b50);
  u16(0);
  u16(0);
  u16(files.length);
  u16(files.length);
  u32(directorySize);
  u32(directory);
  u16(0);
  return out;
}
