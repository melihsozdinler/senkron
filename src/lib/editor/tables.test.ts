// @vitest-environment jsdom
import { EditorState, type StateCommand } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { describe, expect, it } from 'vitest';
import { markdownSupport } from './preview/language';
import {
  insertTable,
  nextCell,
  nextRow,
  previousCell,
  tableCommands,
  tableContext,
  tableTools,
  TABLE_ACTIONS
} from './tables';

const TABLE = '| A | B |\n|---|:-:|\n| one | two |\n| three | four |';

/** Runs `command` on `source` (cursor at `^`) and shows the result with the selection in brackets. */
function run(command: StateCommand, source: string) {
  const pos = source.indexOf('^');
  let state = EditorState.create({
    doc: source.replace('^', ''),
    selection: { anchor: pos },
    extensions: [markdownSupport()]
  });
  const handled = command({ state, dispatch: (transaction) => (state = transaction.state) });
  const { from, to } = state.selection.main;
  const text = state.doc.toString();
  return {
    handled,
    text,
    shown: `${text.slice(0, from)}[${text.slice(from, to)}]${text.slice(to)}`
  };
}

const lines = (text: string) => text.split('\n');

describe('tableContext', () => {
  const context = (source: string) => {
    const pos = source.indexOf('^');
    const state = EditorState.create({
      doc: source.replace('^', ''),
      selection: { anchor: pos },
      extensions: [markdownSupport()]
    });
    return tableContext(state);
  };

  it('knows the row and column of the cursor', () => {
    expect(context(TABLE.replace('one', 'o^ne'))).toMatchObject({ from: 0, row: 1, column: 0 });
    expect(context(TABLE.replace('four', 'fo^ur'))).toMatchObject({ row: 2, column: 1 });
    expect(context(TABLE.replace(':-:', ':^-:'))).toMatchObject({ row: 0, column: 1 });
    expect(context(`intro\n\n${TABLE.replace('B', 'B^')}`)).toMatchObject({
      from: 7,
      row: 0,
      column: 1
    });
  });

  it('has nothing outside a table, or for one inside a quote', () => {
    expect(context(`te^xt\n\n${TABLE}`)).toBeNull();
    expect(context('> | A | B |\n> |---|---|\n> | o^ne | two |')).toBeNull();
  });
});

describe('moving between cells', () => {
  it('goes to the next cell and lines the table up', () => {
    const { shown } = run(nextCell, TABLE.replace('one', 'o^ne'));
    expect(lines(shown)).toEqual([
      '| A     |  B   |',
      '| ----- | :--: |',
      '| one   | [two]  |',
      '| three | four |'
    ]);
  });

  it('wraps to the next row, and starts a new row after the last cell', () => {
    expect(lines(run(nextCell, TABLE.replace('two', 'tw^o')).shown)[3]).toBe('| [three] | four |');
    const { shown } = run(nextCell, TABLE.replace('four', 'fo^ur'));
    expect(lines(shown)).toHaveLength(5);
    expect(lines(shown)[4]).toBe('| []      |      |');
  });

  it('goes back a cell, across rows, and stops at the first', () => {
    expect(lines(run(previousCell, TABLE.replace('two', 'tw^o')).shown)[2]).toBe(
      '| [one]   | two  |'
    );
    expect(lines(run(previousCell, TABLE.replace('one', 'o^ne')).shown)[0]).toBe(
      '| A     |  [B]   |'
    );
    expect(lines(run(previousCell, TABLE.replace('A', 'A^')).shown)[0]).toBe('| [A]     |  B   |');
  });

  it('goes down a row with Enter, adding one under the last', () => {
    expect(lines(run(nextRow, TABLE.replace('two', 'tw^o')).shown)[3]).toBe('| three | [four] |');
    const { shown } = run(nextRow, TABLE.replace('four', 'fo^ur'));
    expect(lines(shown)[4]).toBe('|       |   []   |');
  });

  it('leaves the table from an empty last row', () => {
    const { shown } = run(nextRow, `${TABLE}\n| ^ | |`);
    expect(shown).toBe(
      '| A     |  B   |\n| ----- | :--: |\n| one   | two  |\n| three | four |\n\n[]'
    );
  });

  it('is not in the way outside a table', () => {
    for (const command of [nextCell, previousCell, nextRow]) {
      expect(run(command, 'plain ^text')).toMatchObject({ handled: false, text: 'plain text' });
    }
  });
});

