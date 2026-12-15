import { parseInline, type InlineNode } from './inline';
import { foldCase } from '../text';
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

/** A heading the way the address of a link names it: `my-heading` for "My heading!". */
function slug(title: string): string {
  return foldCase(title)
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .trim()
    .replace(/\s+/g, '-');
}

/**
 * The heading a link means by what follows its `#`: the title itself, as in
 * `[[Plan#Next steps]]`, or its address form, as in `plan.md#next-steps`.
 */
export function findHeading(items: OutlineItem[], fragment: string): OutlineItem | null {
  let wanted = fragment.trim();
  try {
    wanted = decodeURIComponent(wanted);
  } catch {
    // Not an encoded address: it is taken as written.
  }
  if (wanted === '') return null;
  return (
    items.find((item) => foldCase(item.title) === foldCase(wanted)) ??
    items.find((item) => slug(item.title) === slug(wanted)) ??
    null
  );
}
