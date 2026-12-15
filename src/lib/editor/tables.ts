import { syntaxTree } from '@codemirror/language';
import {
  StateField,
  type EditorState,
  type Extension,
  type StateCommand,
  type TransactionSpec
} from '@codemirror/state';
import { showTooltip, type EditorView, type Tooltip } from '@codemirror/view';
import {
  alignColumn,
  cellIndex,
  cellRange,
  deleteColumn,
  deleteRow,
  formatGrid,
  insertColumn,
  insertRow,
  toGrid,
  type Grid
} from './table-edit';

/** The table the cursor is in. */
export interface TableContext {
  from: number;
  to: number;
  grid: Grid;
  /** The row of the grid the cursor is in; the rule under the header counts as the header. */
  row: number;
  column: number;
}

/**
 * The table around `pos`, when it can be worked on: one that starts its
 * lines, so not one inside a quote or a list.
 */
export function tableContext(
  state: EditorState,
  pos = state.selection.main.head
): TableContext | null {
  for (const side of [-1, 1] as const) {
    for (let node = syntaxTree(state).resolveInner(pos, side); node.parent; node = node.parent) {
      if (node.name !== 'Table') continue;
      const first = state.doc.lineAt(node.from);
      const last = state.doc.lineAt(node.to);
      if (first.from !== node.from || last.to !== node.to) return null;
      const grid = toGrid(state.sliceDoc(node.from, node.to).split('\n'));
      if (grid === null) return null;
      const line = state.doc.lineAt(pos);
      return {
        from: node.from,
        to: node.to,
        grid,
        row: Math.max(0, line.number - first.number - 1),
        column: cellIndex(line.text, pos - line.from, grid.align.length)
      };
    }
  }
  return null;
}

/** Writes `grid` in place of the table and selects the text of one of its cells. */
function rewrite(table: TableContext, grid: Grid, row: number, column: number): TransactionSpec {
  const lines = formatGrid(grid);
  // The rule sits between the header and the rows.
  const index = row === 0 ? 0 : row + 1;
  let start = table.from;
  for (let before = 0; before < index; before++) start += lines[before].length + 1;
  const cell = cellRange(grid, row, column);
  return {
    changes: { from: table.from, to: table.to, insert: lines.join('\n') },
    selection: { anchor: start + cell.from, head: start + cell.to },
    scrollIntoView: true,
    userEvent: 'input'
  };
}

/** A command that works on the table the cursor is in, and is not handled outside one. */
function inTable(
  change: (table: TableContext) => { grid: Grid; row: number; column: number } | null
): StateCommand {
  return ({ state, dispatch }) => {
    const table = tableContext(state);
    if (table === null) return false;
    const next = change(table);
    if (next !== null) dispatch(state.update(rewrite(table, next.grid, next.row, next.column)));
    return true;
  };
}

/** Tab: on to the next cell, lining the table up; past the last cell a new row begins. */
export const nextCell = inTable(({ grid, row, column }) => {
  if (column + 1 < grid.align.length) return { grid, row, column: column + 1 };
  if (row + 1 < grid.rows.length) return { grid, row: row + 1, column: 0 };
  return { grid: insertRow(grid, row + 1), row: row + 1, column: 0 };
});

/** Shift+Tab: back to the cell before. */
export const previousCell = inTable(({ grid, row, column }) => {
  if (column > 0) return { grid, row, column: column - 1 };
  if (row > 0) return { grid, row: row - 1, column: grid.align.length - 1 };
  return { grid, row, column };
});

/**
 * Enter: down to the same column of the next row; under the last row a new
 * one begins. Enter in a last row that is still empty takes that row away
 * and leaves the table, the way it ends a list.
 */
export const nextRow: StateCommand = ({ state, dispatch }) => {
  const table = tableContext(state);
  if (table === null) return false;
  const { grid, row, column } = table;
  const last = row === grid.rows.length - 1;
  if (!last) dispatch(state.update(rewrite(table, grid, row + 1, column)));
  else if (row > 0 && grid.rows[row].every((cell) => cell === '')) {
    const insert = `${formatGrid(deleteRow(grid, row)).join('\n')}\n\n`;
    dispatch(
      state.update({
        changes: { from: table.from, to: table.to, insert },
        selection: { anchor: table.from + insert.length },
        scrollIntoView: true,
        userEvent: 'input'
      })
    );
  } else dispatch(state.update(rewrite(table, insertRow(grid, row + 1), row + 1, column)));
  return true;
};

export const TABLE_ACTIONS = [
  'rowAbove',
  'rowBelow',
  'deleteRow',
  'columnLeft',
  'columnRight',
  'deleteColumn',
  'alignLeft',
  'alignCenter',
  'alignRight'
] as const;

