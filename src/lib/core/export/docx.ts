/**
 * Writing a Markdown document as a Word file (.docx).
 *
 * The Markdown is parsed into a tree and each kind of node is written as the
 * WordprocessingML that stands for it: headings with the built-in heading
 * styles, lists as real lists, tables as tables, local pictures embedded.
 */
import remarkFrontmatter from 'remark-frontmatter';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import remarkParse from 'remark-parse';
import { unified } from 'unified';
import { escapeStrayDollars } from '../markdown/syntax';
import {
  BULLET_LIST,
  CODE_FONT,
  contentTypes,
  coreProperties,
  DOCUMENT_NAMESPACES,
  FIRST_NUMBERED_LIST,
  LIST_STEP,
  MARKER_WIDTH,
  MAX_LEVEL,
  numbering,
  QUOTE_STEP,
  ROOT_RELATIONSHIPS,
  SECTION,
  STYLES,
  TASK_LIST,
  TEXT_WIDTH,
  xmlFile,
  type NumberedList
} from './docx-parts';
import { imageInfo, type ImageInfo } from './image-size';
import {
  markNotes,
  offsetMapper,
  orderNotes,
  plainWikiLinks,
  type ExportNotes,
  type MarkNode,
  type PlacedNote
} from './notes';
import { zip, type ZipEntry } from './zip';

export interface DocxOptions {
  /** Kept in the properties of the file. */
  title: string;
  /**
   * The bytes of the image a Markdown target points at, or null to write
   * its description instead. Only PNG, JPEG, GIF and BMP can be embedded.
   */
  loadImage?: (target: string) => Promise<Uint8Array | null>;
  /**
   * Notes and comments to write into the file: comments on text become
   * Word comments on that text, the other notes are listed at the end.
   */
  notes?: ExportNotes;
}

/** The parts of the Markdown tree this file reads; every node type fits in it. */
interface Node {
  type: string;
  children?: Node[];
  value?: string;
  depth?: number;
  ordered?: boolean | null;
  start?: number | null;
  checked?: boolean | null;
  url?: string;
  alt?: string | null;
  identifier?: string;
  align?: (string | null)[] | null;
  /** On the marks of a comment: its number, and whether the comment starts here. */
  note?: number;
  first?: boolean;
}

interface Marks {
  bold?: boolean;
  italic?: boolean;
  strike?: boolean;
  code?: boolean;
  link?: boolean;
  raised?: boolean;
}

/** Where a block is: how deep in quotes, and in which list. */
interface Place {
  quote: number;
  list: { id: number; level: number } | null;
  /** The block starts a list item, so it carries the bullet or number. */
  marker?: boolean;
}

interface Picture extends ImageInfo {
  relation: string;
}

const EMU_PER_PIXEL = 9525;
const EMU_PER_TWIP = 635;
/** Pictures taller than this are scaled down to stay on one page. */
const MAX_PICTURE_HEIGHT = 8_000_000;

/** Text made safe for XML: markup escaped, characters XML cannot hold removed. */
export function escapeXml(text: string): string {
  return (
    text
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
  );
}

/** The address a link may point at from a Word file, or null to write it as plain text. */
export function linkAddress(url: string): string | null {
  if (!/^(https?:|mailto:)/i.test(url.trim())) return null;
  try {
    return new URL(url.trim()).href;
  } catch {
    return null;
  }
}

function walk(node: Node, visit: (node: Node) => void): void {
  visit(node);
  for (const child of node.children ?? []) walk(child, visit);
}

class Writer {
  private readonly definitions = new Map<string, string>();
  private readonly footnotes = new Map<string, Node>();
  /** Footnotes in the order the text mentions them. */
  private readonly cited: string[] = [];
  private readonly pictures = new Map<string, Picture>();
  private readonly relations: string[] = [];
  private readonly numbered: NumberedList[] = [];
  readonly media: ZipEntry[] = [];
  private drawings = 0;

  constructor(
    private readonly root: Node,
    private readonly comments: PlacedNote[] = [],
    private readonly notesTitle = ''
  ) {
    walk(root, (node) => {
      const id = node.identifier ?? '';
      if (node.type === 'definition') this.definitions.set(id, node.url ?? '');
      if (node.type === 'footnoteDefinition') this.footnotes.set(id, node);
    });
  }

