import { indentLess, indentMore } from '@codemirror/commands';
import { syntaxTree } from '@codemirror/language';
import type { EditorState, StateCommand } from '@codemirror/state';

/** The width of the list marker on the line at `pos` ("- " is 2, "10. " is 4), or 0 outside a list. */
export function listIndent(state: EditorState, pos: number): number {
  const line = state.doc.lineAt(pos);
  const match = /^\s*([-*+]|\d+[.)])\s/.exec(line.text);
  if (!match) return 0;
  // A line that merely looks like a list item (inside code, for instance) does not count.
  const markerPos = line.from + match[0].length - match[1].length - 1;
  const node = syntaxTree(state).resolveInner(markerPos, 1);
  return node.name === 'ListMark' ? match[1].length + 1 : 0;
}

function selectedLines(state: EditorState): { from: number; text: string }[] {
  const lines = new Map<number, string>();
  for (const range of state.selection.ranges) {
    for (let pos = range.from; pos <= range.to; ) {
      const line = state.doc.lineAt(pos);
      lines.set(line.from, line.text);
      pos = line.to + 1;
    }
  }
  return [...lines].map(([from, text]) => ({ from, text }));
}

/**
 * Tab nests a list item under the one above it. The indent matches the
 * item's own marker, which is what Markdown needs for nesting. Outside
 * lists it indents normally.
 */
export const indentListItem: StateCommand = (target) => {
  const { state, dispatch } = target;
  const lines = selectedLines(state);
  if (!lines.every((line) => listIndent(state, line.from) > 0)) return indentMore(target);
  dispatch(
    state.update({
      changes: lines.map((line) => ({
        from: line.from,
        insert: ' '.repeat(listIndent(state, line.from))
      })),
      userEvent: 'input.indent'
    })
  );
  return true;
};

/** Shift+Tab moves a list item one level out. */
export const outdentListItem: StateCommand = (target) => {
  const { state, dispatch } = target;
  const lines = selectedLines(state);
  if (!lines.every((line) => listIndent(state, line.from) > 0)) return indentLess(target);
  const changes = lines
    .map((line) => {
      const leading = /^ */.exec(line.text)?.[0].length ?? 0;
      return { from: line.from, to: line.from + Math.min(leading, listIndent(state, line.from)) };
    })
    .filter((change) => change.to > change.from);
  if (changes.length > 0) dispatch(state.update({ changes, userEvent: 'delete.dedent' }));
  return true;
};
