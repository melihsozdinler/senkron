import type { Element, ElementContent, Root } from 'hast';
import { fromHtml } from 'hast-util-from-html';
import { toString } from 'hast-util-to-string';
import { toText } from 'hast-util-to-text';
import rehypeHighlight from 'rehype-highlight';
import rehypeKatex from 'rehype-katex';
import rehypeStringify from 'rehype-stringify';
import remarkFrontmatter from 'remark-frontmatter';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import { unified } from 'unified';
import { visit } from 'unist-util-visit';
import { remoteHost } from '../images';
import { escapeStrayDollars } from '../markdown/syntax';
import {
  markNotes,
  offsetMapper,
  orderNotes,
  plainWikiLinks,
  type ExportNotes,
  type MarkNode,
  type PlacedNote
} from './notes';
import { DOCUMENT_CSS, PAGE_CSS } from './theme';

export interface RenderOptions {
  /**
   * Returns a self-contained `data:` URI for the target of an image, or
   * null to leave the reference as written.
   */
  loadImage?: (target: string) => Promise<string | null>;
  /**
   * False shows web images as their description instead of fetching them.
   * Exporting keeps them, since the reader of the export asked for the document.
   */
  remoteImages?: boolean;
  /** Returns the SVG for a mermaid diagram, or null to keep it as a code block. */
  renderDiagram?: (code: string) => Promise<string | null>;
  /** Notes and comments to write into the document: comments marked in the text, all listed at its end. */
  notes?: ExportNotes;
}

export interface RenderedDocument {
  title: string;
  /** The document body as an HTML fragment. Raw HTML from the Markdown is dropped. */
  html: string;
}

const isElement = (node: unknown, tag: string): node is Element =>
  typeof node === 'object' && node !== null && (node as Element).tagName === tag;

function mermaidSource(pre: Element): string | null {
  const code = pre.children.find((child) => isElement(child, 'code'));
  if (!code || !isElement(code, 'code')) return null;
  const classes = code.properties.className;
  return Array.isArray(classes) && classes.includes('language-mermaid') ? toString(code) : null;
}

/** Replaces mermaid code blocks with drawings and image references with embedded data. */
async function embedAssets(tree: Root, options: RenderOptions): Promise<void> {
  const tasks: Promise<void>[] = [];

  visit(tree, 'element', (node, index, parent) => {
    if (node.tagName === 'img' && options.remoteImages === false) {
      const source = node.properties.src;
      const host = typeof source === 'string' ? remoteHost(source) : null;
      if (host !== null) {
        const alt = node.properties.alt;
        node.tagName = 'span';
        node.properties = { className: ['remote-image'], title: host };
        node.children = [
          { type: 'text', value: typeof alt === 'string' && alt !== '' ? alt : host }
        ];
        return;
      }
    }

    if (node.tagName === 'img' && options.loadImage) {
      const source = node.properties.src;
      if (typeof source !== 'string' || source.startsWith('data:')) return;
      const load = options.loadImage;
      tasks.push(
        load(source)
          .catch(() => null)
          .then((uri) => {
            if (uri !== null) node.properties.src = uri;
          })
      );
    }

    if (node.tagName === 'pre' && options.renderDiagram && parent && index !== undefined) {
      const source = mermaidSource(node);
      if (source === null) return;
      const draw = options.renderDiagram;
      tasks.push(
        draw(source.trim())
          .catch(() => null)
          .then((svg) => {
            if (svg === null) return;
            const drawing = fromHtml(svg, { fragment: true }).children as ElementContent[];
            parent.children[parent.children.indexOf(node)] = {
              type: 'element',
              tagName: 'figure',
              properties: { className: ['diagram'] },
              children: drawing
            };
          })
      );
    }
  });

  await Promise.all(tasks);
}

function findTitle(tree: Root): string | null {
  let title: string | null = null;
  visit(tree, 'element', (node) => {
    if (title === null && node.tagName === 'h1') title = toString(node).trim() || null;
  });
  return title;
}

const ALLOWED_SCHEMES = new Set(['http', 'https', 'mailto']);

/**
 * Whether a link address may be kept. Addresses without a scheme (other
 * documents, `#sections`) are fine; `javascript:`, `data:` and the like are not.
 */
export function isSafeLink(address: string): boolean {
  // Browsers ignore whitespace and control characters inside a scheme.
  // eslint-disable-next-line no-control-regex
  const compact = address.replace(/[\u0000-\u0020]/g, '');
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(compact)?.[1];
  return scheme === undefined || ALLOWED_SCHEMES.has(scheme.toLowerCase());
}

/** Takes the address off links that could run code when clicked. */
function dropUnsafeLinks(tree: Root): void {
  visit(tree, 'element', (node) => {
    const address = node.properties.href;
    if (node.tagName === 'a' && typeof address === 'string' && !isSafeLink(address)) {
      delete node.properties.href;
    }
  });
}

const toHast = (math: boolean) => {
  const processor = unified()
    .use(remarkParse)
    .use(remarkFrontmatter, ['yaml', 'toml'])
    .use(remarkGfm)
    .use(remarkMath)
    .use(remarkRehype);
  return math ? processor.use(rehypeKatex, { output: 'mathml' }) : processor;
};

