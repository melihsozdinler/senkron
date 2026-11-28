import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import type { Extension } from '@codemirror/state';
import { mathSyntax } from '$lib/core/markdown/syntax';

export { markdownParser, mathSyntax } from '$lib/core/markdown/syntax';

/** Markdown language support for the editor: GFM plus math. */
export function markdownSupport(): Extension {
  return markdown({ base: markdownLanguage, extensions: [mathSyntax] });
}