  /** Fetches every picture of the document, so the writing itself need not wait. */
  async loadPictures(load: NonNullable<DocxOptions['loadImage']>): Promise<void> {
    const targets = new Set<string>();
    walk(this.root, (node) => {
      const target = this.targetOf(node);
      if ((node.type === 'image' || node.type === 'imageReference') && target) targets.add(target);
    });
    await Promise.all(
      [...targets].map(async (target) => {
        const bytes = await load(target).catch(() => null);
        const info = bytes && imageInfo(bytes);
        if (!bytes || !info) return;
        const extension = info.type === 'jpeg' ? 'jpg' : info.type;
        const name = `image${this.media.length + 1}.${extension}`;
        this.media.push({ name: `word/media/${name}`, data: bytes });
        const relation = this.relate('image', `media/${name}`);
        this.pictures.set(target, { ...info, relation });
      })
    );
  }

  private relate(
    kind: 'image' | 'hyperlink' | 'styles' | 'numbering' | 'comments',
    target: string
  ): string {
    const id = `rId${this.relations.length + 1}`;
    const type = `http://schemas.openxmlformats.org/officeDocument/2006/relationships/${kind}`;
    const mode = kind === 'hyperlink' ? ' TargetMode="External"' : '';
    this.relations.push(
      `<Relationship Id="${id}" Type="${type}" Target="${escapeXml(target)}"${mode}/>`
    );
    return id;
  }

  /** The address of a link or image, looked up when it is written as a reference. */
  private targetOf(node: Node): string {
    return node.url ?? this.definitions.get(node.identifier ?? '') ?? '';
  }

  // Inline content

  private run(text: string, marks: Marks): string {
    if (text === '') return '';
    const properties =
      (marks.link ? '<w:rStyle w:val="Hyperlink"/>' : '') +
      (marks.code
        ? `<w:rFonts w:ascii="${CODE_FONT}" w:hAnsi="${CODE_FONT}" w:cs="${CODE_FONT}"/>`
        : '') +
      (marks.bold ? '<w:b/>' : '') +
      (marks.italic ? '<w:i/>' : '') +
      (marks.strike ? '<w:strike/>' : '') +
      (marks.code ? '<w:shd w:val="clear" w:color="auto" w:fill="F4F4F4"/>' : '') +
      (marks.raised ? '<w:vertAlign w:val="superscript"/>' : '');
    return (
      '<w:r>' +
      (properties ? `<w:rPr>${properties}</w:rPr>` : '') +
      `<w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r>`
    );
  }

  private picture(target: string, description: string, marks: Marks): string {
    const picture = this.pictures.get(target);
    // What cannot be embedded is named, so the reader knows something was there.
    if (!picture) return this.run(description || target, { ...marks, italic: true });
    const scale = Math.min(
      1,
      (TEXT_WIDTH * EMU_PER_TWIP) / (picture.width * EMU_PER_PIXEL),
      MAX_PICTURE_HEIGHT / (picture.height * EMU_PER_PIXEL)
    );
    const width = Math.max(1, Math.round(picture.width * EMU_PER_PIXEL * scale));
    const height = Math.max(1, Math.round(picture.height * EMU_PER_PIXEL * scale));
    const id = ++this.drawings;
    const name = escapeXml(description);
    return (
      '<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0">' +
      `<wp:extent cx="${width}" cy="${height}"/>` +
      `<wp:docPr id="${id}" name="Picture ${id}" descr="${name}"/>` +
      '<wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr>' +
      '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic>' +
      `<pic:nvPicPr><pic:cNvPr id="${id}" name="Picture ${id}" descr="${name}"/><pic:cNvPicPr/></pic:nvPicPr>` +
      `<pic:blipFill><a:blip r:embed="${picture.relation}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>` +
      `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${width}" cy="${height}"/></a:xfrm>` +
      '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>' +
      '</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>'
    );
  }

  private link(node: Node, marks: Marks): string {
    const address = marks.link ? null : linkAddress(this.targetOf(node));
    if (address === null) return this.inline(node.children, marks);
    const relation = this.relate('hyperlink', address);
    const runs = this.inline(node.children, { ...marks, link: true });
    return `<w:hyperlink r:id="${relation}" w:history="1">${runs}</w:hyperlink>`;
  }

