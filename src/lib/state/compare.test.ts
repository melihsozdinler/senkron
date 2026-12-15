import { describe, expect, it } from 'vitest';
import { diffLines, diffStats } from '$lib/core/diff';
import type { Comparison } from './compare';
import { newDoc, openDoc } from '$lib/core/document';
import { MemoryPlatform } from '$lib/platform/memory';
import { compare, compareVersion } from './compare';

const linesOf = (result: Comparison | null) => diffLines(result!.other, result!.current);

const FILES = { '/w/a.md': '# A\r\n\r\nold line\r\n', '/w/b.md': '# B\n' };

describe('compare', () => {
  it('sets the editor text against the saved file, ignoring its line endings', async () => {
    const platform = new MemoryPlatform(FILES);
    const doc = openDoc('/w/a.md', FILES['/w/a.md']);
    const same = await compare(doc, 'saved', platform);
    expect(same).toMatchObject({ source: 'saved', name: 'a.md', path: '/w/a.md' });
    expect(diffStats(linesOf(same))).toEqual({ added: 0, removed: 0 });

    doc.text = '# A\n\nnew line\nmore\n';
    const changed = await compare(doc, 'saved', platform);
    expect(diffStats(linesOf(changed))).toEqual({ added: 2, removed: 1 });
    expect(linesOf(changed).find((line) => line.kind === 'removed')?.text).toBe('old line');
  });

  it('has nothing to compare an unsaved document with', async () => {
    expect(await compare(newDoc(), 'saved', new MemoryPlatform(FILES))).toBeNull();
  });

  it('compares with a picked file, the picked file being the old side', async () => {
    const platform = new MemoryPlatform(FILES, { file: '/w/b.md' });
    const result = await compare(openDoc('/w/a.md', '# A\n'), 'file', platform);
    expect(result).toMatchObject({ source: 'file', name: 'b.md' });
    expect(linesOf(result).map((line) => [line.kind, line.text])).toEqual([
      ['removed', '# B'],
      ['added', '# A']
    ]);
  });

  it('is null when the picker is cancelled and fails when the file cannot be read', async () => {
    const doc = openDoc('/w/a.md', '# A\n');
    expect(await compare(doc, 'file', new MemoryPlatform(FILES, { file: null }))).toBeNull();
    const missing = new MemoryPlatform(FILES, { file: '/w/gone.md' });
    await expect(compare(doc, 'file', missing)).rejects.toThrow('No such file');
  });
});

describe('compareVersion', () => {
  it('sets the editor text against an earlier version, ignoring its line endings', async () => {
    const platform = new MemoryPlatform(FILES);
    await platform.saveVersion('/w/a.md', '# A\r\n\r\nolder line\r\n', true);
    const [version] = await platform.listVersions('/w/a.md');
    const doc = openDoc('/w/a.md', FILES['/w/a.md']);
    const result = await compareVersion(doc, version, 'Yesterday', platform);
    expect(result).toMatchObject({ source: 'version', name: 'Yesterday', path: '/w/a.md' });
    expect(result!.other).toBe('# A\n\nolder line\n');
    expect(diffStats(linesOf(result))).toEqual({ added: 1, removed: 1 });
  });

  it('has no versions for a document without a file, and fails for one that is gone', async () => {
    const platform = new MemoryPlatform(FILES);
    expect(await compareVersion(newDoc(), { id: 1, size: 0 }, 'x', platform)).toBeNull();
    const doc = openDoc('/w/a.md', FILES['/w/a.md']);
    await expect(compareVersion(doc, { id: 1, size: 0 }, 'x', platform)).rejects.toThrow(
      'No such version'
    );
  });
});
