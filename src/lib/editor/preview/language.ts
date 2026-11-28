import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import type { Extension } from '@codemirror/state';
import { GFM, parser, type MarkdownConfig } from '@lezer/markdown';

const DOLLAR = 36;
const BACKSLASH = 92;

const isSpace = (char: string | undefined) => char === undefined || /\s/.test(char);

/**
 * Adds `$inline$` and `$$display$$` math to the Markdown grammar.
 *
 * Inline math must hug its delimiters (`$x$`, not `$ x $`) and may not be
 * followed by a digit, so prices such as "$5 and $10" stay plain text.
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
          for (let i = 1; i < rest.length; i++) {
            if (rest[i] !== '$') continue;
            if (rest.charCodeAt(i - 1) === BACKSLASH || isSpace(rest[i - 1])) continue;
            if (/\d/.test(rest[i + 1] ?? '')) continue;
            length = i;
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

export function markdownSupport(): Extension {
  return markdown({ base: markdownLanguage, extensions: [mathSyntax] });
}
