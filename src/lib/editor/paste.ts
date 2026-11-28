import { syntaxTree } from '@codemirror/language';
import { EditorSelection, type EditorState, type TransactionSpec } from '@codemirror/state';

const URL_PATTERN = /^(https?:\/\/|mailto:)[^\s<>]+$/i;
const CODE_NODES = new Set(['InlineCode', 'FencedCode', 'CodeBlock', 'CodeText']);

export function isUrl(text: string): boolean {
  return URL_PATTERN.test(text);
}

function inCode(state: EditorState, pos: number): boolean {
  for (let node = syntaxTree(state).resolveInner(pos, 1); node.parent; node = node.parent) {
    if (CODE_NODES.has(node.name)) return true;
  }
  return false;
}

/**
 * When a web address is pasted over selected text, the text becomes a link
 * to it. Returns null when the paste should behave normally: nothing is
 * selected, the selection spans lines, is already an address, or is code.
 */
export function linkPaste(state: EditorState, pasted: string): TransactionSpec | null {
  const url = pasted.trim();
  if (!isUrl(url)) return null;
  const ranges = state.selection.ranges;
  const usable = ranges.every((range) => {
    const text = state.sliceDoc(range.from, range.to);
    return !range.empty && !text.includes('\n') && !isUrl(text.trim()) && !inCode(state, range.from);
  });
  if (!usable) return null;

  return {
    ...state.changeByRange((range) => {
      const insert = `[${state.sliceDoc(range.from, range.to)}](${url})`;
      return {
        changes: { from: range.from, to: range.to, insert },
        range: EditorSelection.cursor(range.from + insert.length)
      };
    }),
    scrollIntoView: true,
    userEvent: 'input.paste'
  };
}
