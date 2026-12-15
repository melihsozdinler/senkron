import { describe, expect, it } from 'vitest';
import { backlinks, findTags, hasTag, scanDocument, tagCounts, type Catalog } from './catalog';

describe('findTags', () => {
  it('finds tags, once each whatever their case', () => {
    expect(findTags('#Plan and #plan, (#work/alpha) #çalışma #İş\n\n#end-of_line.')).toEqual([
      'Plan',
      'work/alpha',
      'çalışma',
      'İş',
      'end-of_line'
    ]);
  });

  it('does not take headings, numbers, addresses or code for tags', () => {
    const text =
      '# Heading\n\n#1 a#b https://a.example/#top `#code` [x](#anchor)\n\n```\n#fenced\n```\n';
    expect(findTags(text)).toEqual([]);
  });

  it('drops what trails a tag', () => {
    expect(findTags('#a- #b/ #c2')).toEqual(['a', 'b', 'c2']);
  });

  it('is quick about text without any', () => {
    expect(findTags('nothing here')).toEqual([]);
  });
});

describe('scanDocument', () => {
  it('collects targets, names and tags', () => {
    expect(
      scanDocument(
        '[a](x/a.md) [a2](x/a.md#h) ![p](p.png) [[B]] [[B|b]] [w](https://w) #t',
        '/w/d.md'
      )
    ).toEqual({
      targets: ['/w/x/a.md', '/w/p.png'],
      wiki: ['B'],
      tags: ['t']
    });
  });
});

describe('catalog', () => {
  const files = ['/w/a.md', '/w/b.md', '/w/c.md', '/w/x/b.md'];
  const catalog: Catalog = {
    '/w/a.md': { targets: ['/w/b.md'], wiki: [], tags: ['Plan', 'work/alpha'] },
    '/w/b.md': { targets: ['/w/b.md'], wiki: ['a'], tags: ['plan'] },
    '/w/c.md': { targets: [], wiki: ['B', 'missing'], tags: ['work'] }
  };

  it('lists the documents that lead to one, by link or by name', () => {
    expect(backlinks(catalog, '/w/b.md', files)).toEqual(['/w/a.md', '/w/c.md']);
    expect(backlinks(catalog, '/w/a.md', files)).toEqual(['/w/b.md']);
    expect(backlinks(catalog, '/w/x/b.md', files)).toEqual([]);
  });

  it('counts the documents of each tag, the most used first', () => {
    expect(tagCounts(catalog)).toEqual([
      { tag: 'Plan', count: 2 },
      { tag: 'work', count: 1 },
      { tag: 'work/alpha', count: 1 }
    ]);
  });

  it('lets a tag stand for the ones under it', () => {
    expect(hasTag(catalog['/w/a.md'], 'WORK')).toBe(true);
    expect(hasTag(catalog['/w/a.md'], 'plan')).toBe(true);
    expect(hasTag(catalog['/w/a.md'], 'work/alpha')).toBe(true);
    expect(hasTag(catalog['/w/c.md'], 'work/alpha')).toBe(false);
    expect(hasTag(catalog['/w/c.md'], 'wor')).toBe(false);
    expect(hasTag(undefined, 'plan')).toBe(false);
  });
});
