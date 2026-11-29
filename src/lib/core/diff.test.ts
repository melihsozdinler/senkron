import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  diffLines,
  diffBlocks,
  lineSections,
  pairRows,
  rowSections,
  diffSequence,
  diffStats,
  diffWords,
  MAX_DISTANCE,
  splitLines,
  type DiffLine
} from './diff';

const letters = (text: string) => [...text];
/** `=a -b +c`: the ops in a compact form. */
const show = (a: string, b: string) =>
  diffSequence(letters(a), letters(b))
    .map((op) =>
      op.kind === 'same' ? `=${a[op.a]}` : op.kind === 'removed' ? `-${a[op.a]}` : `+${b[op.b]}`
    )
    .join(' ');

describe('diffSequence', () => {
  it('handles empty and equal inputs', () => {
    expect(show('', '')).toBe('');
    expect(show('abc', 'abc')).toBe('=a =b =c');
    expect(show('', 'ab')).toBe('+a +b');
    expect(show('ab', '')).toBe('-a -b');
  });

  it('finds additions, removals and replacements', () => {
    expect(show('abc', 'abxc')).toBe('=a =b +x =c');
    expect(show('abxc', 'abc')).toBe('=a =b -x =c');
    expect(show('abc', 'axc')).toBe('=a -b +x =c');
    expect(show('abc', 'xyz')).toBe('-a -b -c +x +y +z');
    expect(show('abcabba', 'cbabac')).toBe('-a -b =c +b =a =b -b =a +c');
  });

  it('puts removals before additions in a mixed run', () => {
    expect(show('xaby', 'xcdey')).toBe('=x -a -b +c +d +e =y');
  });

  const sequence = fc.array(fc.constantFrom('a', 'b', 'c', 'd'), { maxLength: 30 });

  it('always describes a way from one sequence to the other', () => {
    fc.assert(
      fc.property(sequence, sequence, (a, b) => {
        const ops = diffSequence(a, b);
        const before = ops.filter((op) => op.kind !== 'added').map((op) => a[op.a]);
        const after = ops.filter((op) => op.kind !== 'removed').map((op) => b[op.b]);
        expect(before).toEqual(a);
        expect(after).toEqual(b);
        for (const op of ops) if (op.kind === 'same') expect(a[op.a]).toBe(b[op.b]);
      })
    );
  });

  it('never keeps less than the longest common subsequence', () => {
    const lcs = (a: string[], b: string[]) => {
      const table = Array.from({ length: a.length + 1 }, () =>
        new Array<number>(b.length + 1).fill(0)
      );
      for (let i = 1; i <= a.length; i++)
        for (let j = 1; j <= b.length; j++)
          table[i][j] =
            a[i - 1] === b[j - 1]
              ? table[i - 1][j - 1] + 1
              : Math.max(table[i - 1][j], table[i][j - 1]);
      return table[a.length][b.length];
    };
    fc.assert(
      fc.property(sequence, sequence, (a, b) => {
        expect(diffSequence(a, b).filter((op) => op.kind === 'same')).toHaveLength(lcs(a, b));
      })
    );
  });
});

describe('splitLines', () => {
  it('ignores a final line break and either kind of line ending', () => {
    expect(splitLines('')).toEqual([]);
    expect(splitLines('a')).toEqual(['a']);
    expect(splitLines('a\nb\n')).toEqual(['a', 'b']);
    expect(splitLines('a\r\nb\r\n')).toEqual(['a', 'b']);
    expect(splitLines('a\n\n')).toEqual(['a', '']);
    expect(splitLines('\n')).toEqual(['']);
  });
});

describe('diffWords', () => {
  it('marks the words only one side has', () => {
    expect(diffWords('the quick fox', 'the slow fox')).toEqual({
      left: [
        { text: 'the ', changed: false },
        { text: 'quick', changed: true },
        { text: ' fox', changed: false }
      ],
      right: [
        { text: 'the ', changed: false },
        { text: 'slow', changed: true },
        { text: ' fox', changed: false }
      ]
    });
  });

  it('treats letters of any script as words and punctuation on its own', () => {
    const parts = diffWords('Işık güzel.', 'Işık çok güzel!');
    expect(parts.right.filter((part) => part.changed).map((part) => part.text)).toEqual([
      'çok ',
      '!'
    ]);
    expect(parts.left.filter((part) => part.changed).map((part) => part.text)).toEqual(['.']);
  });

  it('gives back the whole text on each side', () => {
    fc.assert(
      fc.property(fc.string(), fc.string(), (left, right) => {
        const parts = diffWords(left, right);
        expect(parts.left.map((part) => part.text).join('')).toBe(left);
        expect(parts.right.map((part) => part.text).join('')).toBe(right);
      })
    );
  });
});