  private footnoteMark(node: Node, marks: Marks): string {
    const id = node.identifier ?? '';
    if (!this.footnotes.has(id)) return '';
    if (!this.cited.includes(id)) this.cited.push(id);
    return this.run(String(this.cited.indexOf(id) + 1), { ...marks, raised: true });
  }

  private inline(nodes: Node[] = [], marks: Marks = {}): string {
    return nodes.map((node) => this.inlineNode(node, marks)).join('');
  }

  private inlineNode(node: Node, marks: Marks): string {
    const value = node.value ?? '';
    switch (node.type) {
      case 'text':
        // A line break inside a paragraph is only a space.
        return this.run(value.replace(/\n/g, ' '), marks);
      case 'strong':
        return this.inline(node.children, { ...marks, bold: true });
      case 'emphasis':
        return this.inline(node.children, { ...marks, italic: true });
      case 'delete':
        return this.inline(node.children, { ...marks, strike: true });
      case 'inlineCode':
        return this.run(value, { ...marks, code: true });
      case 'inlineMath':
        // Word's own equations are another language; the formula is kept as written.
        return this.run(`$${value}$`, { ...marks, code: true });
      case 'break':
        return '<w:r><w:br/></w:r>';
      case 'html':
        return /^<br\s*\/?>$/i.test(value.trim()) ? '<w:r><w:br/></w:r>' : '';
      case 'link':
      case 'linkReference':
        return this.link(node, marks);
      case 'image':
      case 'imageReference':
        return this.picture(this.targetOf(node), node.alt ?? '', marks);
      case 'footnoteReference':
        return this.footnoteMark(node, marks);
      case 'noteMark':
        return (
          (node.first ? `<w:commentRangeStart w:id="${node.note}"/>` : '') +
          this.inline(node.children, marks)
        );
      case 'noteRef':
        return (
          `<w:commentRangeEnd w:id="${node.note}"/>` +
          `<w:r><w:commentReference w:id="${node.note}"/></w:r>`
        );
      default:
        return this.inline(node.children, marks);
    }
  }

  // Blocks

  private indent(place: Place): number {
    return QUOTE_STEP * place.quote + (place.list ? LIST_STEP * (place.list.level + 1) : 0);
  }

  private paragraph(runs: string, place: Place, style?: string, more = ''): string {
    const named = style ?? (place.quote > 0 ? 'Quote' : null);
    const left = this.indent(place);
    const properties =
      (named ? `<w:pStyle w:val="${named}"/>` : '') +
      (place.marker && place.list
        ? `<w:numPr><w:ilvl w:val="${place.list.level}"/><w:numId w:val="${place.list.id}"/></w:numPr>`
        : '') +
      more +
      (place.list ? '<w:spacing w:after="60"/>' : '') +
      (left > 0
        ? `<w:ind w:left="${left}"${place.marker ? ` w:hanging="${MARKER_WIDTH}"` : ''}/>`
        : '');
    return `<w:p>${properties ? `<w:pPr>${properties}</w:pPr>` : ''}${runs}</w:p>`;
  }

  /** Text whose lines and spaces matter: code and display formulas. */
  private verbatim(text: string, place: Place): string {
    const runs = text
      .split('\n')
      .map((line) => this.run(line, {}))
      .join('<w:r><w:br/></w:r>');
    return this.paragraph(runs, { ...place, marker: false }, 'Code');
  }

  private list(node: Node, place: Place): string {
    const level = Math.min(place.list ? place.list.level + 1 : 0, MAX_LEVEL);
    let id = BULLET_LIST;
    if (node.ordered) {
      id = FIRST_NUMBERED_LIST + this.numbered.length;
      this.numbered.push({ id, level, start: node.start ?? 1 });
    }
    return (node.children ?? [])
      .map((item) => {
        const task = typeof item.checked === 'boolean';
        const inside: Place = { quote: place.quote, list: { id: task ? TASK_LIST : id, level } };
        const box = task ? this.run(item.checked ? '☑ ' : '☐ ', {}) : '';
        const [first, ...rest] = item.children ?? [];
        // The marker belongs to a paragraph; other content gets an empty one to hang it on.
        const lead = first?.type === 'paragraph' ? this.inline(first.children) : '';
        const others = first && first.type !== 'paragraph' ? [first, ...rest] : rest;
        return (
          this.paragraph(box + lead, { ...inside, marker: true }) + this.blocks(others, inside)
        );
      })
      .join('');
  }

