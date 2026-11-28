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

/** The Markdown dialect used everywhere in the app: GFM plus math. */
export const markdownParser = parser.configure([GFM, mathSyntax]);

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
