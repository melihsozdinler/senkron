import { docName, type Doc } from '$lib/core/document';
import { imageMimeType, toDataUri } from '$lib/core/export/assets';
import type { RenderedDocument, RenderOptions } from '$lib/core/export/render';
import { resolveImageSource } from '$lib/core/images';
import { basename, dirname } from '$lib/core/paths';
import type { FileKind, Platform } from '$lib/platform/port';
import { t } from './i18n.svelte';

export interface ExportContext {
  platform: Platform;
  /** Draws a mermaid diagram as SVG; only available where there is a browser. */
  renderDiagram?: RenderOptions['renderDiagram'];
}

// The renderer is sizeable and only needed when exporting.
const loadRenderer = () => import('$lib/core/export/render');

/** `notes.md` -> `notes.html` */
export function exportName(doc: Doc, extension: string): string {
  return `${docName(doc).replace(/\.(md|markdown|mdx|mdown)$/i, '')}.${extension}`;
}

/** Renders the document with local images embedded and diagrams drawn. */
export async function renderForExport(doc: Doc, context: ExportContext): Promise<RenderedDocument> {
  const { renderDocument } = await loadRenderer();
  return renderDocument(doc.text, exportName(doc, '').slice(0, -1), renderOptions(doc, context));
}

function renderOptions(doc: Doc, context: ExportContext): RenderOptions {
  return {
    renderDiagram: context.renderDiagram,
    async loadImage(target) {
      const source = resolveImageSource(target, doc.path);
      if (source.kind !== 'file') return null;
      const mimeType = imageMimeType(source.path);
      if (mimeType === null) return null;
      return toDataUri(await context.platform.readBinaryFile(source.path), mimeType);
    }
  };
}

/** Renders a piece of Markdown as the document would show it, as an HTML fragment. */
export async function renderFragment(
  markdown: string,
  doc: Doc,
  context: ExportContext
): Promise<string> {
  const { renderDocument } = await loadRenderer();
  // Shown inside the app, so nothing is fetched from the web for it.
  const options = { ...renderOptions(doc, context), remoteImages: false };
  return (await renderDocument(markdown, '', options)).html;
}

async function saveAs(
  doc: Doc,
  context: ExportContext,
  kind: FileKind,
  extension: string,
  contents: () => Promise<string>
): Promise<string | null> {
  const folder = doc.path === null ? null : dirname(doc.path);
  const path = await context.platform.pickSavePath(exportName(doc, extension), folder, kind);
  if (path === null) return null;
  await context.platform.writeTextFile(path, await contents());
  return t('export.saved', { name: basename(path) });
}

/** Each export resolves to a message for the user, or null when cancelled. */

export function exportHtml(doc: Doc, context: ExportContext): Promise<string | null> {
  return saveAs(doc, context, 'html', 'html', async () => {
    const { wrapHtml } = await loadRenderer();
    return wrapHtml(await renderForExport(doc, context));
  });
}

export function exportText(doc: Doc, context: ExportContext): Promise<string | null> {
  return saveAs(doc, context, 'text', 'txt', async () => (await loadRenderer()).renderText(doc.text));
}

export async function copyRichText(doc: Doc, context: ExportContext): Promise<string | null> {
  const { renderText } = await loadRenderer();
  const rendered = await renderForExport(doc, context);
  await context.platform.copyRich(rendered.html, await renderText(doc.text));
  return t('export.copied');
}

/**
 * Prints the document. `mount` puts the rendered HTML into the page's
 * print-only area and resolves once it is in the DOM.
 */
export async function printDocument(
  doc: Doc,
  context: ExportContext,
  mount: (html: string) => Promise<void>
): Promise<string | null> {
  await mount((await renderForExport(doc, context)).html);
  await context.platform.print();
  return null;
}