export type TableAction = (typeof TABLE_ACTIONS)[number];

export const tableCommands: Record<TableAction, StateCommand> = {
  // Nothing goes above the header, so there a row is added right under it.
  rowAbove: inTable(({ grid, row, column }) => {
    const at = Math.max(row, 1);
    return { grid: insertRow(grid, at), row: at, column };
  }),
  rowBelow: inTable(({ grid, row, column }) => ({
    grid: insertRow(grid, row + 1),
    row: row + 1,
    column
  })),
  deleteRow: inTable(({ grid, row, column }) => {
    if (row === 0) return null;
    const next = deleteRow(grid, row);
    return { grid: next, row: Math.min(row, next.rows.length - 1), column };
  }),
  columnLeft: inTable(({ grid, row, column }) => ({
    grid: insertColumn(grid, column),
    row,
    column
  })),
  columnRight: inTable(({ grid, row, column }) => ({
    grid: insertColumn(grid, column + 1),
    row,
    column: column + 1
  })),
  deleteColumn: inTable(({ grid, row, column }) => {
    if (grid.align.length < 2) return null;
    const next = deleteColumn(grid, column);
    return { grid: next, row, column: Math.min(column, next.align.length - 1) };
  }),
  alignLeft: inTable(({ grid, row, column }) => ({
    grid: alignColumn(grid, column, 'left'),
    row,
    column
  })),
  alignCenter: inTable(({ grid, row, column }) => ({
    grid: alignColumn(grid, column, 'center'),
    row,
    column
  })),
  alignRight: inTable(({ grid, row, column }) => ({
    grid: alignColumn(grid, column, 'right'),
    row,
    column
  }))
};

/** Starts a table of two columns on a line of its own, with the cursor in its first cell. */
export const insertTable: StateCommand = ({ state, dispatch }) => {
  if (tableContext(state) !== null) return false;
  const line = state.doc.lineAt(state.selection.main.head);
  const grid: Grid = {
    rows: [
      ['', ''],
      ['', '']
    ],
    align: [null, null]
  };
  // A table needs an empty line before it, and one after it to end.
  const blank = line.text.trim() === '';
  const text = (number: number) =>
    number >= 1 && number <= state.doc.lines ? state.doc.line(number).text.trim() : '';
  const lead = !blank ? '\n\n' : text(line.number - 1) === '' ? '' : '\n';
  const trail = text(line.number + 1) === '' ? '' : '\n';
  const at = blank ? line.from : line.to;
  dispatch(
    state.update({
      changes: { from: at, insert: lead + formatGrid(grid).join('\n') + trail },
      selection: { anchor: at + lead.length + 2 },
      scrollIntoView: true,
      userEvent: 'input'
    })
  );
  return true;
};

const SIGNS: Record<TableAction, string> = {
  rowAbove: '↑+',
  rowBelow: '↓+',
  deleteRow: '↕×',
  columnLeft: '←+',
  columnRight: '→+',
  deleteColumn: '↔×',
  alignLeft: '⇤',
  alignCenter: '↔',
  alignRight: '⇥'
};

function toolbar(view: EditorView, label: (action: TableAction | 'toolbar') => string) {
  const dom = document.createElement('div');
  dom.className = 'cm-table-tools';
  dom.setAttribute('role', 'toolbar');
  dom.setAttribute('aria-label', label('toolbar'));
  for (const action of TABLE_ACTIONS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = SIGNS[action];
    button.title = label(action);
    button.setAttribute('aria-label', label(action));
    button.dataset.action = action;
    // Pressing a button must not take the cursor out of the table.
    button.addEventListener('mousedown', (event) => event.preventDefault());
    button.addEventListener('click', () => {
      tableCommands[action](view);
      view.focus();
    });
    dom.append(button);
  }
  return { dom };
}

/** A row of buttons above the table the cursor is in, for changing its rows and columns. */
export function tableTools(label: (action: TableAction | 'toolbar') => string): Extension {
  const at = (state: EditorState): Tooltip | null => {
    const table = tableContext(state);
    return (
      table && {
        pos: table.from,
        above: true,
        strictSide: false,
        arrow: false,
        create: (view) => toolbar(view, label)
      }
    );
  };
  return StateField.define<Tooltip | null>({
    create: at,
    update(tooltip, transaction) {
      if (!transaction.docChanged && !transaction.selection) return tooltip;
      const next = at(transaction.state);
      // The same table keeps its toolbar, so the buttons do not blink while typing.
      return next && tooltip && next.pos === tooltip.pos ? tooltip : next;
    },
    provide: (field) => showTooltip.from(field)
  });
}
