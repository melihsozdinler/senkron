import { describe, expect, it, vi } from 'vitest';
import { newDoc, openDoc } from '$lib/core/document';
import { MemoryPlatform } from '$lib/platform/memory';
import { unzip } from '../../test/unzip';
import {
  copyRichText,
  exportDocx,
  exportHtml,
  exportName,
  exportText,
  printDocument,
  renderForExport
} from './exporter';

const MARKDOWN = '# Report\n\nText with ![pic](img/p.png) and ![web](https://x.dev/w.png).\n';

function setup(markdown = MARKDOWN) {
  const platform = new MemoryPlatform({ '/w/notes/report.md': markdown }, { folder: '/w' });
  platform.binaries.set('/w/notes/img/p.png', new Uint8Array([1, 2, 3]));
  return { platform, doc: openDoc('/w/notes/report.md', markdown), context: { platform } };
}

describe('exportName', () => {
  it('swaps the Markdown extension', () => {
    expect(exportName(openDoc('/w/notes.md', ''), 'html')).toBe('notes.html');
    expect(exportName(openDoc('/w/Read.Me.MARKDOWN', ''), 'txt')).toBe('Read.Me.txt');
    expect(exportName(openDoc('/w/plain', ''), 'html')).toBe('plain.html');
    expect(exportName(newDoc(), 'html')).toBe('Untitled.html');
  });
});

describe('renderForExport', () => {
  it('embeds local images and leaves web images as links', async () => {
    const { doc, context } = setup();
    const { html, title } = await renderForExport(doc, context);
    expect(title).toBe('Report');
    expect(html).toContain('src="data:image/png;base64,AQID"');
    expect(html).toContain('src="https://x.dev/w.png"');
  });

  it('uses the file name as the title when there is no heading', async () => {
    const { context } = setup();
    expect((await renderForExport(openDoc('/w/notes/todo.md', 'text'), context)).title).toBe(
      'todo'
    );
  });

  it('leaves images it cannot embed as written', async () => {
    const { context } = setup();
    const doc = openDoc('/w/notes/x.md', '![a](missing.png) ![b](data.bin) ![c](rel.png)');
    const { html } = await renderForExport(doc, context);
    expect(html).toContain('src="missing.png"');
    expect(html).toContain('src="data.bin"');

    const unsaved = newDoc();
    unsaved.text = '![c](rel.png)';
    expect((await renderForExport(unsaved, context)).html).toContain('src="rel.png"');
  });

  it('draws diagrams with the given renderer', async () => {
    const { platform } = setup();
    const renderDiagram = vi.fn(async () => '<svg><text>D</text></svg>');
    const doc = openDoc('/w/d.md', '```mermaid\ngraph TD\n```');
    const { html } = await renderForExport(doc, { platform, renderDiagram });
    expect(html).toContain('<figure class="diagram"><svg>');
  });
});

describe('exportHtml', () => {
  it('saves one complete HTML file next to the document', async () => {
    const { platform, doc, context } = setup();
    expect(await exportHtml(doc, context)).toBe('Exported report.html');
    expect(platform.saveDialogs).toEqual([
      { suggestedName: 'report.html', folder: '/w/notes', kind: 'html' }
    ]);
    const file = platform.files.get('/w/notes/report.html') ?? '';
    expect(file.startsWith('<!doctype html>')).toBe(true);
    expect(file).toContain('<title>Report</title>');
    expect(file).toContain('data:image/png;base64,AQID');
  });

  it('writes nothing when the dialog is cancelled', async () => {
    const { platform, doc, context } = setup();
    platform.options.savePath = null;
    expect(await exportHtml(doc, context)).toBeNull();
    expect(platform.writes).toEqual([]);
  });

  it('offers no folder for an unsaved document', async () => {
    const { platform, context } = setup();
    await exportHtml(newDoc(), context);
    expect(platform.saveDialogs[0]).toMatchObject({ suggestedName: 'Untitled.html', folder: null });
  });

  it('passes write failures on', async () => {
    const { platform, doc, context } = setup('plain');
    platform.failNext = 'disk full';
    await expect(exportHtml(doc, context)).rejects.toThrow('disk full');
  });
});

describe('exportText', () => {
  it('saves the text without markup', async () => {
    const { platform, context } = setup();
    const doc = openDoc('/w/notes/report.md', '# Title\n\nSome **bold** text.\n');
    expect(await exportText(doc, context)).toBe('Exported report.txt');
    expect(platform.files.get('/w/notes/report.txt')).toBe('Title\n\nSome bold text.\n');
    expect(platform.saveDialogs[0].kind).toBe('text');
  });
});

