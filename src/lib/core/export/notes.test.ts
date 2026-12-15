import fc from 'fast-check';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import { unified } from 'unified';
import { describe, expect, it } from 'vitest';
import { escapeStrayDollars } from '../markdown/syntax';
import {
  markNotes,
  offsetMapper,
  orderNotes,
  plainWikiLinks,
  type ExportNote,
  type MarkNode
} from './notes';

const parse = (markdown: string) =>
  unified().use(remarkParse).use(remarkGfm).parse(markdown) as MarkNode;

/** The tree as text, with each mark shown as `{n:text}` and each reference as `^n`. */
function shown(node: MarkNode): string {
  if (node.type === 'noteMark')
    return `{${node.note}${node.first ? '!' : ''}:${(node.children ?? []).map(shown).join('')}}`;
  if (node.type === 'noteRef') return `^${node.note}`;
  if (node.children) return node.children.map(shown).join(node.type === 'root' ? '\n' : '');
  return node.value ?? '';
}

const on = (markdown: string, quote: string, text = 'note'): ExportNote => {
  const from = markdown.indexOf(quote);
  return { text, quote, range: { from, to: from + quote.length } };
};

describe('markNotes', () => {
  it('marks the commented words and numbers the comments in the order of the text', () => {
    const markdown = 'Hello brave new world.\n\nSecond paragraph here.';
    const notes = [on(markdown, 'paragraph', 'b'), on(markdown, 'brave new', 'a')];
    const tree = parse(markdown);
    const placed = markNotes(tree, notes);
    expect(shown(tree)).toBe('Hello {1!:brave new}^1 world.\nSecond {2!:paragraph}^2 here.');
    expect(placed.map((note) => [note.text, note.number])).toEqual([
      ['b', 2],
      ['a', 1]
    ]);
  });

  it('follows a comment through formatting, as several marks with one reference', () => {
    const markdown = 'Some **bold and *nested* text** after `code` end.';
    const tree = parse(markdown);
    markNotes(tree, [on(markdown, 'bold and *nested* text** after `code`')]);
    expect(shown(tree)).toBe('Some {1!:bold and }{1:nested}{1: text}{1: after }{1:code}^1 end.');
  });

  it('marks text written with escapes as one piece', () => {
    const markdown = 'A \\*star\\* and more.';
    const tree = parse(markdown);
    markNotes(tree, [on(markdown, 'star')]);
    expect(shown(tree)).toBe('{1!:A *star* and more.}^1');
  });

  it('gives overlapping comments each their own words', () => {
    const markdown = 'one two three four';
    const tree = parse(markdown);
    const placed = markNotes(tree, [on(markdown, 'one two three'), on(markdown, 'three four')]);
    expect(shown(tree)).toBe('{1!:one two }{1:three}^1{2!: four}^2');
    expect(placed.map((note) => note.number)).toEqual([1, 2]);
  });

  it('keeps no number for a comment that cannot be marked, or has no place', () => {
    const markdown = 'text\n\n```\ncode here\n```\n';
    const tree = parse(markdown);
    const placed = markNotes(tree, [
      on(markdown, 'code here'),
      { text: 'general', quote: null, range: null },
      { text: 'empty', quote: '', range: { from: 2, to: 2 } },
      on(markdown, 'text')
    ]);
    expect(placed.map((note) => note.number)).toEqual([null, null, null, 1]);
    expect(orderNotes(placed).map((note) => note.text)).toEqual([
      'note',
      'note',
      'general',
      'empty'
    ]);
    expect(orderNotes(placed)[0].number).toBe(1);
  });

  it('marks words inside table cells and list items', () => {
    const markdown = '- item one\n\n| a | b |\n|---|---|\n| cell | x |\n';
    const tree = parse(markdown);
    const placed = markNotes(tree, [on(markdown, 'cell'), on(markdown, 'item')]);
    expect(placed.map((note) => note.number)).toEqual([2, 1]);
    expect(shown(tree)).toContain('{1!:item}^1 one');
    expect(shown(tree)).toContain('{2!:cell}^2');
  });

  it('finds the words again after stray dollar signs were escaped', () => {
    const markdown = 'It costs $5 and $10, said the *seller* today.';
    const escaped = escapeStrayDollars(markdown);
    expect(escaped).not.toBe(markdown);
    const tree = parse(escaped);
    markNotes(tree, [on(markdown, 'seller')], offsetMapper(markdown, escaped));
    expect(shown(tree)).toContain('{1!:seller}^1');
  });

  it('never loses or adds text', () => {
    const word = fc.stringMatching(/^[a-z]{1,6}$/);
    fc.assert(
      fc.property(
        fc.array(word, { minLength: 1, maxLength: 12 }),
        fc.nat(),
        fc.nat(),
        fc.nat(),
        fc.nat(),
        (words, a, b, c, d) => {
          const markdown = words.join(' ');
          const at = (n: number) => n % (markdown.length + 1);
          const range = (x: number, y: number) => ({
            from: Math.min(at(x), at(y)),
            to: Math.max(at(x), at(y))
          });
          const tree = parse(markdown);
          markNotes(tree, [
            { text: '1', quote: '', range: range(a, b) },
            { text: '2', quote: '', range: range(c, d) }
          ]);
          const plain = shown(tree).replace(/\{\d!?:|\}|\^\d/g, '');
          expect(plain).toBe(markdown);
        }
      )
    );
  });
});

describe('offsetMapper', () => {
  it('counts the characters put in before a position', () => {
    const map = offsetMapper('a$b$c', 'a\\$b\\$c');
    expect([0, 1, 2, 3, 4, 5].map(map)).toEqual([0, 2, 3, 5, 6, 7]);
    expect(map(99)).toBe(7);
    expect(map(-1)).toBe(0);
  });

  it('is the same position when nothing was put in', () => {
    expect(offsetMapper('abc', 'abc')(2)).toBe(2);
  });
});

describe('plainWikiLinks', () => {
  it('writes document links as the words a reader should see', () => {
    const tree = parse('See [[Plan]] and [[notes/Plan#Top| the plan ]], not `[[code]]`.');
    plainWikiLinks(tree);
    expect(shown(tree)).toBe('See Plan and the plan, not [[code]].');
  });
});
