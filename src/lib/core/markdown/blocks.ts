import { markdownParser } from './syntax';

/**
 * The top-level blocks of a Markdown text (paragraphs, headings, lists, code
 * blocks, tables…), each as its source without surrounding blank lines.
 */
export function splitBlocks(markdown: string): string[] {
  const blocks: string[] = [];
  const cursor = markdownParser.parse(markdown).cursor();
  if (!cursor.firstChild()) return blocks;
  do {
    const source = markdown.slice(cursor.from, cursor.to).replace(/\r\n/g, '\n').trimEnd();
    if (source !== '') blocks.push(source);
  } while (cursor.nextSibling());
  return blocks;
}
