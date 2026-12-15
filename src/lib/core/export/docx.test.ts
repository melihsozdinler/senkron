import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { unzip } from '../../../test/unzip';
import { escapeXml, linkAddress, renderDocx, type DocxOptions } from './docx';

const PNG_HEAD = [
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52
];
const png = (width: number, height: number) =>
  new Uint8Array([...PNG_HEAD, 0, 0, width >> 8, width & 255, 0, 0, height >> 8, height & 255, 8]);

async function parts(markdown: string, options: Partial<DocxOptions> = {}) {
  const archive = unzip(await renderDocx(markdown, { title: 'Doc', ...options }));
  const decoder = new TextDecoder();
  const text = new Map(archive.map((entry) => [entry.name, decoder.decode(entry.data)]));
  return {
    names: archive.map((entry) => entry.name),
    archive,
    text,
    body: (text.get('word/document.xml') ?? '').replace(/^[^]*<w:body>|<w:sectPr>[^]*$/g, ''),
    relations: text.get('word/_rels/document.xml.rels') ?? '',
    numbering: text.get('word/numbering.xml') ?? ''
  };
}

const body = async (markdown: string, options?: Partial<DocxOptions>) =>
  (await parts(markdown, options)).body;

/** The text of each paragraph, the way a reader of the file would see it. */
const paragraphs = (xml: string) =>
  [...xml.matchAll(/<w:p>([^]*?)<\/w:p>/g)].map(([, inner]) =>
    [...inner.matchAll(/<w:t [^>]*>([^<]*)<\/w:t>|<w:br\/>/g)]
      .map(([whole, text]) => (whole === '<w:br/>' ? '\n' : text))
      .join('')
  );

const run = (text: string, properties = '') =>
  `<w:r>${properties ? `<w:rPr>${properties}</w:rPr>` : ''}<w:t xml:space="preserve">${text}</w:t></w:r>`;

describe('escapeXml', () => {
  it('escapes markup and drops what XML cannot hold', () => {
    expect(escapeXml('a < b & "c" > d')).toBe('a &lt; b &amp; &quot;c&quot; &gt; d');
    expect(escapeXml('tab\there\nline\u0000\u0008\u000b\u001f￿!')).toBe('tab\there\nline!');
  });
});

describe('linkAddress', () => {
  it('keeps web and mail addresses, in a form Word accepts', () => {
    expect(linkAddress('https://example.com/a b')).toBe('https://example.com/a%20b');
    expect(linkAddress(' HTTP://example.com ')).toBe('http://example.com/');
    expect(linkAddress('mailto:a@b.co')).toBe('mailto:a@b.co');
  });

  it('refuses everything else', () => {
    for (const url of [
      'other.md',
      '#section',
      'javascript:alert(1)',
      'file:///etc/passwd',
      'http://',
      ''
    ]) {
      expect([url, linkAddress(url)]).toEqual([url, null]);
    }
  });
});

