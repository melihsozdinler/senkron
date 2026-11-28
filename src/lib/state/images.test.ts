import { describe, expect, it } from 'vitest';
import { newDoc, openDoc } from '$lib/core/document';
import { MemoryPlatform } from '$lib/platform/memory';
import { storeImages, type ImageFile } from './images';

const file = (name: string, type: string, bytes: number[]): ImageFile => ({
  name,
  type,
  arrayBuffer: async () => new Uint8Array(bytes).buffer
});
const NOW = () => new Date(2026, 10, 28, 9, 5, 7);

describe('storeImages', () => {
  it('saves images next to the document and returns Markdown for them', async () => {
    const platform = new MemoryPlatform();
    const doc = openDoc('/w/notes/doc.md', '');
    const snippets = await storeImages(
      doc,
      [file('My Photo.png', 'image/png', [1, 2]), file('image.png', 'image/png', [3])],
      platform,
      NOW
    );
    expect(snippets).toEqual([
      '![My-Photo](assets/My-Photo.png)',
      '![image-20261128-090507](assets/image-20261128-090507.png)'
    ]);
    expect(platform.binaries.get('/w/notes/assets/My-Photo.png')).toEqual(new Uint8Array([1, 2]));
  });

  it('refers to the name the file was actually saved under', async () => {
    const platform = new MemoryPlatform();
    const doc = openDoc('/w/doc.md', '');
    await storeImages(doc, [file('a.png', 'image/png', [1])], platform);
    expect(await storeImages(doc, [file('a.png', 'image/png', [2])], platform)).toEqual([
      '![a-2](assets/a-2.png)'
    ]);
  });

  it('refuses for a document that has not been saved', async () => {
    const platform = new MemoryPlatform();
    await expect(storeImages(newDoc(), [file('a.png', 'image/png', [1])], platform)).rejects.toThrow(
      'Save the document before adding images.'
    );
    expect(platform.binaries.size).toBe(0);
  });

  it('passes storage failures on', async () => {
    const platform = new MemoryPlatform();
    platform.failNext = 'disk full';
    await expect(
      storeImages(openDoc('/w/doc.md', ''), [file('a.png', 'image/png', [1])], platform)
    ).rejects.toThrow('disk full');
  });
});