  private table(node: Node, place: Place): string {
    const rows = node.children ?? [];
    const columns = Math.max(1, ...rows.map((row) => row.children?.length ?? 0));
    const left = this.indent(place);
    const width = Math.floor((TEXT_WIDTH - left) / columns);
    const edge = (side: string) =>
      `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="BFBFBF"/>`;
    const cell = (content: Node | undefined, column: number, header: boolean) => {
      const align = node.align?.[column];
      const properties =
        '<w:spacing w:after="0"/>' + (align ? `<w:jc w:val="${escapeXml(align)}"/>` : '');
      return (
        `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/>` +
        (header ? '<w:shd w:val="clear" w:color="auto" w:fill="F4F4F4"/>' : '') +
        `</w:tcPr><w:p><w:pPr>${properties}</w:pPr>` +
        this.inline(content?.children, header ? { bold: true } : {}) +
        '</w:p></w:tc>'
      );
    };
    const row = (content: Node, index: number) =>
      '<w:tr>' +
      (index === 0 ? '<w:trPr><w:tblHeader/></w:trPr>' : '') +
      Array.from({ length: columns }, (_, column) =>
        cell(content.children?.[column], column, index === 0)
      ).join('') +
      '</w:tr>';
    return (
      `<w:tbl><w:tblPr><w:tblW w:w="${width * columns}" w:type="dxa"/>` +
      (left > 0 ? `<w:tblInd w:w="${left}" w:type="dxa"/>` : '') +
      `<w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(edge).join('')}</w:tblBorders>` +
      '<w:tblCellMar><w:left w:w="100" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar>' +
      `</w:tblPr><w:tblGrid>${`<w:gridCol w:w="${width}"/>`.repeat(columns)}</w:tblGrid>` +
      rows.map(row).join('') +
      '</w:tbl>' +
      // Keeps the table apart from what follows; two tables in a row would join.
      this.paragraph('', { ...place, marker: false })
    );
  }

  private blocks(nodes: Node[] = [], place: Place): string {
    return nodes.map((node) => this.block(node, place)).join('');
  }

  private block(node: Node, place: Place): string {
    switch (node.type) {
      case 'paragraph':
        return this.paragraph(this.inline(node.children), place);
      case 'heading':
        return this.paragraph(this.inline(node.children), place, `Heading${node.depth ?? 1}`);
      case 'blockquote':
        return this.blocks(node.children, { ...place, quote: place.quote + 1 });
      case 'list':
        return this.list(node, place);
      case 'code':
      case 'math':
        return this.verbatim(node.value ?? '', place);
      case 'table':
        return this.table(node, place);
      case 'thematicBreak':
        return this.paragraph(
          '',
          place,
          undefined,
          '<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="BFBFBF"/></w:pBdr>'
        );
      default:
        // Front matter, raw HTML and the definitions of links and footnotes draw nothing here.
        return '';
    }
  }

  /** The footnotes the text mentions, listed after it. */
  private notes(): string {
    let out = '';
    // Writing a note can mention another one, which then joins the end of the list.
    for (let index = 0; index < this.cited.length; index++) {
      const [first, ...rest] = this.footnotes.get(this.cited[index])?.children ?? [];
      const number = this.run(`${index + 1} `, { raised: true });
      const place: Place = { quote: 0, list: null };
      const lead = first?.type === 'paragraph' ? this.inline(first.children) : '';
      const others = first && first.type !== 'paragraph' ? [first, ...rest] : rest;
      out += this.paragraph(number + lead, place) + this.blocks(others, place);
    }
    if (out === '') return '';
    return this.block({ type: 'thematicBreak' }, { quote: 0, list: null }) + out;
  }

