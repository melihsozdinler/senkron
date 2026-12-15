import { GFM, parser, type MarkdownConfig } from '@lezer/markdown';

const DOLLAR = 36;
const BACKSLASH = 92;

const isSpace = (char: string | undefined) => char === undefined || /\s/.test(char);

/**
 * Adds `$inline$` and `$$display$$` math to the Markdown grammar.
 *
 * Inline math must hug its delimiters (`$x$`, not `$ x $`), ends at the next
 * `$`, and may not be followed by a digit, so prices such as "$5 and $10"
 * stay plain text.
 * Display math may span lines but, being inline syntax, not blank lines.
 */
export const mathSyntax: MarkdownConfig = {
  defineNodes: [{ name: 'InlineMath' }, { name: 'BlockMath' }, { name: 'MathMark' }],
  parseInline: [
    {
      name: 'Math',
      parse(cx, next, pos) {
        if (next !== DOLLAR) return -1;
        const display = cx.char(pos + 1) === DOLLAR;
        const width = display ? 2 : 1;
        const start = pos + width;
        const rest = cx.slice(start, cx.end);

        let length = -1;
        if (display) {
          length = rest.indexOf('$$');
          if (length >= 0 && rest.slice(0, length).trim() === '') length = -1;
        } else if (!isSpace(rest[0]) && rest[0] !== '$') {
          // Only the first unescaped `$` can close the formula; if it does not
          // qualify, this `$` was not math at all.
          for (let i = 1; i < rest.length; i++) {
            if (rest[i] !== '$' || rest.charCodeAt(i - 1) === BACKSLASH) continue;
            if (!isSpace(rest[i - 1]) && !/\d/.test(rest[i + 1] ?? '')) length = i;
            break;
          }
        }
        if (length < 0) return -1;

        const close = start + length;
        return cx.addElement(
          cx.elt(display ? 'BlockMath' : 'InlineMath', pos, close + width, [
            cx.elt('MathMark', pos, start),
            cx.elt('MathMark', close, close + width)
          ])
        );
      }
    }
  ]
};

const OPEN_BRACKET = 91;
const HASH = 35;

/**
 * Adds `[[Document]]` links to the grammar: `[[Name]]`, `[[Name#Heading]]`
 * and `[[Name|shown text]]`. A link stays on one line and holds no brackets.
 */
export const wikiSyntax: MarkdownConfig = {
  defineNodes: [
    { name: 'WikiLink' },
    { name: 'WikiMark' },
    { name: 'WikiTarget' },
    { name: 'WikiLabel' }
  ],
  parseInline: [
    {
      name: 'WikiLink',
      before: 'Link',
      parse(cx, next, pos) {
        if (next !== OPEN_BRACKET || cx.char(pos + 1) !== OPEN_BRACKET) return -1;
        const start = pos + 2;
        const match = /^([^[\]|\n]+)(\|[^[\]|\n]+)?\]\]/.exec(cx.slice(start, cx.end));
        if (!match || match[1].trim() === '') return -1;
        const targetEnd = start + match[1].length;
        const close = start + match[0].length - 2;
        const parts = [cx.elt('WikiMark', pos, start), cx.elt('WikiTarget', start, targetEnd)];
        if (match[2]) {
          parts.push(cx.elt('WikiMark', targetEnd, targetEnd + 1));
          parts.push(cx.elt('WikiLabel', targetEnd + 1, close));
        }
        parts.push(cx.elt('WikiMark', close, close + 2));
        return cx.addElement(cx.elt('WikiLink', pos, close + 2, parts));
      }
    }
  ]
};

/** What a tag is made of after its `#`: letters, digits, `_`, `-` and `/`. */
const TAG = /^[\p{L}\p{N}_][\p{L}\p{N}_/-]*/u;

/**
 * Adds `#tags` to the grammar. A tag starts a word, holds at least one
 * letter (so `#1` stays an issue number) and is not a heading, which needs
 * a space after its `#`.
 */
export const tagSyntax: MarkdownConfig = {
  defineNodes: [{ name: 'Hashtag' }],
  parseInline: [
    {
      name: 'Hashtag',
      parse(cx, next, pos) {
        if (next !== HASH) return -1;
        if (pos > cx.offset && !/[\s(]/.test(cx.slice(pos - 1, pos))) return -1;
        const match = TAG.exec(cx.slice(pos + 1, Math.min(cx.end, pos + 81)));
        if (!match) return -1;
        const name = match[0].replace(/[-/]+$/, '');
        if (!/\p{L}/u.test(name)) return -1;
        return cx.addElement(cx.elt('Hashtag', pos, pos + 1 + name.length));
      }
    }
  ]
};

/** What the app adds to GitHub-flavoured Markdown. */
export const markdownExtensions = [GFM, mathSyntax, wikiSyntax, tagSyntax];

/** The Markdown dialect used everywhere in the app: GFM plus math, document links and tags. */
export const markdownParser = parser.configure(markdownExtensions);

/** Nodes whose `$` characters must be left exactly as written. */
const VERBATIM = new Set([
  'InlineMath',
  'BlockMath',
  'InlineCode',
  'FencedCode',
  'CodeBlock',
  'Escape',
  'URL',
  'Autolink',
  'HTMLBlock',
  'HTMLTag',
  'LinkReference'
]);

/**
 * Backslash-escapes every `$` that the editor does not treat as math, so
 * that other Markdown tools reading the result agree with the live preview
 * about what is math (for example in "costs $5 and $10").
 */
export function escapeStrayDollars(markdown: string): string {
  if (!markdown.includes('$')) return markdown;
  const keep: [number, number][] = [];
  markdownParser.parse(markdown).iterate({
    enter(node) {
      if (!VERBATIM.has(node.name)) return;
      keep.push([node.from, node.to]);
      return false;
    }
  });

  let result = '';
  let last = 0;
  let index = 0;
  for (let pos = markdown.indexOf('$'); pos >= 0; pos = markdown.indexOf('$', pos + 1)) {
    while (index < keep.length && keep[index][1] <= pos) index++;
    if (index < keep.length && keep[index][0] <= pos) continue;
    result += `${markdown.slice(last, pos)}\\$`;
    last = pos + 1;
  }
  return result + markdown.slice(last);
}
