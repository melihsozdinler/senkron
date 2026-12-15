import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  encodeTarget,
  findLinks,
  linkedPath,
  linkedPaths,
  relink,
  resolveWiki,
  wikiHeading,
  wikiName
} from './links';
import { relativePath, resolvePath, stem } from './paths';

const FILES = ['/w/plan.md', '/w/notes/plan.md', '/w/notes/ideas.md', '/w/İstanbul.md'];

describe('findLinks', () => {
  it('finds links, images, reference definitions and document links', () => {
    const text = 'A [a](one.md "t") ![i](<my pic.png>) [[Plan#Top|the plan]]\n\n[ref]: two.md\n';
    expect(findLinks(text).map((link) => [link.kind, link.target])).toEqual([
      ['link', 'one.md'],
      ['image', '<my pic.png>'],
      ['wiki', 'Plan#Top'],
      ['link', 'two.md']
    ]);
  });

  it('gives the place of each target', () => {
    const text = 'See [a](one.md) and [[Two]].';
    for (const link of findLinks(text)) expect(text.slice(link.from, link.to)).toBe(link.target);
  });

  it('leaves code and bare addresses alone', () => {
    const text = '`[a](x.md)` <https://a.example>\n\n```\n[[Plan]]\n```\n';
    expect(findLinks(text)).toEqual([]);
  });

  it('does not take brackets across lines or empty names for a document link', () => {
    expect(findLinks('[[ ]] [[a\nb]] [[a[b]]')).toEqual([]);
  });
});

describe('linkedPath', () => {
  it('resolves a relative address against the document', () => {
    expect(linkedPath('../a%20b.md#top', '/w/notes/x.md')).toBe('/w/a b.md');
    expect(linkedPath('<my pic.png>', '/w/x.md')).toBe('/w/my pic.png');
  });

  it('has nothing for the web, a heading or an absolute path', () => {
    for (const target of [
      'https://a.example/x.md',
      '#top',
      'mailto:a@b.c',
      '//host/x',
      '/abs.md'
    ]) {
      expect(linkedPath(target, '/w/x.md')).toBeNull();
    }
  });
});

describe('document links', () => {
  it('splits a name from its heading', () => {
    expect(wikiName(' Plan #Top ')).toBe('Plan');
    expect(wikiHeading('Plan# Top ')).toBe('Top');
    expect(wikiHeading('Plan#')).toBeNull();
    expect(wikiHeading('Plan')).toBeNull();
  });

  it('finds a document by name, ignoring case and the extension', () => {
    expect(resolveWiki('IDEAS', null, FILES)).toBe('/w/notes/ideas.md');
    expect(resolveWiki('ideas.md', null, FILES)).toBe('/w/notes/ideas.md');
    expect(resolveWiki('istanbul', null, FILES)).toBe('/w/İstanbul.md');
    expect(resolveWiki('missing', null, FILES)).toBeNull();
    expect(resolveWiki('  ', null, FILES)).toBeNull();
  });

  it('prefers the document beside the one that links, then the one nearest the top', () => {
    expect(resolveWiki('plan', '/w/notes/ideas.md', FILES)).toBe('/w/notes/plan.md');
    expect(resolveWiki('plan', '/w/other/x.md', FILES)).toBe('/w/plan.md');
    expect(resolveWiki('notes/plan', '/w/x.md', FILES)).toBe('/w/notes/plan.md');
  });

  it('lists what a document points at, each file once', () => {
    const text = '[a](notes/ideas.md) [[ideas]] [[plan]] ![p](pic.png) [w](https://a.example)';
    expect(linkedPaths(text, '/w/x.md', FILES)).toEqual([
      '/w/notes/ideas.md',
      '/w/plan.md',
      '/w/pic.png'
    ]);
  });
});

