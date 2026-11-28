import type { SyntaxNode } from '@lezer/common';
import { markdownParser } from './language';

export type InlineNode =
  | { type: 'text'; text: string }
  | { type: 'code'; text: string }
  | { type: 'math'; tex: string }
  | { type: 'em' | 'strong' | 'del'; children: InlineNode[] }
  | { type: 'link'; href: string | null; children: InlineNode[] };

const WRAPPERS: Record<string, 'em' | 'strong' | 'del'> = {
  Emphasis: 'em',
  StrongEmphasis: 'strong',
  Strikethrough: 'del'
};

/** Only links that are safe to make clickable keep their address. */
export function safeHref(url: string): string | null {
  return /^(https?:|mailto:)/i.test(url.trim()) ? url.trim() : null;
}

/**
 * Parses one line of inline Markdown (a table cell, for instance) into a
 * small tree that can be rendered without touching the document.
 */
export function parseInline(text: string): InlineNode[] {
  const top = markdownParser.parse(text).topNode;
  const paragraph = top.firstChild;
  // Text that parses as a block (a list, a heading, ...) is shown as it is.
  if (!paragraph || paragraph.name !== 'Paragraph' || paragraph.nextSibling) {
    return text === '' ? [] : [{ type: 'text', text }];
  }

  const walk = (parent: SyntaxNode, from: number, to: number): InlineNode[] => {
    const nodes: InlineNode[] = [];
    const pushText = (start: number, end: number) => {
      if (end > start) nodes.push({ type: 'text', text: text.slice(start, end) });
    };
    let pos = from;
    for (let child = parent.firstChild; child; child = child.nextSibling) {
      if (child.to <= from || child.from >= to || child.name.endsWith('Mark')) continue;
      pushText(pos, child.from);
      pos = child.to;

      const first = child.firstChild;
      const last = child.lastChild;
      const inner: [number, number] =
        first && last && first !== last ? [first.to, last.from] : [child.from, child.to];

      if (child.name in WRAPPERS) {
        nodes.push({ type: WRAPPERS[child.name], children: walk(child, ...inner) });
      } else if (child.name === 'InlineCode') {
        nodes.push({ type: 'code', text: text.slice(...inner) });
      } else if (child.name === 'InlineMath' || child.name === 'BlockMath') {
        nodes.push({ type: 'math', tex: text.slice(...inner).trim() });
      } else if (child.name === 'Link') {
        const marks = child.getChildren('LinkMark');
        const url = child.getChild('URL');
        if (marks.length >= 2) {
          nodes.push({
            type: 'link',
            href: url ? safeHref(text.slice(url.from, url.to)) : null,
            children: walk(child, marks[0].to, marks[1].from)
          });
        } else {
          pushText(child.from, child.to);
        }
      } else if (child.name === 'Autolink') {
        const url = child.getChild('URL');
        const address = url ? text.slice(url.from, url.to) : text.slice(child.from, child.to);
        nodes.push({
          type: 'link',
          href: safeHref(address),
          children: [{ type: 'text', text: address }]
        });
      } else if (child.name === 'Image') {
        const marks = child.getChildren('LinkMark');
        if (marks.length >= 2) pushText(marks[0].to, marks[1].from);
      } else if (child.name === 'Escape') {
        pushText(child.from + 1, child.to);
      } else {
        pushText(child.from, child.to);
      }
    }
    pushText(pos, to);
    return nodes;
  };

  return walk(paragraph, paragraph.from, paragraph.to);
}
