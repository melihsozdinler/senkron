import { parseInline, type InlineNode } from './inline';
import { markdownParser } from './syntax';

export interface OutlineItem {
  level: number;
  title: string;
  /** Position of the heading in the text. */
  from: number;
}

const plainText = (nodes: InlineNode[]): string =>
  nodes
    .map((node) =>
      'children' in node ? plainText(node.children) : node.type === 'math' ? node.tex : node.text
    )
    .join('');

/** The headings of a document, in order, with their formatting removed. */
export function outline(text: string): OutlineItem[] {
  const items: OutlineItem[] = [];
  markdownParser.parse(text).iterate({
    enter(node) {
      const match = /^(ATX|Setext)Heading(\d)$/.exec(node.name);
      if (!match) return;
      const source = text.slice(node.from, node.to);
      const content =
        match[1] === 'ATX'
          ? source.replace(/^#{1,6}[ \t]*/, '').replace(/[ \t]+#+[ \t]*$/, '')
          : source.replace(/\n[ \t]*[=-]+[ \t]*$/, '').replace(/\s*\n\s*/g, ' ');
      const title = plainText(parseInline(content.trim())).trim();
      if (title !== '') items.push({ level: Number(match[2]), title, from: node.from });
      return false;
    }
  });
  return items;
}

/** Index of the section that contains `position`, or -1 before the first heading. */
export function currentHeading(items: OutlineItem[], position: number): number {
  let index = -1;
  for (let i = 0; i < items.length && items[i].from <= position; i++) index = i;
  return index;
}
