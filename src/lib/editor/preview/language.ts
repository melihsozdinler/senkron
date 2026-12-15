import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import type { Extension } from '@codemirror/state';
import { mathSyntax, tagSyntax, wikiSyntax } from '$lib/core/markdown/syntax';

export { markdownParser, mathSyntax } from '$lib/core/markdown/syntax';

/** Markdown language support for the editor: GFM plus math, document links and tags. */
export function markdownSupport(): Extension {
  // Pasting an address over a selection is handled by `paste.ts`, which also
  // leaves code alone and honours Shift for a plain paste.
  return markdown({
    base: markdownLanguage,
    extensions: [mathSyntax, wikiSyntax, tagSyntax],
    pasteURLAsLink: false
  });
}
