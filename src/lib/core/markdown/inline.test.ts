import { describe, expect, it } from 'vitest';
import { parseInline, safeHref } from './inline';

const text = (value: string) => ({ type: 'text', text: value });

describe('parseInline', () => {
  it('returns plain text unchanged', () => {
    expect(parseInline('just words')).toEqual([text('just words')]);
    expect(parseInline('')).toEqual([]);
  });

  it('parses emphasis, strong and strikethrough', () => {
    expect(parseInline('a *b* **c** ~~d~~ e')).toEqual([
      text('a '),
      { type: 'em', children: [text('b')] },
      text(' '),
      { type: 'strong', children: [text('c')] },
      text(' '),
      { type: 'del', children: [text('d')] },
      text(' e')
    ]);
  });

  it('parses nested formatting', () => {
    expect(parseInline('**a *b* c**')).toEqual([
      {
        type: 'strong',
        children: [text('a '), { type: 'em', children: [text('b')] }, text(' c')]
      }
    ]);
  });

  it('parses code and math without formatting their contents', () => {
    expect(parseInline('`a*b*` and $x*y*z$')).toEqual([
      { type: 'code', text: 'a*b*' },
      text(' and '),
      { type: 'math', tex: 'x*y*z' }
    ]);
  });

  it('parses links and keeps only safe addresses', () => {
    expect(parseInline('[**docs**](https://x.dev "T")')).toEqual([
      {
        type: 'link',
        href: 'https://x.dev',
        children: [{ type: 'strong', children: [text('docs')] }]
      }
    ]);
    expect(parseInline('[x](javascript:alert(1))')[0]).toMatchObject({ type: 'link', href: null });
    expect(parseInline('<https://x.dev>')).toEqual([
      { type: 'link', href: 'https://x.dev', children: [text('https://x.dev')] }
    ]);
  });

  it('shows the alt text of an image and unescapes characters', () => {
    expect(parseInline('![logo](l.png) 5 \\* 3')).toEqual([
      text('logo'),
      text(' 5 '),
      text('*'),
      text(' 3')
    ]);
  });

  it('keeps other inline syntax as text', () => {
    expect(
      parseInline('a <b>c</b>')
        .map((n) => ('text' in n ? n.text : ''))
        .join('')
    ).toBe('a <b>c</b>');
  });

  it.each(['# heading', '- item', '> quote', '1. one'])(
    'shows block syntax "%s" as it is',
    (value) => {
      expect(parseInline(value)).toEqual([text(value)]);
    }
  );
});

describe('safeHref', () => {
  it.each(['https://a.b', 'HTTP://a.b', 'mailto:a@b.c', ' https://a.b '])('accepts %s', (url) => {
    expect(safeHref(url)).toBe(url.trim());
  });
  it.each(['javascript:alert(1)', 'data:text/html,x', 'file:///etc/passwd', '/relative'])(
    'rejects %s',
    (url) => {
      expect(safeHref(url)).toBeNull();
    }
  );
});
