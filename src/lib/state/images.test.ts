import { describe, expect, it } from 'vitest';
import { newDoc, openDoc } from '$lib/core/document';
import { MemoryPlatform } from '$lib/platform/memory';
import { openImage, saveEdited, storeImages, type ImageFile } from './images';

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
    await expect(
      storeImages(newDoc(), [file('a.png', 'image/png', [1])], platform)
    ).rejects.toThrow('Save the document before adding images.');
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

describe('image tools', () => {
  const setup = () => {
    const platform = new MemoryPlatform();
    platform.binaries.set('/w/notes/assets/photo.png', new Uint8Array([1, 2, 3]));
    return { platform, doc: openDoc('/w/notes/doc.md', '![p](assets/photo.png)') };
  };

  it('reads the image a target refers to', async () => {
    const { platform, doc } = setup();
    const image = await openImage(doc, 'assets/photo.png', platform);
    expect(image).toMatchObject({
      target: 'assets/photo.png',
      path: '/w/notes/assets/photo.png',
      name: 'photo.png',
      mimeType: 'image/png',
      bytes: new Uint8Array([1, 2, 3])
    });
    expect(image.url).toBe(platform.assetUrl('/w/notes/assets/photo.png'));
  });

  it('refuses images it cannot edit and reports ones it cannot read', async () => {
    const { platform, doc } = setup();
    await expect(openImage(doc, 'https://example.com/a.png', platform)).rejects.toThrow(
      'This image could not be opened.'
    );
    await expect(openImage(doc, 'assets/logo.svg', platform)).rejects.toThrow();
    await expect(openImage(newDoc(), 'assets/photo.png', platform)).rejects.toThrow();
    await expect(openImage(doc, 'assets/missing.png', platform)).rejects.toThrow('No such file');
  });

  it('saves a copy beside the original and points the target at it', async () => {
    const { platform, doc } = setup();
    const image = await openImage(doc, 'assets/photo.png', platform);

    expect(await saveEdited(image, new Uint8Array([9]), 'jpeg', platform)).toBe('assets/photo.jpg');
    expect(platform.binaries.get('/w/notes/assets/photo.jpg')).toEqual(new Uint8Array([9]));

    expect(await saveEdited(image, new Uint8Array([8]), 'png', platform)).toBe(
      'assets/photo-2.png'
    );
    expect(platform.binaries.get('/w/notes/assets/photo.png')).toEqual(new Uint8Array([1, 2, 3]));
    expect(platform.binaries.get('/w/notes/assets/photo-2.png')).toEqual(new Uint8Array([8]));
  });

  it('passes on a failure to write', async () => {
    const { platform, doc } = setup();
    const image = await openImage(doc, 'assets/photo.png', platform);
    platform.failNext = 'disk full';
    await expect(saveEdited(image, new Uint8Array([9]), 'png', platform)).rejects.toThrow(
      'disk full'
    );
  });
});