describe('table commands', () => {
  const after = (action: (typeof TABLE_ACTIONS)[number], source: string) =>
    lines(run(tableCommands[action], source).shown);

  it('adds rows above and below, never above the header', () => {
    expect(after('rowAbove', TABLE.replace('three', 'th^ree'))[3]).toBe('| []      |      |');
    expect(after('rowBelow', TABLE.replace('one', 'o^ne'))[3]).toBe('| []      |      |');
    expect(after('rowAbove', TABLE.replace('A', 'A^'))[2]).toBe('| []      |      |');
  });

  it('deletes a row but not the header', () => {
    expect(after('deleteRow', TABLE.replace('one', 'o^ne'))).toEqual([
      '| A     |  B   |',
      '| ----- | :--: |',
      '| [three] | four |'
    ]);
    expect(after('deleteRow', TABLE.replace('four', 'fo^ur'))[2]).toBe('| one | [two] |');
    expect(run(tableCommands.deleteRow, TABLE.replace('A', 'A^')).text).toBe(TABLE);
  });

  it('adds and deletes columns', () => {
    expect(after('columnLeft', TABLE.replace('two', 'tw^o'))[2]).toBe('| one   | []    | two  |');
    expect(after('columnRight', TABLE.replace('two', 'tw^o'))[2]).toBe('| one   | two  | []    |');
    expect(after('deleteColumn', TABLE.replace('two', 'tw^o'))).toEqual([
      '| A     |',
      '| ----- |',
      '| [one]   |',
      '| three |'
    ]);
    const single = '| A |\n|---|\n| o^ne |';
    expect(run(tableCommands.deleteColumn, single).text).toBe(single.replace('^', ''));
  });

  it('aligns the column of the cursor', () => {
    expect(after('alignRight', TABLE.replace('one', 'o^ne'))[1]).toBe('| ----: | :--: |');
    expect(after('alignLeft', TABLE.replace('two', 'tw^o'))[1]).toBe('| ----- | :--- |');
    expect(after('alignCenter', TABLE.replace('two', 'tw^o'))[1]).toBe('| ----- | ---- |');
  });

  it('does nothing outside a table', () => {
    for (const action of TABLE_ACTIONS) {
      expect(run(tableCommands[action], 'plain ^text').handled).toBe(false);
    }
  });
});

describe('insertTable', () => {
  const EMPTY = '|     |     |\n| --- | --- |\n|     |     |';

  it('starts a table on an empty line', () => {
    expect(run(insertTable, '^').shown).toBe(`| []    |     |\n| --- | --- |\n|     |     |`);
    expect(run(insertTable, 'above\n^\nbelow').text).toBe(`above\n\n${EMPTY}\n\nbelow`);
    expect(run(insertTable, 'above\n\n^\n\nbelow').text).toBe(`above\n\n${EMPTY}\n\nbelow`);
  });

  it('starts it under the line being written', () => {
    expect(run(insertTable, 'so^me text\nmore').text).toBe(`some text\n\n${EMPTY}\n\nmore`);
    expect(run(insertTable, 'last li^ne').text).toBe(`last line\n\n${EMPTY}`);
  });

  it('does not start a table inside a table', () => {
    expect(run(insertTable, TABLE.replace('one', 'o^ne')).handled).toBe(false);
  });
});

describe('tableTools', () => {
  const open = (doc: string, anchor: number) => {
    const view = new EditorView({
      parent: document.body,
      state: EditorState.create({
        doc,
        selection: { anchor },
        extensions: [markdownSupport(), tableTools((action) => `do ${action}`)]
      })
    });
    return view;
  };
  const tools = () => document.querySelector('.cm-table-tools');

  it('shows its buttons while the cursor is in a table', () => {
    const view = open(`text\n\n${TABLE}`, 0);
    expect(tools()).toBeNull();
    view.dispatch({ selection: { anchor: 10 } });
    expect(tools()).toHaveAttribute('aria-label', 'do toolbar');
    const buttons = [...tools()!.querySelectorAll('button')];
    expect(buttons.map((button) => button.title)).toEqual(
      TABLE_ACTIONS.map((action) => `do ${action}`)
    );
    const same = tools();
    view.dispatch({ changes: { from: 10, insert: 'x' } });
    expect(tools()).toBe(same);
    view.dispatch({ selection: { anchor: 0 } });
    expect(tools()).toBeNull();
    view.destroy();
  });

  it('runs the command of the button pressed and keeps the cursor', () => {
    const view = open(TABLE, TABLE.indexOf('one'));
    const button = tools()!.querySelector<HTMLButtonElement>('[data-action="rowBelow"]')!;
    const down = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    button.dispatchEvent(down);
    expect(down.defaultPrevented).toBe(true);
    button.click();
    expect(view.state.doc.lines).toBe(5);
    expect(view.hasFocus).toBe(true);
    view.destroy();
  });
});