async function parse(
  markdown: string,
  math: boolean,
  notes?: ExportNotes
): Promise<{ tree: Root; placed: PlacedNote[] }> {
  const processor = toHast(math);
  const escaped = escapeStrayDollars(markdown);
  const parsed = processor.parse(escaped);
  const placed = notes
    ? markNotes(parsed as MarkNode, notes.notes, offsetMapper(markdown, escaped))
    : [];
  plainWikiLinks(parsed as MarkNode);
  const tree = (await processor.run(parsed)) as Root;
  dropUnsafeLinks(tree);
  return { tree, placed };
}

/** A note's words, with its line breaks kept. */
function noteText(text: string): ElementContent[] {
  return text.split('\n').flatMap((line, index): ElementContent[] => {
    const words: ElementContent = { type: 'text', value: line };
    return index === 0
      ? [words]
      : [{ type: 'element', tagName: 'br', properties: {}, children: [] }, words];
  });
}

/** The notes of the document as a list at its end; comments lead back to by their number. */
function notesSection(title: string, placed: PlacedNote[]): Element {
  const item = (note: PlacedNote): Element => ({
    type: 'element',
    tagName: 'li',
    properties:
      note.number === null ? {} : { id: `note-${note.number}`, value: String(note.number) },
    children: [
      ...(note.quote === null
        ? []
        : ([
            {
              type: 'element',
              tagName: 'q',
              properties: {},
              children: [{ type: 'text', value: note.quote.replace(/\s+/g, ' ').trim() }]
            },
            { type: 'text', value: ' ' }
          ] satisfies ElementContent[])),
      ...noteText(note.text)
    ]
  });
  const ordered = orderNotes(placed);
  const list = (tagName: 'ol' | 'ul', notes: PlacedNote[]): Element[] =>
    notes.length === 0
      ? []
      : [{ type: 'element', tagName, properties: {}, children: notes.map(item) }];
  return {
    type: 'element',
    tagName: 'section',
    properties: { className: ['notes'] },
    children: [
      {
        type: 'element',
        tagName: 'h2',
        properties: {},
        children: [{ type: 'text', value: title }]
      },
      ...list(
        'ol',
        ordered.filter((note) => note.number !== null)
      ),
      ...list(
        'ul',
        ordered.filter((note) => note.number === null)
      )
    ]
  };
}

/**
 * Renders Markdown to an HTML fragment that needs no scripts: code is
 * highlighted, math becomes MathML, diagrams become inline SVG and local
 * images are embedded.
 */
export async function renderDocument(
  markdown: string,
  fallbackTitle: string,
  options: RenderOptions = {}
): Promise<RenderedDocument> {
  const { tree, placed } = await parse(markdown, true, options.notes);
  await embedAssets(tree, options);
  const highlighted = (await unified().use(rehypeHighlight, { detect: false }).run(tree)) as Root;
  // The title is the document's own first heading, not the one over its notes.
  const title = findTitle(highlighted) ?? fallbackTitle;
  if (options.notes && placed.length > 0) {
    highlighted.children.push(notesSection(options.notes.title, placed));
  }
  return {
    title,
    html: unified().use(rehypeStringify).stringify(highlighted)
  };
}

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Wraps a rendered document into one complete HTML file with its styles inlined. */
export function wrapHtml(document: RenderedDocument): string {
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="Senkron">
<title>${escapeHtml(document.title)}</title>
<style>${DOCUMENT_CSS}${PAGE_CSS}</style>
</head>
<body>
<main class="senkron-doc">
${document.html}
</main>
</body>
</html>
`;
}

/** Writes list bullets, numbers and task states into the text, since plain text has no markup for them. */
function addListMarkers(tree: Root): void {
  visit(tree, 'element', (list) => {
    if (list.tagName !== 'ul' && list.tagName !== 'ol') return;
    let number = typeof list.properties.start === 'number' ? list.properties.start : 1;
    for (const item of list.children) {
      if (!isElement(item, 'li')) continue;
      const box = item.children.find((child) => isElement(child, 'input'));
      const task = box && isElement(box, 'input') ? (box.properties.checked ? '[x] ' : '[ ] ') : '';
      const marker = (list.tagName === 'ol' ? `${number++}. ` : '- ') + task;
      // In a loose list the text lives in a paragraph inside the item.
      const paragraph = item.children.find((child) => isElement(child, 'p'));
      const target = paragraph && isElement(paragraph, 'p') ? paragraph : item;
      target.children.unshift({ type: 'text', value: marker });
    }
  });
}

/** The document as plain text: no markup, paragraphs separated by blank lines. */
export async function renderText(markdown: string): Promise<string> {
  const { tree } = await parse(markdown, false);
  addListMarkers(tree);
  // Top-level blocks are separated by one blank line, whatever their type.
  const blocks = tree.children
    .filter((child) => child.type === 'element')
    .map((child) =>
      toText(child)
        .replace(/\n{3,}/g, '\n\n')
        .trim()
    )
    .filter((block) => block !== '');
  return `${blocks.join('\n\n')}\n`;
}
