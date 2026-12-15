import { describe, expect, it, vi } from 'vitest';
import { isSafeLink, renderDocument, renderText, wrapHtml } from './render';

const html = async (markdown: string, options = {}) =>
  (await renderDocument(markdown, 'Fallback', options)).html;

describe('renderDocument', () => {
  it('renders basic Markdown', async () => {
    const result = await html('# Title\n\nSome *em* and **strong** text.');
    expect(result).toContain('<h1>Title</h1>');
    expect(result).toContain('<em>em</em>');
    expect(result).toContain('<strong>strong</strong>');
  });

  it('takes the title from the first heading, else the fallback', async () => {
    expect((await renderDocument('intro\n\n# *Real* title\n\n# Second', 'x')).title).toBe(
      'Real title'
    );
    expect((await renderDocument('no heading', 'notes.md')).title).toBe('notes.md');
    expect((await renderDocument('#\n\ntext', 'notes.md')).title).toBe('notes.md');
  });

  it('renders GFM tables, task lists, strikethrough and autolinks', async () => {
    const result = await html(
      '| a | b |\n|:--|--:|\n| 1 | 2 |\n\n- [x] done\n- [ ] todo\n\n~~old~~ https://example.com'
    );
    expect(result).toContain('<table>');
    expect(result).toMatch(/<th[^>]*>a<\/th>/);
    expect(result).toMatch(/<input type="checkbox" checked disabled>/);
    expect(result).toContain('<del>old</del>');
    expect(result).toContain('<a href="https://example.com">');
  });

  it('highlights code in known languages and leaves others plain', async () => {
    const result = await html('```js\nconst a = 1;\n```\n\n```nolang\nx y\n```');
    expect(result).toContain('<span class="hljs-keyword">const</span>');
    expect(result).toContain('x y');
  });

  it('renders math as MathML that needs no stylesheet', async () => {
    const result = await html('Inline $a^2$.\n\n$$\nb = c\n$$');
    expect(result.match(/<math/g)).toHaveLength(2);
    expect(result).toContain('display="block"');
    expect(result).not.toContain('class="katex-html"');
  });

  it('agrees with the editor that prices are not math', async () => {
    const result = await html('It costs $5 and $10, but $x$ is math.');
    expect(result.match(/<math/g)).toHaveLength(1);
    expect(result).toContain('It costs $5 and $10');
  });

  it('shows a broken formula instead of failing', async () => {
    expect(await html('$\\frac{$')).toContain('\\frac{');
  });

  it('drops front matter and raw HTML', async () => {
    const result = await html('---\ntitle: x\n---\n\nText <script>alert(1)</script> <b>b</b>');
    expect(result).not.toContain('title: x');
    expect(result).not.toContain('<script>');
    expect(result).not.toContain('<b>');
    expect(result).toContain('Text');
  });

  it('embeds images through the loader', async () => {
    const loadImage = vi.fn(async (target: string) =>
      target === 'pic.png' ? 'data:image/png;base64,AAAA' : null
    );
    const result = await html(
      '![a](pic.png) ![b](https://x.dev/r.png) ![c](data:image/gif;base64,R0lG)',
      { loadImage }
    );
    expect(result).toContain('<img src="data:image/png;base64,AAAA" alt="a">');
    expect(result).toContain('src="https://x.dev/r.png"');
    expect(loadImage).toHaveBeenCalledTimes(2);
    expect(loadImage).not.toHaveBeenCalledWith(expect.stringMatching(/^data:/));
  });

  it('keeps the reference when an image cannot be loaded', async () => {
    const loadImage = async () => {
      throw new Error('missing');
    };
    expect(await html('![a](gone.png)', { loadImage })).toContain('<img src="gone.png" alt="a">');
    expect(await html('![a](pic.png)')).toContain('src="pic.png"');
  });

  it('replaces mermaid blocks with the drawn diagram', async () => {
    const renderDiagram = vi.fn(async () => '<svg viewBox="0 0 10 10"><g><text>A</text></g></svg>');
    const result = await html('before\n\n```mermaid\ngraph TD\n  A --> B\n```\n\nafter', {
      renderDiagram
    });
    expect(renderDiagram).toHaveBeenCalledWith('graph TD\n  A --> B');
    expect(result).toContain('<figure class="diagram"><svg viewBox="0 0 10 10">');
    expect(result).not.toContain('graph TD');
    expect(result.indexOf('before')).toBeLessThan(result.indexOf('<figure'));
    expect(result.indexOf('<figure')).toBeLessThan(result.indexOf('after'));
  });

  it('keeps a diagram as code when it cannot be drawn', async () => {
    const failing = async () => {
      throw new Error('syntax');
    };
    for (const renderDiagram of [failing, async () => null, undefined]) {
      const result = await html('```mermaid\ngraph TD\n```', { renderDiagram });
      expect(result).toContain('graph TD');
      expect(result).not.toContain('<figure');
    }
  });

  it('does not treat other code blocks as diagrams', async () => {
    const renderDiagram = vi.fn(async () => '<svg></svg>');
    await html('```js\nmermaid\n```\n\n    indented', { renderDiagram });
    expect(renderDiagram).not.toHaveBeenCalled();
  });
});