  /** The notes that are not comments on some text, under a heading at the end. */
  private looseNotes(): string {
    const loose = this.comments.filter((note) => note.number === null);
    if (loose.length === 0) return '';
    const place: Place = { quote: 0, list: null };
    return (
      this.paragraph(this.run(this.notesTitle, {}), place, 'Heading2') +
      loose
        .map((note) => {
          const quote =
            note.quote === null
              ? ''
              : this.run(`“${note.quote.replace(/\s+/g, ' ').trim()}” `, { italic: true });
          const lines = note.text.split('\n').map((line) => this.run(line, {}));
          return this.paragraph(quote + lines.join('<w:r><w:br/></w:r>'), place);
        })
        .join('')
    );
  }

  /** `word/comments.xml`: the comments the text refers to. */
  private commentsPart(): string | null {
    const placed = orderNotes(this.comments).filter((note) => note.number !== null);
    if (placed.length === 0) return null;
    const comment = (note: PlacedNote) =>
      `<w:comment w:id="${note.number}" w:author="Senkron" w:initials="S"` +
      (note.created && !Number.isNaN(Date.parse(note.created))
        ? ` w:date="${escapeXml(new Date(note.created).toISOString().replace(/\.\d+Z$/, 'Z'))}"`
        : '') +
      '>' +
      note.text
        .split('\n')
        .map((line) => `<w:p>${this.run(line, {})}</w:p>`)
        .join('') +
      '</w:comment>';
    const w = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
    return xmlFile(`<w:comments ${w}>${placed.map(comment).join('')}</w:comments>`);
  }

  /** Whether the file carries a part for comments. */
  get hasComments(): boolean {
    return this.comments.some((note) => note.number !== null);
  }

  /** `word/document.xml` and the parts that depend on what it turned out to hold. */
  write(): ZipEntry[] {
    const encode = (text: string) => new TextEncoder().encode(text);
    const body =
      this.blocks(this.root.children, { quote: 0, list: null }) + this.notes() + this.looseNotes();
    this.relate('styles', 'styles.xml');
    this.relate('numbering', 'numbering.xml');
    const comments = this.commentsPart();
    if (comments !== null) this.relate('comments', 'comments.xml');
    return [
      ...(comments === null ? [] : [{ name: 'word/comments.xml', data: encode(comments) }]),
      {
        name: 'word/document.xml',
        data: encode(
          xmlFile(
            `<w:document ${DOCUMENT_NAMESPACES}><w:body>${body || '<w:p/>'}${SECTION}</w:body></w:document>`
          )
        )
      },
      {
        name: 'word/_rels/document.xml.rels',
        data: encode(
          xmlFile(
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
              this.relations.join('') +
              '</Relationships>'
          )
        )
      },
      { name: 'word/numbering.xml', data: encode(numbering(this.numbered)) }
    ];
  }
}

/** The Markdown as the bytes of a .docx file. */
export async function renderDocx(markdown: string, options: DocxOptions): Promise<Uint8Array> {
  const processor = unified()
    .use(remarkParse)
    .use(remarkFrontmatter, ['yaml', 'toml'])
    .use(remarkGfm)
    .use(remarkMath);
  const escaped = escapeStrayDollars(markdown);
  const parsed = processor.parse(escaped);
  const placed = options.notes
    ? markNotes(parsed as MarkNode, options.notes.notes, offsetMapper(markdown, escaped))
    : [];
  plainWikiLinks(parsed as MarkNode);
  const tree = (await processor.run(parsed)) as Node;
  const writer = new Writer(tree, placed, options.notes?.title);
  if (options.loadImage) await writer.loadPictures(options.loadImage);
  const written = writer.write();
  const encode = (text: string) => new TextEncoder().encode(text);
  const extensions = [...new Set(writer.media.map((file) => file.name.split('.').pop() as string))];
  return zip([
    // Readers expect the list of content types first.
    { name: '[Content_Types].xml', data: encode(contentTypes(extensions, writer.hasComments)) },
    { name: '_rels/.rels', data: encode(ROOT_RELATIONSHIPS) },
    { name: 'docProps/core.xml', data: encode(coreProperties(escapeXml(options.title))) },
    ...written,
    { name: 'word/styles.xml', data: encode(STYLES) },
    ...writer.media
  ]);
}