describe('relink', () => {
  const move = (from: string, to: string) => ({ from, to, files: FILES });

  it('points other documents at a file that moved', () => {
    const text = '[a](notes/ideas.md#top) and ![p](notes/pic.png)';
    expect(
      relink(text, '/w/x.md', '/w/x.md', move('/w/notes/ideas.md', '/w/done/old ideas.md'))
    ).toBe('[a](done/old%20ideas.md#top) and ![p](notes/pic.png)');
  });

  it('follows a folder that was renamed', () => {
    const text = '[a](notes/ideas.md) [b](<notes/my pic.png>)';
    expect(relink(text, '/w/x.md', '/w/x.md', move('/w/notes', '/w/archive'))).toBe(
      '[a](archive/ideas.md) [b](<archive/my pic.png>)'
    );
  });

  it('rebases the links of a document that changed folder', () => {
    const text = '[a](ideas.md) ![p](assets/p.png) [w](https://a.example) [h](#top)';
    expect(
      relink(text, '/w/notes/plan.md', '/w/plan2.md', move('/w/notes/plan.md', '/w/plan2.md'))
    ).toBe('[a](notes/ideas.md) ![p](notes/assets/p.png) [w](https://a.example) [h](#top)');
  });

  it('leaves the links between documents that moved together', () => {
    const text = '[a](ideas.md) [up](../plan.md)';
    expect(
      relink(
        text,
        '/w/notes/plan.md',
        '/w/deep/archive/plan.md',
        move('/w/notes', '/w/deep/archive')
      )
    ).toBe('[a](ideas.md) [up](../../plan.md)');
  });

  it('renames document links, keeping folder, heading and label', () => {
    const text = '[[ideas]] [[notes/Ideas.md#Top|see]] [[plan]]';
    expect(
      relink(text, '/w/x.md', '/w/x.md', move('/w/notes/ideas.md', '/w/notes/thoughts.md'))
    ).toBe('[[thoughts]] [[notes/thoughts.md#Top|see]] [[plan]]');
  });

  it('renames only the links that meant the renamed document', () => {
    const text = '[[plan]]';
    const renamed = move('/w/notes/plan.md', '/w/notes/roadmap.md');
    expect(relink(text, '/w/x.md', '/w/x.md', renamed)).toBe('[[plan]]');
    expect(relink(text, '/w/notes/ideas.md', '/w/notes/ideas.md', renamed)).toBe('[[roadmap]]');
  });

  it('keeps document links when a document only changes folder', () => {
    const text = '[[ideas]]';
    expect(relink(text, '/w/x.md', '/w/x.md', move('/w/notes/ideas.md', '/w/ideas.md'))).toBe(text);
  });

  it('changes nothing in a text without links to what moved', () => {
    fc.assert(
      fc.property(fc.string(), (text) => {
        expect(relink(text, '/w/x.md', '/w/x.md', move('/w/zzz/q.md', '/w/zzz/r.md'))).toBe(text);
      })
    );
  });
});

describe('paths for links', () => {
  it('writes characters that would end an address as codes', () => {
    expect(encodeTarget('a b/(c)#d?e%.md')).toBe('a%20b/%28c%29%23d%3Fe%25.md');
    expect(encodeTarget('ğüş/ö.md')).toBe('ğüş/ö.md');
  });

  it('finds the way from a folder to a file', () => {
    expect(relativePath('/w', '/w/a.md')).toBe('a.md');
    expect(relativePath('/w/x/y', '/w/a.md')).toBe('../../a.md');
    expect(relativePath('/w/x', '/w/y/a.md')).toBe('../y/a.md');
    expect(relativePath('C:\\w\\x', 'C:\\w\\a.md')).toBe('../a.md');
    expect(relativePath('C:\\w', 'D:\\a.md')).toBe('D:\\a.md');
  });

  it('leads back to the same file', () => {
    const segment = fc.stringMatching(/^[a-z]{1,4}$/);
    fc.assert(
      fc.property(
        fc.array(segment, { maxLength: 4 }),
        fc.array(segment, { minLength: 1, maxLength: 4 }),
        (dir, file) => {
          const from = `/${['w', ...dir].join('/')}`;
          const to = `/${['w', ...file].join('/')}`;
          expect(resolvePath(from, relativePath(from, to))).toBe(to);
        }
      )
    );
  });

  it('names a file without its extension', () => {
    expect(stem('/w/notes/plan.md')).toBe('plan');
    expect(stem('.hidden')).toBe('.hidden');
    expect(stem('a.b.md')).toBe('a.b');
  });
});
