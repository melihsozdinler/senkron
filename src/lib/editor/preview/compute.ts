import { ensureSyntaxTree, syntaxTree } from '@codemirror/language';
import type { EditorState } from '@codemirror/state';
import type { SyntaxNode } from '@lezer/common';
import { parseTable, type TableData } from './table';

/**
 * Live preview as plain data. `computePreview` reads the Markdown syntax
 * tree and the selection and says what to hide, style or replace. It builds
 * no DOM, so it is unit tested without a browser; `extension.ts` turns the
 * result into CodeMirror decorations.
 *
 * Markup is hidden only while the selection is away from it, so moving the
 * cursor onto an element always shows its source again. The document text
 * itself is never changed.
 */

export type PreviewWidget =
  | { kind: 'image'; target: string; alt: string }
  | { kind: 'bullet' }
  | { kind: 'checkbox'; checked: boolean }
  | { kind: 'rule' }
  | { kind: 'math'; tex: string; display: boolean }
  | { kind: 'mermaid'; code: string }
  /** A button that copies the code of a code block. */
  | { kind: 'copy'; code: string }
  | { kind: 'table'; table: TableData };

export type PreviewItem =
  /** Hide the source text in this range. */
  | { type: 'hide'; from: number; to: number }
  /** Add a CSS class to the line starting at `pos`. */
  | { type: 'line'; pos: number; class: string }
  /** Add a CSS class to the text in this range. */
  | { type: 'mark'; from: number; to: number; class: string }
  /** Show a widget in place of this range (after it when `from === to`). */
  | { type: 'widget'; from: number; to: number; widget: PreviewWidget; block?: boolean };

/** How long to wait for the parser before working with a partial tree. */
const PARSE_BUDGET_MS = 50;

/** The syntax tree the preview works from: complete when parsing is quick enough. */
export function previewTree(state: EditorState) {
  return ensureSyntaxTree(state, state.doc.length, PARSE_BUDGET_MS) ?? syntaxTree(state);
}

/**
 * The stretches of the document whose preview depends on where the selection
 * is. Markup is shown or hidden by block (a paragraph, a list, a table…) and
 * by line, so each stretch is the selected lines widened to whole blocks.
 */
export function selectionRegions(state: EditorState): { from: number; to: number }[] {
  const tree = previewTree(state);
  const doc = state.doc;
  /** The top-level block around `pos`, looked for on one side of it. */
  const blockAt = (pos: number, side: -1 | 1) => {
    let node = tree.resolveInner(pos, side);
    while (node.parent?.parent) node = node.parent;
    return node.parent ? node : null;
  };
  const regions = state.selection.ranges.map((range) => {
    let from = doc.lineAt(range.from).from;
    let to = doc.lineAt(range.to).to;
    for (const block of [blockAt(from, 1), blockAt(from, -1), blockAt(to, 1), blockAt(to, -1)]) {
      // Only blocks the lines actually reach into.
      if (!block || block.to < from || block.from > to) continue;
      from = Math.min(from, block.from);
      to = Math.max(to, block.to);
    }
    return { from, to };
  });
  regions.sort((a, b) => a.from - b.from);
  const merged: { from: number; to: number }[] = [];
  for (const region of regions) {
    const last = merged[merged.length - 1];
    if (last && region.from <= last.to) last.to = Math.max(last.to, region.to);
    else merged.push(region);
  }
  return merged;
}

/**
 * What to hide, style or replace. With `within`, only for that stretch of the
 * document, which must be one given by `selectionRegions`.
 */