describe('wrapHtml', () => {
  it('produces one complete file with styles and no scripts', async () => {
    const file = wrapHtml(await renderDocument('# Hi\n\n```js\nlet a;\n```', 'x'));
    expect(file.startsWith('<!doctype html>')).toBe(true);
    expect(file).toContain('<title>Hi</title>');
    expect(file).toContain('<main class="senkron-doc">');
    expect(file).toContain('<style>');
    expect(file).not.toContain('<script');
    expect(file).not.toMatch(/<link[^>]+stylesheet/);
    expect(file).not.toMatch(/url\(/);
  });

  it('escapes the title', () => {
    expect(wrapHtml({ title: 'a <b> & "c"', html: '' })).toContain(
      '<title>a &lt;b&gt; &amp; &quot;c&quot;</title>'
    );
  });
});

describe('renderText', () => {
  it('strips the markup and keeps the structure readable', async () => {
    const text = await renderText(
      '---\nt: 1\n---\n\n# Title\n\nSome *em* and [a link](https://x.dev).\n\n- one\n- two\n\n> quote\n\n`code` and $x^2$'
    );
    expect(text).toBe('Title\n\nSome em and a link.\n\n- one\n- two\n\nquote\n\ncode and x^2\n');
  });

  it('writes numbers and task states for lists', async () => {
    expect(await renderText('3. three\n4. four')).toBe('3. three\n4. four\n');
    expect(await renderText('- [x] done\n- [ ] todo')).toBe('- [x] done\n- [ ] todo\n');
    expect(await renderText('1. first\n\n   more\n\n2. second')).toBe(
      '1. first\n\nmore\n\n2. second\n'
    );
  });

  it('separates every top-level block with a blank line', async () => {
    expect(await renderText('# Ideas\n\n1. One\n2. Two\n\n## Next\n\n```\ncode\n```\ntext')).toBe(
      'Ideas\n\n1. One\n2. Two\n\nNext\n\ncode\n\ntext\n'
    );
  });

  it('keeps code blocks and table cells', async () => {
    const text = await renderText('```js\nlet a = 1;\n```\n\n| a | b |\n|---|---|\n| 1 | 2 |');
    expect(text).toContain('let a = 1;');
    expect(text).toMatch(/a\s+b/);
    expect(text).toMatch(/1\s+2/);
  });

  it('returns a single newline for an empty document', async () => {
    expect(await renderText('')).toBe('\n');
  });
});

describe('link addresses', () => {
  it('keeps ordinary, relative and section links', async () => {
    const { html } = await renderDocument(
      '[a](https://example.com) [b](mailto:x@example.com) [c](other.md) [d](#part) [e](../x/y.md#z) <http://example.org>',
      'T'
    );
    for (const address of [
      'https://example.com',
      'mailto:x@example.com',
      'other.md',
      '#part',
      '../x/y.md#z',
      'http://example.org'
    ]) {
      expect(html).toContain(`href="${address}"`);
    }
  });

  it('drops addresses that could run code, however they are disguised', async () => {
    const { html } = await renderDocument(
      [
        '[a](javascript:alert(1))',
        '[b](JaVaScRiPt:alert(1))',
        '[c](data:text/html,<script>alert(1)</script>)',
        '[d](vbscript:x)',
        '[e](file:///etc/passwd)'
      ].join('\n\n'),
      'T'
    );
    expect(html).not.toContain('href');
    expect(html).toContain('<a>a</a>');

    // A tab written into the scheme is percent-encoded by the parser, which
    // leaves a harmless relative address rather than a script.
    const tabbed = await renderDocument('[x](<java\tscript:alert(1)>)', 'T');
    expect(tabbed.html).toContain('href="java%09script:alert(1)"');
  });

  it('judges addresses by their scheme', () => {
    expect(isSafeLink('HTTPS://x')).toBe(true);
    expect(isSafeLink('notes/a:b.md')).toBe(true);
    expect(isSafeLink(' java\nscript:x')).toBe(false);
    expect(isSafeLink('')).toBe(true);
  });
});

describe('web images', () => {
  const markdown =
    '![A chart](https://example.com/c.png) ![](http://t.example.org/p.gif?id=1) ![in](data:image/png;base64,AAAA)';

  it('are kept when exporting', async () => {
    const { html } = await renderDocument(markdown, 'T');
    expect(html).toContain('src="https://example.com/c.png"');
    expect(html).toContain('src="http://t.example.org/p.gif?id=1"');
  });

  it('are replaced by their description when they must not be fetched', async () => {
    const { html } = await renderDocument(markdown, 'T', { remoteImages: false });
    expect(html).not.toContain('example.com/c.png');
    expect(html).not.toContain('p.gif');
    expect(html).toContain('<span class="remote-image" title="example.com">A chart</span>');
    expect(html).toContain('<span class="remote-image" title="t.example.org">t.example.org</span>');
    // An image inside the document needs no network.
    expect(html).toContain('src="data:image/png;base64,AAAA"');
  });
});

describe('notes in a rendered document', () => {
  const markdown = '# Title\n\nHello brave new world.\n\nSee [[Plan|the plan]].\n';
  const from = markdown.indexOf('brave');
  const notes = {
    title: 'Notes',
    notes: [
      { text: 'General <b>note</b>\nsecond line', quote: null, range: null },
      { text: 'Why brave?', quote: 'brave new', range: { from, to: from + 9 } },
      { text: 'Lost', quote: 'gone  words', range: null }
    ]
  };

  it('marks the commented text and lists the notes at the end', async () => {
    const { html, title } = await renderDocument(markdown, 'x', { notes });
    expect(title).toBe('Title');
    expect(html).toContain(
      'Hello <mark class="note">brave new</mark><sup class="note-ref"><a href="#note-1">1</a></sup> world.'
    );
    expect(html).toContain('<section class="notes"><h2>Notes</h2>');
    expect(html).toContain('<ol><li id="note-1" value="1"><q>brave new</q> Why brave?</li></ol>');
    expect(html).toContain(
      '<ul><li>General &#x3C;b>note&#x3C;/b><br>second line</li><li><q>gone words</q> Lost</li></ul>'
    );
  });

  it('adds nothing without notes, and no list when there are none', async () => {
    expect((await renderDocument(markdown, 'x')).html).not.toContain('class="note');
    const empty = await renderDocument(markdown, 'x', { notes: { title: 'Notes', notes: [] } });
    expect(empty.html).not.toContain('<section');
  });

  it('does not take the heading of the notes for the title', async () => {
    const { title } = await renderDocument('plain text', 'fallback', { notes });
    expect(title).toBe('fallback');
  });

  it('writes document links as their words', async () => {
    expect((await renderDocument(markdown, 'x')).html).toContain('<p>See the plan.</p>');
    expect(await renderText(markdown)).toContain('See the plan.');
  });
});
