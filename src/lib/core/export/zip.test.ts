import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { unzip } from '../../../test/unzip';
import { crc32, zip } from './zip';

const text = (value: string) => new TextEncoder().encode(value);

describe('crc32', () => {
  it('matches the published check values', () => {
    expect(crc32(text('123456789'))).toBe(0xcbf43926);
    expect(crc32(new Uint8Array())).toBe(0);
    expect(crc32(text('The quick brown fox jumps over the lazy dog'))).toBe(0x414fa339);
  });
});

describe('zip', () => {
  it('writes an archive a reader finds every entry in, in order', () => {
    const entries = [
      { name: '[Content_Types].xml', data: text('<Types/>') },
      { name: 'word/document.xml', data: text('<w:document/>') },
      { name: 'word/media/şekil 1.png', data: new Uint8Array([0, 255, 3]) },
      { name: 'empty', data: new Uint8Array() }
    ];
    const archive = zip(entries);
    expect([...archive.subarray(0, 4)]).toEqual([0x50, 0x4b, 3, 4]);
    expect(unzip(archive)).toEqual(entries);
  });

  it('writes an empty archive', () => {
    const archive = zip([]);
    expect(archive).toHaveLength(22);
    expect(unzip(archive)).toEqual([]);
  });

  it('gives the same bytes for the same entries', () => {
    const entries = [{ name: 'a.txt', data: text('a') }];
    expect(zip(entries)).toEqual(zip(entries));
  });

  it('keeps any names and contents', () => {
    const entry = fc.record({
      name: fc.string({ minLength: 1, maxLength: 40 }),
      data: fc.uint8Array({ maxLength: 300 })
    });
    fc.assert(
      fc.property(fc.array(entry, { maxLength: 6 }), (entries) => {
        expect(unzip(zip(entries))).toEqual(entries);
      })
    );
  });
});
