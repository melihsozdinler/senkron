import {
  autocompletion,
  completionKeymap,
  type Completion,
  type CompletionSource
} from '@codemirror/autocomplete';
import { syntaxTree } from '@codemirror/language';
import type { EditorState, Extension } from '@codemirror/state';
import { keymap } from '@codemirror/view';
import type { FileItem } from '$lib/core/fuzzy';
import { stem } from '$lib/core/paths';
import { foldCase } from '$lib/core/text';

/** Something in the text that leads somewhere when it is followed. */
export interface FollowedLink {
  kind: 'wiki' | 'link' | 'tag';
  /** The name in `[[name]]`, the address of a link, or a tag without its `#`. */
  target: string;
}

/** The link or tag at `pos`, if there is one. */
export function linkAt(state: EditorState, pos: number): FollowedLink | null {
  for (const side of [1, -1] as const) {
    for (let node = syntaxTree(state).resolveInner(pos, side); node.parent; node = node.parent) {
      if (node.name === 'Hashtag') {
        return { kind: 'tag', target: state.sliceDoc(node.from + 1, node.to) };
      }
      if (node.name === 'WikiLink') {
        const target = node.getChild('WikiTarget');
        return target && { kind: 'wiki', target: state.sliceDoc(target.from, target.to) };
      }
      if (node.name === 'Link') {
        const url = node.getChild('URL');
        // A link by reference names its address elsewhere.
        return url && { kind: 'link', target: state.sliceDoc(url.from, url.to) };
      }
    }
  }
  return null;
}

const CODE = new Set(['InlineCode', 'FencedCode', 'CodeBlock', 'CodeText']);

function inCode(state: EditorState, pos: number): boolean {
  for (let node = syntaxTree(state).resolveInner(pos, -1); node.parent; node = node.parent) {
    if (CODE.has(node.name)) return true;
  }
  return false;
}

/**
 * Offers the documents of the open folder after `[[`. A name that several
 * documents share is offered with its folder, so the link says which.
 */
export function wikiCompletions(files: () => FileItem[]): CompletionSource {
  return (context) => {
    const line = context.state.doc.lineAt(context.pos);
    const match = /\[\[([^[\]|#]*)$/.exec(line.text.slice(0, context.pos - line.from));
    if (!match || inCode(context.state, context.pos)) return null;
    const items = files();
    const shared = new Map<string, number>();
    for (const file of items) {
      const key = foldCase(stem(file.name));
      shared.set(key, (shared.get(key) ?? 0) + 1);
    }
    const options = items.map((file): Completion => {
      const name = stem(file.name);
      const unique = shared.get(foldCase(name)) === 1 || file.location === '';
      const label = unique ? name : `${file.location.replace(/\\/g, '/')}/${name}`;
      return {
        label,
        detail: unique ? file.location : undefined,
        type: 'text',
        apply(view, _completion, from, to) {
          // Brackets that close themselves are already there; the cursor goes past them.
          const closed = view.state.sliceDoc(to, to + 2) === ']]';
          const insert = closed ? label : `${label}]]`;
          view.dispatch({
            changes: { from, to, insert },
            selection: { anchor: from + label.length + 2 },
            userEvent: 'input.complete'
          });
        }
      };
    });
    return { from: context.pos - match[1].length, options, validFor: /^[^[\]|#]*$/ };
  };
}

/** Offers the tags already in use once a tag is begun. */
export function tagCompletions(tags: () => string[]): CompletionSource {
  return (context) => {
    const line = context.state.doc.lineAt(context.pos);
    const before = line.text.slice(0, context.pos - line.from);
    const match = /(?:^|[\s(])#([\p{L}\p{N}_][\p{L}\p{N}_/-]*)$/u.exec(before);
    if (!match || inCode(context.state, context.pos)) return null;
    return {
      from: context.pos - match[1].length,
      options: tags().map((tag) => ({ label: tag, type: 'keyword' })),
      validFor: /^[\p{L}\p{N}_/-]*$/u
    };
  };
}

/** Completion for document links and tags; nothing else is completed. */
export function linkCompletion(files: () => FileItem[], tags: () => string[]): Extension {
  return [
    autocompletion({
      override: [wikiCompletions(files), tagCompletions(tags)],
      icons: false
    }),
    keymap.of(completionKeymap)
  ];
}
