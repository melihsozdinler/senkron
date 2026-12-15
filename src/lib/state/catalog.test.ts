import { describe, expect, it } from 'vitest';
import { MemoryPlatform } from '$lib/platform/memory';
import { MAX_CATALOG_FILES, WorkspaceCatalog } from './catalog.svelte';

const FILES = { '/w/a.md': '[b](b.md) #one', '/w/b.md': '[[a]] #two' };

describe('WorkspaceCatalog', () => {
  it('reads what every document says', async () => {
    const catalog = new WorkspaceCatalog(new MemoryPlatform(FILES));
    await catalog.sync(['/w/a.md', '/w/b.md']);
    expect(catalog.docs).toEqual({
      '/w/a.md': { targets: ['/w/b.md'], wiki: [], tags: ['one'] },
      '/w/b.md': { targets: [], wiki: ['a'], tags: ['two'] }
    });
    expect(catalog.partial).toBe(false);
  });

  it('reads a document once, unless asked again, and forgets the ones that went', async () => {
    const platform = new MemoryPlatform(FILES);
    const catalog = new WorkspaceCatalog(platform);
    await catalog.sync(['/w/a.md', '/w/b.md']);
    platform.files.set('/w/a.md', '#changed');
    platform.files.set('/w/c.md', '#three');
    await catalog.sync(['/w/a.md', '/w/c.md']);
    expect(Object.keys(catalog.docs)).toEqual(['/w/a.md', '/w/c.md']);
    expect(catalog.docs['/w/a.md'].tags).toEqual(['one']);
    catalog.invalidate();
    // A list that is overtaken does not use up the request to read again.
    const overtaken = catalog.sync(['/w/a.md', '/w/c.md']);
    await Promise.all([overtaken, catalog.sync(['/w/a.md', '/w/c.md'])]);
    expect(catalog.docs['/w/a.md'].tags).toEqual(['changed']);
    platform.files.set('/w/a.md', '#later');
    await catalog.sync(['/w/a.md', '/w/c.md']);
    expect(catalog.docs['/w/a.md'].tags).toEqual(['changed']);
  });

  it('leaves out a document that cannot be read', async () => {
    const catalog = new WorkspaceCatalog(new MemoryPlatform(FILES));
    await catalog.sync(['/w/a.md', '/w/gone.md']);
    expect(Object.keys(catalog.docs)).toEqual(['/w/a.md']);
  });

  it('gives way to a newer list', async () => {
    const catalog = new WorkspaceCatalog(new MemoryPlatform(FILES));
    const first = catalog.sync(['/w/a.md', '/w/b.md']);
    const second = catalog.sync(['/w/b.md']);
    await Promise.all([first, second]);
    expect(Object.keys(catalog.docs)).toEqual(['/w/b.md']);
  });

  it('takes the text of a saved document as it is', () => {
    const catalog = new WorkspaceCatalog(new MemoryPlatform());
    catalog.update('/w/a.md', '#fresh [[b]]');
    expect(catalog.docs['/w/a.md']).toEqual({ targets: [], wiki: ['b'], tags: ['fresh'] });
  });

  it('stops at a limit in a very large folder', async () => {
    const catalog = new WorkspaceCatalog(new MemoryPlatform());
    await catalog.sync(
      Array.from({ length: MAX_CATALOG_FILES + 1 }, (_, index) => `/w/${index}.md`)
    );
    expect(catalog.partial).toBe(true);
  });
});
