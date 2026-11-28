import { describe, expect, it, vi } from 'vitest';
import { newDoc, openDoc } from '$lib/core/document';
import { MemoryPlatform } from '$lib/platform/memory';
import {
  copyRichText,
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
    expect((await renderForExport(openDoc('/w/notes/todo.md', 'text'), context)).title).toBe('todo');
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