describe('renderDocx', () => {
  it('writes the parts of a Word file, content types first', async () => {
    const { names, text } = await parts('# Hello');
    expect(names).toEqual([
      '[Content_Types].xml',
      '_rels/.rels',
      'docProps/core.xml',
      'word/document.xml',
      'word/_rels/document.xml.rels',
      'word/numbering.xml',
      'word/styles.xml'
    ]);
    for (const xml of text.values()) expect(xml).toMatch(/^<\?xml version="1.0" encoding="UTF-8"/);
    expect(text.get('word/document.xml')).toContain('<w:pgSz w:w="11906" w:h="16838"/>');
    expect(text.get('word/styles.xml')).toContain('w:styleId="Heading6"');
    expect(text.get('_rels/.rels')).toContain('Target="word/document.xml"');
  });

  it('keeps the title in the properties of the file', async () => {
    const { text } = await parts('', { title: 'Q&A <1>' });
    expect(text.get('docProps/core.xml')).toContain('<dc:title>Q&amp;A &lt;1&gt;</dc:title>');
  });

  it('writes an empty document as one empty paragraph', async () => {
    expect(await body('')).toBe('<w:p/>');
    expect(await body('---\ntitle: x\n---\n\n<div>raw</div>\n\n[ref]: https://x.dev\n')).toBe(
      '<w:p/>'
    );
  });

  it('writes headings with the built-in styles', async () => {
    const xml = await body('# One\n\n### Three\n\n###### Six');
    expect(xml).toBe(
      `<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr>${run('One')}</w:p>` +
        `<w:p><w:pPr><w:pStyle w:val="Heading3"/></w:pPr>${run('Three')}</w:p>` +
        `<w:p><w:pPr><w:pStyle w:val="Heading6"/></w:pPr>${run('Six')}</w:p>`
    );
  });

  it('writes emphasis, also nested', async () => {
    const xml = await body('a *b **c** ~~d~~* `e<f>`');
    expect(xml).toBe(
      '<w:p>' +
        run('a ') +
        run('b ', '<w:i/>') +
        run('c', '<w:b/><w:i/>') +
        run(' ', '<w:i/>') +
        run('d', '<w:i/><w:strike/>') +
        run(' ') +
        run(
          'e&lt;f&gt;',
          '<w:rFonts w:ascii="Courier New" w:hAnsi="Courier New" w:cs="Courier New"/><w:shd w:val="clear" w:color="auto" w:fill="F4F4F4"/>'
        ) +
        '</w:p>'
    );
  });

  it('joins the lines of a paragraph and keeps hard breaks', async () => {
    expect(paragraphs(await body('one\ntwo\\\nthree<br>four <b>five</b>'))).toEqual([
      'one two\nthree\nfour five'
    ]);
  });

  it('links to the web, and writes other links as plain text', async () => {
    const { body: xml, relations } = await parts(
      'See [the **site**](https://example.com/?a=1&b=2), [ref][r], [notes](other.md) and [bad](javascript:x).\n\n[r]: mailto:a@b.co'
    );
    expect(xml).toContain(
      `<w:hyperlink r:id="rId1" w:history="1">${run('the ', '<w:rStyle w:val="Hyperlink"/>')}${run('site', '<w:rStyle w:val="Hyperlink"/><w:b/>')}</w:hyperlink>`
    );
    expect(xml).toContain(`<w:hyperlink r:id="rId2" w:history="1">`);
    expect(xml.match(/<w:hyperlink /g)).toHaveLength(2);
    expect(paragraphs(xml)).toEqual(['See the site, ref, notes and bad.']);
    expect(relations).toContain(
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="https://example.com/?a=1&amp;b=2" TargetMode="External"/>'
    );
    expect(relations).toContain('Target="mailto:a@b.co" TargetMode="External"');
    expect(relations).toContain('relationships/styles" Target="styles.xml"/>');
    expect(relations).toContain('relationships/numbering" Target="numbering.xml"/>');
    expect(relations).not.toContain('javascript');
  });

  it('writes bullet lists with their levels', async () => {
    const xml = await body('- a\n- b\n  - c\n\n    more\n');
    const item = (level: number, text: string) =>
      `<w:p><w:pPr><w:numPr><w:ilvl w:val="${level}"/><w:numId w:val="1"/></w:numPr><w:spacing w:after="60"/><w:ind w:left="${720 * (level + 1)}" w:hanging="360"/></w:pPr>${run(text)}</w:p>`;
    expect(xml).toBe(
      item(0, 'a') +
        item(0, 'b') +
        item(1, 'c') +
        // A second paragraph of an item lines up with its text and has no bullet.
        `<w:p><w:pPr><w:spacing w:after="60"/><w:ind w:left="1440"/></w:pPr>${run('more')}</w:p>`
    );
  });

  it('numbers each list on its own, from where it starts', async () => {
    const { body: xml, numbering } = await parts('1. a\n2. b\n\ntext\n\n7. c\n   1. d\n');
    expect(
      [...xml.matchAll(/<w:ilvl w:val="(\d)"\/><w:numId w:val="(\d+)"/g)].map(
        (m) => `${m[2]}@${m[1]}`
      )
    ).toEqual(['3@0', '3@0', '4@0', '5@1']);
    expect(numbering).toContain(
      '<w:num w:numId="3"><w:abstractNumId w:val="1"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride></w:num>'
    );
    expect(numbering).toContain(
      '<w:num w:numId="4"><w:abstractNumId w:val="1"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="7"/>'
    );
    expect(numbering).toContain(
      '<w:num w:numId="5"><w:abstractNumId w:val="1"/><w:lvlOverride w:ilvl="1"><w:startOverride w:val="1"/>'
    );
    // Definitions come before the lists that use them, as the format demands.
    expect(numbering.lastIndexOf('<w:abstractNum ')).toBeLessThan(numbering.indexOf('<w:num '));
  });

  it('writes task items with a box and no bullet', async () => {
    const xml = await body('- [x] done\n- [ ] open\n- plain\n');
    expect(paragraphs(xml)).toEqual(['☑ done', '☐ open', 'plain']);
    expect([...xml.matchAll(/<w:numId w:val="(\d)"/g)].map((m) => m[1])).toEqual(['2', '2', '1']);
  });

  it('hangs the marker on an empty paragraph when an item starts with something else', async () => {
    const xml = await body('- ```\n  code\n  ```\n-\n');
    expect(paragraphs(xml)).toEqual(['', 'code', '']);
    expect(xml.match(/<w:numPr>/g)).toHaveLength(2);
    expect(xml).toContain('<w:pStyle w:val="Code"/><w:spacing w:after="60"/><w:ind w:left="720"/>');
  });

  it('stops at the deepest level the format has', async () => {
    const deep = Array.from({ length: 11 }, (_, level) => `${'  '.repeat(level)}- l${level}`).join(
      '\n'
    );
    const levels = [...(await body(deep)).matchAll(/<w:ilvl w:val="(\d+)"/g)].map((m) =>
      Number(m[1])
    );
    expect(levels).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 8, 8]);
  });

  it('sets quotes in, with what they hold', async () => {
    const xml = await body('> one\n>\n> > two\n>\n> - item\n');
    expect(xml).toBe(
      `<w:p><w:pPr><w:pStyle w:val="Quote"/><w:ind w:left="480"/></w:pPr>${run('one')}</w:p>` +
        `<w:p><w:pPr><w:pStyle w:val="Quote"/><w:ind w:left="960"/></w:pPr>${run('two')}</w:p>` +
        `<w:p><w:pPr><w:pStyle w:val="Quote"/><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr><w:spacing w:after="60"/><w:ind w:left="1200" w:hanging="360"/></w:pPr>${run('item')}</w:p>`
    );
  });

  it('keeps the lines and spaces of code', async () => {
    const xml = await body('```js\nif (a < b) {\n  go();\n}\n```\n\n```\n```\n');
    expect(xml).toBe(
      `<w:p><w:pPr><w:pStyle w:val="Code"/></w:pPr>${run('if (a &lt; b) {')}<w:r><w:br/></w:r>${run('  go();')}<w:r><w:br/></w:r>${run('}')}</w:p>` +
        '<w:p><w:pPr><w:pStyle w:val="Code"/></w:pPr></w:p>'
    );
  });

  it('keeps formulas as they are written', async () => {
    const xml = await body('Euler: $e^{i\\pi}$ costs $5.\n\n$$\nx < y\n$$\n');
    expect(paragraphs(xml)).toEqual(['Euler: $e^{i\\pi}$ costs $5.', 'x &lt; y']);
    expect(xml).toContain('<w:pStyle w:val="Code"/>');
  });

  it('writes a rule as a line under an empty paragraph', async () => {
    expect(await body('---')).toBe(
      '<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="BFBFBF"/></w:pBdr></w:pPr></w:p>'
    );
  });

  it('writes tables with a header row, alignment and every cell', async () => {
    const xml = await body(
      '| Name | Qty | Note |\n|:--|--:|:-:|\n| **Pen** | 2 |\n| Ink | 10 | ok |\n'
    );
    expect(xml.match(/<w:tr>/g)).toHaveLength(3);
    expect(xml.match(/<w:tc>/g)).toHaveLength(9);
    expect(xml.match(/<w:tblHeader\/>/g)).toHaveLength(1);
    expect(xml).toContain('<w:tblW w:w="9024" w:type="dxa"/>');
    expect(xml).toContain(
      '<w:tblGrid><w:gridCol w:w="3008"/><w:gridCol w:w="3008"/><w:gridCol w:w="3008"/></w:tblGrid>'
    );
    expect(xml).toContain(
      `<w:tc><w:tcPr><w:tcW w:w="3008" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="F4F4F4"/></w:tcPr><w:p><w:pPr><w:spacing w:after="0"/><w:jc w:val="right"/></w:pPr>${run('Qty', '<w:b/>')}</w:p></w:tc>`
    );
    expect(xml).toContain(
      `<w:tc><w:tcPr><w:tcW w:w="3008" w:type="dxa"/></w:tcPr><w:p><w:pPr><w:spacing w:after="0"/><w:jc w:val="left"/></w:pPr>${run('Pen', '<w:b/>')}</w:p></w:tc>`
    );
    // The short row is filled up, and a paragraph follows the table.
    expect(xml).toContain('<w:jc w:val="center"/></w:pPr></w:p></w:tc></w:tr>');
    expect(xml.endsWith('</w:tbl><w:p></w:p>')).toBe(true);
  });

  it('sets a table in with the list or quote it is in', async () => {
    const xml = await body('> | a |\n> |---|\n> | b |\n');
    expect(xml).toContain('<w:tblW w:w="8546" w:type="dxa"/><w:tblInd w:w="480" w:type="dxa"/>');
    expect(xml).toContain(
      '<w:tcW w:w="8546" w:type="dxa"/></w:tcPr><w:p><w:pPr><w:spacing w:after="0"/></w:pPr>'
    );
  });

  it('embeds pictures at their size, scaled to the page', async () => {
    const asked: string[] = [];
    const {
      body: xml,
      names,
      archive,
      relations,
      text
    } = await parts(
      '![Small](a.png) ![Wide](<img/wide one.png>) ![Tall][t] ![Small](a.png)\n\n[t]: tall.png\n',
      {
        loadImage: async (target) => {
          asked.push(target);
          return (
            {
              'a.png': png(100, 50),
              'img/wide one.png': png(2000, 1000),
              'tall.png': png(100, 2000)
            }[target] ?? null
          );
        }
      }
    );
    expect(asked.sort()).toEqual(['a.png', 'img/wide one.png', 'tall.png']);
    expect(names.filter((name) => name.startsWith('word/media/'))).toEqual([
      'word/media/image1.png',
      'word/media/image2.png',
      'word/media/image3.png'
    ]);
    expect(archive.find((entry) => entry.name === 'word/media/image1.png')?.data).toEqual(
      png(100, 50)
    );
    expect(text.get('[Content_Types].xml')).toContain(
      '<Default Extension="png" ContentType="image/png"/>'
    );
    expect(relations).toContain('relationships/image" Target="media/image2.png"/>');
    expect(
      [...xml.matchAll(/<wp:extent cx="(\d+)" cy="(\d+)"\/>/g)].map((m) => [
        Number(m[1]),
        Number(m[2])
      ])
    ).toEqual([
      [952500, 476250],
      // As wide as the text, and as tall as fits a page.
      [5731510, 2865755],
      [400000, 8000000],
      [952500, 476250]
    ]);
    expect(xml).toContain('<wp:docPr id="2" name="Picture 2" descr="Wide"/>');
    expect([...xml.matchAll(/<a:blip r:embed="(rId\d)"\/>/g)].map((m) => m[1])).toEqual([
      'rId1',
      'rId2',
      'rId3',
      'rId1'
    ]);
  });

  it('names the pictures it cannot embed', async () => {
    const svg = new TextEncoder().encode('<svg/>');
    const xml = await body(
      '![Logo](logo.svg) ![](https://x.dev/p.png) ![Gone](gone.png) ![Broken](bad.png)',
      {
        loadImage: async (target) => {
          if (target === 'bad.png') throw new Error('unreadable');
          return target === 'logo.svg' ? svg : null;
        }
      }
    );
    expect(xml).not.toContain('<w:drawing>');
    expect(paragraphs(xml)).toEqual(['Logo https://x.dev/p.png Gone Broken']);
    expect(xml).toContain(run('Logo', '<w:i/>'));
    expect(paragraphs(await body('![Alt](a.png)'))).toEqual(['Alt']);
  });

  it('writes JPEG pictures under their usual extension', async () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xc0, 0, 11, 8, 0, 20, 0, 30, 3, 0, 0]);
    const { names, text } = await parts('![j](j.jpeg)', { loadImage: async () => jpeg });
    expect(names).toContain('word/media/image1.jpg');
    expect(text.get('[Content_Types].xml')).toContain(
      '<Default Extension="jpg" ContentType="image/jpeg"/>'
    );
  });

  it('lists the footnotes after the text, in the order they are mentioned', async () => {
    const xml = await body(
      'A[^b] B[^a] again[^b] missing[^zz].\n\n[^a]: First *note*.\n\n    Second paragraph.\n[^b]: See[^c].\n[^c]: - in a list\n[^unused]: Never mentioned.\n'
    );
    expect(paragraphs(xml)).toEqual([
      'A1 B2 again1 missing[^zz].',
      '',
      '1 See3.',
      '2 First note.',
      'Second paragraph.',
      '3 ',
      'in a list'
    ]);
    expect(xml).toContain(run('2', '<w:vertAlign w:val="superscript"/>'));
    expect(xml).not.toContain('Never mentioned');
  });

  it('writes no rule when there are no footnotes', async () => {
    expect(await body('Text.\n\n[^a]: Unused.')).not.toContain('<w:pBdr>');
  });

  it('gives the same file for the same document', async () => {
    const markdown = '# T\n\n1. a\n\n![p](p.png)\n';
    const options = { title: 'T', loadImage: async () => png(4, 4) };
    expect(await renderDocx(markdown, options)).toEqual(await renderDocx(markdown, options));
  });

  it('writes well-formed parts whatever the text is', async () => {
    const balanced = (xml: string) => {
      const open: string[] = [];
      for (const [, closing, name, selfClosing] of xml.matchAll(/<(\/?)([\w:]+)[^<>]*?(\/?)>/g)) {
        if (selfClosing) continue;
        if (!closing) open.push(name);
        else if (open.pop() !== name) return false;
      }
      return open.length === 0;
    };
    await fc.assert(
      fc.asyncProperty(fc.string({ maxLength: 200 }), async (markdown) => {
        const { text } = await parts(markdown, { title: markdown });
        for (const name of [
          'word/document.xml',
          'word/_rels/document.xml.rels',
          'docProps/core.xml'
        ]) {
          const xml = (text.get(name) ?? '').replace(/^<\?xml[^>]*\?>\n/, '');
          expect(xml).not.toMatch(/&(?!amp;|lt;|gt;|quot;)/);
          expect([name, balanced(xml)]).toEqual([name, true]);
        }
      }),
      { numRuns: 60 }
    );
  });
});