const brief = (lines: DiffLine[]) =>
  lines.map(
    (line) =>
      `${line.left ?? '-'}:${line.right ?? '-'} ${{ same: ' ', removed: '-', added: '+' }[line.kind]}${line.text}`
  );

describe('diffLines', () => {
  it('numbers the lines of each side', () => {
    expect(brief(diffLines('a\nb\nc\n', 'a\nc\nd\n'))).toEqual([
      '1:1  a',
      '2:- -b',
      '3:2  c',
      '-:3 +d'
    ]);
  });

  it('finds nothing between a text and itself, whatever the line endings', () => {
    expect(diffStats(diffLines('a\nb\n', 'a\r\nb'))).toEqual({ added: 0, removed: 0 });
    expect(diffLines('', '')).toEqual([]);
  });

  it('shows what changed inside an edited line', () => {
    const [before, after] = diffLines('# A fine title\n', '# A better title\n');
    expect(before.parts).toEqual([
      { text: '# A ', changed: false },
      { text: 'fine', changed: true },
      { text: ' title', changed: false }
    ]);
    expect(after.parts?.find((part) => part.changed)?.text).toBe('better');
  });

  it('pairs edited lines in order', () => {
    const lines = diffLines(
      'one apple here\ntwo pears there\n',
      'one orange here\ntwo plums there\n'
    );
    expect(lines.map((line) => line.kind)).toEqual(['removed', 'removed', 'added', 'added']);
    expect(lines[0].parts?.[1]).toEqual({ text: 'apple', changed: true });
    expect(lines[3].parts?.[1]).toEqual({ text: 'plums', changed: true });
  });

  it('leaves unrelated lines, and uneven replacements, whole', () => {
    const unrelated = diffLines('alpha beta gamma\n', 'one two three four\n');
    expect(unrelated.every((line) => line.parts === undefined)).toBe(true);
    const uneven = diffLines('x\nshared words a\ny\n', 'x\nshared words b\nshared words c\ny\n');
    expect(uneven.every((line) => line.parts === undefined)).toBe(true);
    expect(diffLines('\n', 'text\n').every((line) => line.parts === undefined)).toBe(true);
  });

  it('counts added and removed lines', () => {
    expect(diffStats(diffLines('a\nb\nc\n', 'a\nx\ny\nz\n'))).toEqual({ added: 3, removed: 2 });
  });

  it('rebuilds both texts from its lines', () => {
    const text = fc.array(fc.constantFrom('a', 'b', 'c x', 'c y', ''), {
      minLength: 1,
      maxLength: 20
    });
    fc.assert(
      fc.property(text, text, (a, b) => {
        const lines = diffLines(a.join('\n') + '\n', b.join('\n') + '\n');
        expect(lines.filter((line) => line.kind !== 'added').map((line) => line.text)).toEqual(a);
        expect(lines.filter((line) => line.kind !== 'removed').map((line) => line.text)).toEqual(b);
        expect(lines.filter((line) => line.left !== null).map((line) => line.left)).toEqual(
          a.map((_, i) => i + 1)
        );
        expect(lines.filter((line) => line.right !== null).map((line) => line.right)).toEqual(
          b.map((_, i) => i + 1)
        );
      })
    );
  });
});

describe('lineSections', () => {
  const numbered = (count: number) => Array.from({ length: count }, (_, i) => `line ${i + 1}`);
  const shape = (left: string[], right: string[], context?: number) =>
    lineSections(diffLines(left.join('\n'), right.join('\n')), context).map((section) =>
      section.kind === 'gap' ? `gap ${section.count}` : `lines ${section.items.length}`
    );

  it('is empty when nothing differs', () => {
    expect(shape(numbered(5), numbered(5))).toEqual([]);
    expect(shape([], [])).toEqual([]);
  });

  it('keeps context around a change and hides the rest', () => {
    const right = numbered(20);
    right[9] = 'changed';
    expect(shape(numbered(20), right)).toEqual(['gap 6', 'lines 8', 'gap 7']);
    expect(shape(numbered(20), right, 1)).toEqual(['gap 8', 'lines 4', 'gap 9']);
    expect(shape(numbered(20), right, 0)).toEqual(['gap 9', 'lines 2', 'gap 10']);
  });

  it('joins changes whose context touches and does not hide a single line', () => {
    const right = numbered(20);
    right[4] = 'changed';
    right[11] = 'changed too';
    // Lines 2-8 and 9-15 are context; nothing lies between them.
    expect(shape(numbered(20), right)).toEqual(['lines 17', 'gap 5']);
    right[11] = 'line 12';
    right[12] = 'changed too';
    // One unchanged line between the two contexts stays visible.
    expect(shape(numbered(20), right)).toEqual(['lines 18', 'gap 4']);
  });

  it('shows everything when the change is at the very start', () => {
    expect(shape(['a', 'b'], ['x', 'b'])).toEqual(['lines 3']);
  });
});