describe('copyRichText', () => {
  it('puts the HTML and a plain-text version on the clipboard', async () => {
    const { platform, context } = setup();
    const doc = openDoc('/w/a.md', '# Hi\n\n**bold**');
    expect(await copyRichText(doc, context)).toBe('Copied as rich text');
    expect(platform.clipboard?.html).toContain('<h1>Hi</h1>');
    expect(platform.clipboard?.html).not.toContain('<html');
    expect(platform.clipboard?.text).toBe('Hi\n\nbold\n');
  });
});

describe('printDocument', () => {
  it('mounts the rendered document before opening the print dialog', async () => {
    const { platform, doc, context } = setup();
    const order: string[] = [];
    platform.options.print = () => void order.push('print');
    const mount = vi.fn(async (html: string) => {
      expect(html).toContain('<h1>Report</h1>');
      order.push('mount');
    });
    expect(await printDocument(doc, context, mount)).toBeNull();
    expect(order).toEqual(['mount', 'print']);
    expect(platform.printed).toBe(1);
  });
});

describe('exportDocx', () => {
  const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52];
  const png = new Uint8Array([...PNG, 0, 0, 0, 8, 0, 0, 0, 4, 8]);
  const media = (platform: MemoryPlatform, path: string) =>
    unzip(platform.binaries.get(path) as Uint8Array)
      .filter((entry) => entry.name.startsWith('word/media/'))
      .map((entry) => [entry.name, entry.data]);

  it('saves a Word file beside the document, with its pictures inside', async () => {
    const { platform, doc, context } = setup();
    platform.binaries.set('/w/notes/img/p.png', png);
    expect(await exportDocx(doc, context)).toBe('Exported report.docx');
    expect(platform.saveDialogs).toEqual([
      { suggestedName: 'report.docx', folder: '/w/notes', kind: 'docx' }
    ]);
    const entries = unzip(platform.binaries.get('/w/notes/report.docx') as Uint8Array);
    const read = (name: string) =>
      new TextDecoder().decode(entries.find((entry) => entry.name === name)?.data);
    expect(read('word/document.xml')).toContain('<w:pStyle w:val="Heading1"/>');
    expect(read('docProps/core.xml')).toContain('<dc:title>report</dc:title>');
    // The picture on the web is not fetched; the one beside the document is embedded.
    expect(media(platform, '/w/notes/report.docx')).toEqual([['word/media/image1.png', png]]);
    expect(platform.writes).toEqual([]);
  });

  it('embeds pictures written into the document, and skips what it cannot read', async () => {
    const data = `data:image/png;base64,${btoa(String.fromCharCode(...png))}`;
    const markdown = `![in](${data}) ![bad](data:image/png;base64,%%%) ![text](data:image/svg+xml,<svg/>) ![gone](gone.png)`;
    const platform = new MemoryPlatform({}, { folder: '/w' });
    const doc = newDoc();
    doc.text = markdown;
    expect(await exportDocx(doc, { platform })).toBe('Exported Untitled.docx');
    expect(platform.saveDialogs[0]).toMatchObject({ suggestedName: 'Untitled.docx', folder: null });
    expect(media(platform, '/w/Untitled.docx')).toEqual([['word/media/image1.png', png]]);
  });

  it('writes nothing when the dialog is cancelled, and reports a failed write', async () => {
    const { platform, doc, context } = setup();
    platform.options.savePath = null;
    expect(await exportDocx(doc, context)).toBeNull();
    expect(platform.binaries.has('/w/notes/report.docx')).toBe(false);

    platform.options.savePath = '/w/out.docx';
    platform.writeBinaryFile = async () => {
      throw new Error('disk full');
    };
    await expect(exportDocx(doc, context)).rejects.toThrow('disk full');
  });
});

describe('notes in exports', () => {
  const from = MARKDOWN.indexOf('Text');
  const notes = {
    title: 'Notes',
    notes: [{ text: 'Check this', quote: 'Text', range: { from, to: from + 4 } }]
  };

  it('go into the HTML file, the copy and the print when asked for', async () => {
    const { platform, doc, context } = setup();
    await exportHtml(doc, context, notes);
    expect(platform.files.get('/w/notes/report.html')).toContain('<mark class="note">Text</mark>');
    await copyRichText(doc, context, notes);
    expect(platform.clipboard?.html).toContain('Check this');
    expect(platform.clipboard?.text).not.toContain('Check this');
    let printed = '';
    await printDocument(doc, context, async (html) => void (printed = html), notes);
    expect(printed).toContain('<section class="notes">');
  });

  it('go into the Word file as comments', async () => {
    const { platform, doc, context } = setup();
    await exportDocx(doc, context, notes);
    const names = unzip(platform.binaries.get('/w/notes/report.docx') as Uint8Array).map(
      (entry) => entry.name
    );
    expect(names).toContain('word/comments.xml');
  });

  it('stay out when not asked for', async () => {
    const { platform, doc, context } = setup();
    await exportHtml(doc, context);
    expect(platform.files.get('/w/notes/report.html')).not.toContain('class="note');
  });
});