describe('notes in a Word document', () => {
  const markdown = 'Hello brave **new** world.\n\nSee [[Plan]].\n';
  const from = markdown.indexOf('brave');
  const notes = {
    title: 'Notes',
    notes: [
      { text: 'General note', quote: null, range: null },
      {
        text: 'Why <brave>?\nReally',
        quote: 'brave new',
        range: { from, to: markdown.indexOf(' world') },
        created: '2026-12-14T19:41:05.123Z'
      },
      { text: 'Lost', quote: 'gone  words', range: null, created: 'not a date' }
    ]
  };

  it('turns a comment on text into a Word comment on that text', async () => {
    const { names, text, body, relations } = await parts(markdown, { notes });
    expect(names).toContain('word/comments.xml');
    expect(body).toContain(
      '<w:commentRangeStart w:id="1"/>' +
        run('brave ') +
        run('new', '<w:b/>') +
        '<w:commentRangeEnd w:id="1"/><w:r><w:commentReference w:id="1"/></w:r>'
    );
    expect(text.get('word/comments.xml')).toContain(
      '<w:comment w:id="1" w:author="Senkron" w:initials="S" w:date="2026-12-14T19:41:05Z">' +
        `<w:p>${run('Why &lt;brave&gt;?')}</w:p><w:p>${run('Really')}</w:p></w:comment>`
    );
    expect(relations).toContain('relationships/comments" Target="comments.xml"');
    expect(text.get('[Content_Types].xml')).toContain('PartName="/word/comments.xml"');
  });

  it('lists the other notes under a heading at the end', async () => {
    const { body } = await parts(markdown, { notes });
    expect(body).toContain('<w:pStyle w:val="Heading2"/></w:pPr>' + run('Notes'));
    expect(paragraphs(body).slice(-2)).toEqual(['General note', '“gone words” Lost']);
  });

  it('adds no comments part without comments on text', async () => {
    const general = { title: 'Notes', notes: [notes.notes[0]] };
    const { names, text, body } = await parts(markdown, { notes: general });
    expect(names).not.toContain('word/comments.xml');
    expect(text.get('[Content_Types].xml')).not.toContain('comments');
    expect(paragraphs(body).slice(-2)).toEqual(['Notes', 'General note']);
    expect((await parts(markdown)).body).not.toContain('Notes');
  });

  it('writes document links as their words', async () => {
    expect(paragraphs(await body(markdown))).toContain('See Plan.');
  });
});
