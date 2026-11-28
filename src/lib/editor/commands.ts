import { EditorSelection, type StateCommand } from '@codemirror/state';
import type { KeyBinding } from '@codemirror/view';

/**
 * Wraps each selection in `marker`, or removes the marker when the selection
 * already has it (just inside or just outside the selected text).
 */
export function toggleWrap(marker: string): StateCommand {
  const size = marker.length;
  return ({ state, dispatch }) => {
    const transaction = state.changeByRange((range) => {
      const { from, to } = range;
      const text = state.sliceDoc(from, to);
      const before = state.sliceDoc(Math.max(0, from - size), from);
      const after = state.sliceDoc(to, to + size);

      if (before === marker && after === marker) {
        return {
          changes: [
            { from: from - size, to: from },
            { from: to, to: to + size }
          ],
          range: EditorSelection.range(from - size, to - size)
        };
      }
      if (text.length >= 2 * size && text.startsWith(marker) && text.endsWith(marker)) {
        return {
          changes: [
            { from, to: from + size },
            { from: to - size, to }
          ],
          range: EditorSelection.range(from, to - 2 * size)
        };
      }
      return {
        changes: [
          { from, insert: marker },
          { from: to, insert: marker }
        ],
        range: EditorSelection.range(from + size, to + size)
      };
    });
    dispatch(state.update(transaction, { scrollIntoView: true, userEvent: 'input.format' }));
    return true;
  };
}

/** Turns the selection into a link and selects the part still to be filled in. */
export const insertLink: StateCommand = ({ state, dispatch }) => {
  const transaction = state.changeByRange((range) => {
    const text = state.sliceDoc(range.from, range.to);
    const label = text === '' ? 'text' : text;
    const insert = `[${label}](url)`;
    const selected =
      text === ''
        ? EditorSelection.range(range.from + 1, range.from + 1 + label.length)
        : EditorSelection.range(range.from + label.length + 3, range.from + label.length + 6);
    return { changes: { from: range.from, to: range.to, insert }, range: selected };
  });
  dispatch(state.update(transaction, { scrollIntoView: true, userEvent: 'input.format' }));
  return true;
};

export const toggleBold = toggleWrap('**');
export const toggleItalic = toggleWrap('_');
export const toggleStrikethrough = toggleWrap('~~');
export const toggleCode = toggleWrap('`');

export const formatKeymap: KeyBinding[] = [
  { key: 'Mod-b', run: toggleBold },
  { key: 'Mod-i', run: toggleItalic },
  { key: 'Mod-k', run: insertLink },
  { key: 'Mod-Shift-x', run: toggleStrikethrough },
  { key: 'Mod-Shift-m', run: toggleCode }
];