export function computePreview(
  state: EditorState,
  within?: { from: number; to: number }
): PreviewItem[] {
  const tree = previewTree(state);
  const doc = state.doc;
  const items: PreviewItem[] = [];
  const lineClasses = new Set<string>();

  /** True when any selection range touches [from, to]. */
  const touches = (from: number, to: number) =>
    state.selection.ranges.some((range) => range.from <= to && range.to >= from);
  const lineActive = (pos: number) => {
    const line = doc.lineAt(pos);
    return touches(line.from, line.to);
  };
  const nodeActive = (node: SyntaxNode) => touches(node.from, node.to);

  const hide = (from: number, to: number) => {
    if (to > from) items.push({ type: 'hide', from, to });
  };
  const mark = (from: number, to: number, cls: string) => {
    if (to > from) items.push({ type: 'mark', from, to, class: cls });
  };
  const classLines = (from: number, to: number, cls: string) => {
    for (let pos = from; pos <= to;) {
      const line = doc.lineAt(pos);
      const key = `${line.from}:${cls}`;
      if (!lineClasses.has(key)) {
        lineClasses.add(key);
        items.push({ type: 'line', pos: line.from, class: cls });
      }
      pos = line.to + 1;
    }
  };
  /** Block widgets may only replace ranges made of complete lines. */
  /** Offers the code of a block for copying, from the end of its first line. */
  const copyButton = (node: SyntaxNode) => {
    // Inside a quote or a list the code comes in pieces, without the markers.
    const code = node
      .getChildren('CodeText')
      .map((part) => doc.sliceString(part.from, part.to))
      .join('');
    if (code.trim() === '') return;
    const pos = doc.lineAt(node.from).to;
    items.push({ type: 'widget', from: pos, to: pos, widget: { kind: 'copy', code } });
  };
  /** Hides the fences of a code block, leaving its language as a quiet label. */
  const hideFences = (node: SyntaxNode) => {
    const fences = node.getChildren('CodeMark');
    const info = node.getChild('CodeInfo');
    hide(fences[0].from, fences[0].to);
    if (info) mark(info.from, info.to, 'cm-md-code-info');
    if (fences.length < 2) return;
    // The closing line is left empty, so it is drawn as a thin edge of the block.
    const closing = fences[fences.length - 1];
    hide(closing.from, closing.to);
    items.push({ type: 'line', pos: doc.lineAt(closing.from).from, class: 'cm-md-codeblock-end' });
  };
  const wholeLines = (node: { from: number; to: number }) =>
    doc.lineAt(node.from).from === node.from && doc.lineAt(node.to).to === node.to;
  /** End of the run of spaces and tabs that starts at `pos`, within its line. */
  const skipSpaces = (pos: number, limit = Infinity) => {
    const lineEnd = doc.lineAt(pos).to;
    let end = pos;
    while (end < lineEnd && end - pos < limit && /[ \t]/.test(doc.sliceString(end, end + 1))) end++;
    return end;
  };

  tree.iterate({
    from: within?.from,
    to: within?.to,
    enter(ref) {
      const name = ref.name;

      if (name.startsWith('ATXHeading')) {
        classLines(ref.from, ref.from, `cm-md-h${name.slice(-1)}`);
        return;
      }
      if (name.startsWith('SetextHeading')) {
        classLines(ref.from, ref.from, `cm-md-h${name.slice(-1)}`);
        return;
      }

      switch (name) {
        case 'HeaderMark': {
          const heading = ref.node.parent;
          if (!heading) return;
          if (heading.name.startsWith('Setext')) {
            if (!nodeActive(heading)) hide(ref.from, ref.to);
          } else if (!lineActive(ref.from)) {
            hide(ref.from, skipSpaces(ref.to));
          }
          return;
        }

        case 'EmphasisMark':
        case 'StrikethroughMark': {
          const parent = ref.node.parent;
          if (parent && !nodeActive(parent)) hide(ref.from, ref.to);
          return;
        }

        case 'InlineCode':
          mark(ref.from, ref.to, 'cm-md-code');
          return;

        case 'CodeMark': {
          const parent = ref.node.parent;
          if (parent?.name === 'InlineCode' && !nodeActive(parent)) hide(ref.from, ref.to);
          return;
        }

        case 'Link': {
          const marks = ref.node.getChildren('LinkMark');
          if (marks.length < 2) return;
          mark(marks[0].to, marks[1].from, 'cm-md-link');
          if (!nodeActive(ref.node)) {
            hide(marks[0].from, marks[0].to);
            // Everything after the link text: `](url "title")` or `][label]`.
            hide(marks[1].from, ref.to);
          }
          return;
        }

        case 'WikiLink': {
          const marks = ref.node.getChildren('WikiMark');
          const target = ref.node.getChild('WikiTarget');
          const label = ref.node.getChild('WikiLabel');
          if (!target || marks.length < 2) return;
          const shown = label ?? target;
          mark(shown.from, shown.to, 'cm-md-link cm-md-wikilink');
          if (!nodeActive(ref.node)) {
            // `[[` and, with a label, the name and its `|`.
            hide(ref.from, shown.from);
            hide(shown.to, ref.to);
          }
          return false;
        }

        case 'Hashtag':
          mark(ref.from, ref.to, 'cm-md-tag');
          return;

        case 'Autolink': {
          const url = ref.node.getChild('URL');
          if (!url) return;
          mark(url.from, url.to, 'cm-md-link');
          if (!nodeActive(ref.node)) {
            hide(ref.from, url.from);
            hide(url.to, ref.to);
          }
          return;
        }

        case 'Image': {
          const url = ref.node.getChild('URL');
          const marks = ref.node.getChildren('LinkMark');
          if (!url || marks.length < 2) return;
          const widget: PreviewWidget = {
            kind: 'image',
            target: doc.sliceString(url.from, url.to),
            alt: doc.sliceString(marks[0].to, marks[1].from)
          };
          // While being edited the source stays visible with the image after it.
          const from = nodeActive(ref.node) ? ref.to : ref.from;
          items.push({ type: 'widget', from, to: ref.to, widget });
          return false;
        }

        case 'Blockquote':
          classLines(ref.from, ref.to, 'cm-md-quote');
          return;

        case 'QuoteMark':
          if (!lineActive(ref.from)) hide(ref.from, skipSpaces(ref.to, 1));
          return;

        case 'ListMark': {
          if (lineActive(ref.from)) return;
          const item = ref.node.parent;
          const task = item?.getChild('Task');
          if (task) {
            // The checkbox stands in for the bullet.
            hide(ref.from, task.from);
          } else if (item?.parent?.name === 'BulletList') {
            items.push({ type: 'widget', from: ref.from, to: ref.to, widget: { kind: 'bullet' } });
          } else {
            mark(ref.from, ref.to, 'cm-md-list-mark');
          }
          return;
        }

        case 'TaskMarker': {
          const checked = /x/i.test(doc.sliceString(ref.from, ref.to));
          const task = ref.node.parent;
          if (checked && task) mark(skipSpaces(ref.to), task.to, 'cm-md-task-done');
          if (!touches(ref.from, ref.to)) {
            items.push({
              type: 'widget',
              from: ref.from,
              to: ref.to,
              widget: { kind: 'checkbox', checked }
            });
          }
          return;
        }

        case 'HorizontalRule':
          if (!lineActive(ref.from)) {
            items.push({ type: 'widget', from: ref.from, to: ref.to, widget: { kind: 'rule' } });
          }
          return;

        case 'InlineMath':
        case 'BlockMath': {
          const display = name === 'BlockMath';
          const width = display ? 2 : 1;
          const tex = doc.sliceString(ref.from + width, ref.to - width).trim();
          const active = nodeActive(ref.node);
          if (active) mark(ref.from, ref.to, 'cm-md-math-source');
          items.push({
            type: 'widget',
            from: active ? ref.to : ref.from,
            to: ref.to,
            widget: { kind: 'math', tex, display }
          });
          return false;
        }

        case 'FencedCode': {
          const info = ref.node.getChild('CodeInfo');
          const code = ref.node.getChild('CodeText');
          const isDiagram = info !== null && doc.sliceString(info.from, info.to) === 'mermaid';
          if (isDiagram && code && wholeLines(ref) && !nodeActive(ref.node)) {
            items.push({
              type: 'widget',
              from: ref.from,
              to: ref.to,
              block: true,
              widget: { kind: 'mermaid', code: doc.sliceString(code.from, code.to) }
            });
            return false;
          }
          classLines(ref.from, ref.to, 'cm-md-codeblock');
          copyButton(ref.node);
          if (!nodeActive(ref.node)) hideFences(ref.node);
          return;
        }

        case 'CodeBlock':
          classLines(ref.from, ref.to, 'cm-md-codeblock');
          copyButton(ref.node);
          return;

        case 'Table': {
          if (wholeLines(ref) && !nodeActive(ref.node)) {
            const table = parseTable(doc.sliceString(ref.from, ref.to).split('\n'));
            if (table) {
              items.push({
                type: 'widget',
                from: ref.from,
                to: ref.to,
                block: true,
                widget: { kind: 'table', table }
              });
              return false;
            }
          }
          classLines(ref.from, ref.to, 'cm-md-table-source');
          return;
        }
      }
    }
  });

  if (!within) return items;
  // Walking a stretch also meets the blocks that merely touch its ends.
  return items.filter((item) => {
    const from = item.type === 'line' ? item.pos : item.from;
    const to = item.type === 'line' ? item.pos : item.to;
    return from >= within.from && to <= within.to;
  });
}

/** The task marker with its state flipped, or null when `text` is not one. */
export function toggleTaskMarker(text: string): string | null {
  if (text === '[ ]') return '[x]';
  if (/^\[x\]$/i.test(text)) return '[ ]';
  return null;
}

/**
 * Where the target of the image drawn at `pos` is written, as long as it
 * still reads `target`. An image widget sits at the start of its Markdown, or
 * at its end while the cursor is inside.
 */
export function imageTargetRange(
  state: EditorState,
  pos: number,
  target: string
): { from: number; to: number } | null {
  let atEnd: { from: number; to: number } | null = null;
  let atStart: { from: number; to: number } | null = null;
  previewTree(state).iterate({
    from: pos,
    to: pos,
    enter(ref) {
      if (ref.name !== 'Image') return;
      const url = ref.node.getChild('URL');
      if (!url || state.doc.sliceString(url.from, url.to) !== target) return false;
      if (ref.from === pos) atStart = { from: url.from, to: url.to };
      else if (ref.to === pos) atEnd = { from: url.from, to: url.to };
      return false;
    }
  });
  return atStart ?? atEnd;
}