describe('diffBlocks', () => {
  it('compares whole blocks and numbers them', () => {
    expect(brief(diffBlocks(['# A', 'one', 'two'], ['# A', 'one!', 'two', 'three']))).toEqual([
      '1:1  # A',
      '2:- -one',
      '-:2 +one!',
      '3:3  two',
      '-:4 +three'
    ]);
    expect(diffBlocks([], [])).toEqual([]);
  });
});

describe('pairRows', () => {
  const cells = (left: string, right: string) =>
    pairRows(diffLines(left, right)).map(
      (row) => `${row.left?.text ?? ''}|${row.right?.text ?? ''}${row.changed ? ' *' : ''}`
    );

  it('puts unchanged lines on both sides and replacements beside each other', () => {
    expect(cells('a\nb\nc\n', 'a\nx\nc\n')).toEqual(['a|a', 'b|x *', 'c|c']);
  });

  it('leaves the other side empty for lines without a counterpart', () => {
    expect(cells('a\nb\n', 'a\n')).toEqual(['a|a', 'b| *']);
    expect(cells('a\n', 'a\nb\n')).toEqual(['a|a', '|b *']);
    expect(cells('k\nb\nc\nd\nk\n', 'k\nx\nk\n')).toEqual(['k|k', 'b|x *', 'c| *', 'd| *', 'k|k']);
    expect(cells('k\nb\nk\n', 'k\nx\ny\nk\n')).toEqual(['k|k', 'b|x *', '|y *', 'k|k']);
    expect(cells('', '')).toEqual([]);
  });

  it('collapses unchanged rows like lines', () => {
    const left = Array.from({ length: 12 }, (_, i) => `line ${i + 1}`);
    const right = [...left];
    right[11] = 'changed';
    const sections = rowSections(pairRows(diffLines(left.join('\n'), right.join('\n'))));
    expect(
      sections.map((section) => (section.kind === 'gap' ? section.count : section.items.length))
    ).toEqual([8, 4]);
    expect(rowSections(pairRows(diffLines('a\n', 'a\n')))).toEqual([]);
  });
});

describe('large and very different inputs', () => {
  it('still finds a small change in a long text', () => {
    const left = Array.from({ length: 50_000 }, (_, i) => `line ${i}`);
    const right = [...left];
    right[25_000] = 'changed';
    right.splice(40_000, 0, 'inserted');
    const ops = diffSequence(left, right);
    expect(ops.filter((op) => op.kind === 'removed')).toHaveLength(1);
    expect(ops.filter((op) => op.kind === 'added')).toHaveLength(2);
  });

  it('gives up lining up texts with nothing in common instead of exhausting memory', () => {
    const size = MAX_DISTANCE;
    const left = Array.from({ length: size }, (_, i) => `a${i}`);
    const right = Array.from({ length: size }, (_, i) => `b${i}`);
    const started = Date.now();
    const ops = diffSequence(['same', ...left, 'end'], ['same', ...right, 'end']);
    expect(Date.now() - started).toBeLessThan(5000);
    expect(ops[0].kind).toBe('same');
    expect(ops[ops.length - 1]).toEqual({ kind: 'same', a: size + 1, b: size + 1 });
    expect(ops.filter((op) => op.kind === 'removed').map((op) => op.a)).toEqual(
      left.map((_, i) => i + 1)
    );
    expect(ops.filter((op) => op.kind === 'added').map((op) => op.b)).toEqual(
      right.map((_, i) => i + 1)
    );
    // Removals still come before additions.
    expect(ops.findIndex((op) => op.kind === 'added')).toBe(size + 1);
  });

  it('handles a hundred thousand changed lines without overflowing the stack', () => {
    const left = Array.from({ length: 150_000 }, (_, i) => `a${i}`);
    const lines = diffLines(left.join('\n'), '');
    expect(lines).toHaveLength(150_000);
    expect(lineSections(lines)).toHaveLength(1);
  });
});
