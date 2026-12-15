import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { EditorView } from '@codemirror/view';
import { tags, type Tag } from '@lezer/highlight';

/** Colors come from CSS variables so light and dark mode share one theme. */
export const editorTheme = EditorView.theme({
  '&': {
    color: 'var(--text)',
    backgroundColor: 'var(--surface)',
    fontSize: '15px'
  },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': {
    fontFamily: 'var(--editor-font)',
    lineHeight: '1.65',
    overflow: 'auto'
  },
  '.cm-content': {
    // The side margins are kept outside the content: the editor draws a selection
    // as wide as the content, and it should not reach past a code block.
    maxWidth: 'min(43rem, calc(100% - 3rem))',
    margin: '0 auto',
    padding: '2rem 0 40vh',
    caretColor: 'var(--accent)'
  },
  '.cm-cursor': { borderLeftColor: 'var(--accent)' },
  '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground':
    { backgroundColor: 'var(--selection)' },

  // Find and replace panel
  '.cm-panels': {
    backgroundColor: 'var(--chrome)',
    color: 'var(--text)',
    fontFamily: 'var(--font-ui)',
    fontSize: '13px'
  },
  '.cm-panels.cm-panels-top': { borderBottom: '1px solid var(--border)' },
  '.cm-panel.cm-search': {
    padding: '6px 10px',
    display: 'flex',
    flexWrap: 'wrap',
    gap: '4px 6px',
    alignItems: 'center'
  },
  '.cm-panel.cm-search br': { flexBasis: '100%', height: '0', content: '""' },
  '.cm-panel.cm-search label': {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '3px',
    fontSize: '12px',
    color: 'var(--text-muted)'
  },
  '.cm-textfield': {
    padding: '3px 7px',
    border: '1px solid var(--border-strong)',
    borderRadius: '5px',
    backgroundColor: 'var(--surface)',
    color: 'var(--text)',
    fontSize: '13px'
  },
  '.cm-textfield:focus': { outline: '2px solid var(--accent)', outlineOffset: '-1px' },
  '.cm-button': {
    padding: '3px 9px',
    border: '1px solid var(--border-strong)',
    borderRadius: '5px',
    backgroundImage: 'none',
    backgroundColor: 'var(--surface)',
    color: 'var(--text)',
    fontSize: '12px',
    cursor: 'pointer'
  },
  '.cm-button:hover': { backgroundColor: 'var(--hover)' },
  '.cm-panel.cm-search [name=close]': {
    color: 'var(--text-muted)',
    fontSize: '18px',
    cursor: 'pointer'
  },
  '.cm-searchMatch': { backgroundColor: 'var(--match)', borderRadius: '2px' },
  '.cm-searchMatch.cm-searchMatch-selected': { backgroundColor: 'var(--match-current)' },
  '.cm-selectionMatch': { backgroundColor: 'var(--match)' },

  // Live preview
  '.cm-md-h1, .cm-md-h2, .cm-md-h3, .cm-md-h4, .cm-md-h5, .cm-md-h6': { lineHeight: '1.3' },
  '.cm-md-h1': { paddingTop: '0.3em', paddingBottom: '0.25em' },
  '.cm-md-h2': {
    paddingTop: '0.6em',
    paddingBottom: '0.2em',
    borderBottom: '1px solid var(--border)'
  },
  '.cm-md-h3, .cm-md-h4': { paddingTop: '0.5em', paddingBottom: '0.1em' },
  '.cm-md-h6': { color: 'var(--text-muted)' },
  // Text that carries a comment
  '.cm-note': {
    backgroundColor: 'var(--note-tint)',
    borderBottom: '2px solid var(--note-line)',
    borderRadius: '2px 2px 0 0'
  },
  '.cm-note.cm-note-resolved': {
    backgroundColor: 'transparent',
    borderBottom: '1px dotted var(--note-line)'
  },
  '.cm-md-code': {
    fontFamily: 'var(--font-mono)',
    fontSize: '0.92em',
    backgroundColor: 'var(--code-tint)',
    borderRadius: '4px',
    padding: '0.1em 0.3em'
  },
  '.cm-md-codeblock': {
    fontFamily: 'var(--font-mono)',
    fontSize: '0.92em',
    backgroundColor: 'var(--code-tint)',
    paddingLeft: '0.9em',
    paddingRight: '0.9em'
  },
  '.cm-md-code-info': { color: 'var(--text-muted)', fontSize: '0.85em' },
  // The line of a hidden closing fence.
  '.cm-md-codeblock-end': { lineHeight: '0.7' },
  // The copy button sits on the end of the block's first line.
  '.cm-md-codeblock:has(.cm-md-copy)': { position: 'relative' },
  '.cm-md-copy': {
    position: 'absolute',
    top: '0.15rem',
    insetInlineEnd: '0.3rem',
    padding: '0.05em 0.6em',
    border: '1px solid var(--border-strong)',
    borderRadius: '6px',
    background: 'var(--surface)',
    color: 'var(--text-muted)',
    fontFamily: 'var(--font-ui, inherit)',
    fontSize: '0.75rem',
    lineHeight: '1.5',
    cursor: 'pointer',
    userSelect: 'none'
  },
  '.cm-md-copy:hover, .cm-md-copy:focus-visible, .cm-md-copy-done': { color: 'var(--text)' },
  '.cm-md-quote': {
    borderLeft: '3px solid var(--border-strong)',
    paddingLeft: '0.9em',
    color: 'var(--text-muted)'
  },
  '.cm-md-link': {
    color: 'var(--accent)',
    textDecoration: 'underline',
    textUnderlineOffset: '2px'
  },
  '.cm-tooltip.cm-table-tools': {
    display: 'flex',
    gap: '2px',
    padding: '3px',
    border: '1px solid var(--border-strong)',
    borderRadius: '8px',
    background: 'var(--surface)',
    boxShadow: '0 6px 18px rgb(0 0 0 / 14%)'
  },
  '.cm-table-tools button': {
    minWidth: '1.9rem',
    height: '1.6rem',
    padding: '0 0.3rem',
    border: '0',
    borderRadius: '5px',
    background: 'none',
    color: 'var(--text)',
    font: 'inherit',
    fontSize: '0.8rem',
    cursor: 'pointer'
  },
  '.cm-table-tools button:hover, .cm-table-tools button:focus-visible': {
    background: 'var(--hover)',
    outline: 'none'
  },
  '.cm-table-tools button:nth-child(3), .cm-table-tools button:nth-child(6)': {
    marginInlineEnd: '6px'
  },
  '.cm-md-wikilink': { textDecorationStyle: 'dotted' },
  '.cm-md-tag': {
    padding: '0.05em 0.4em',
    borderRadius: '999px',
    background: 'var(--hover)',
    color: 'var(--accent)',
    fontSize: '0.92em'
  },
  '.cm-md-list-mark, .cm-md-bullet': { color: 'var(--text-muted)' },
  '.cm-md-task-done': { color: 'var(--text-muted)', textDecoration: 'line-through' },
  '.cm-md-checkbox': {
    margin: '0 0.45em 0 0',
    verticalAlign: 'middle',
    accentColor: 'var(--accent)',
    cursor: 'pointer'
  },
  '.cm-md-rule': {
    display: 'inline-block',
    width: '100%',
    verticalAlign: 'middle',
    borderTop: '2px solid var(--border-strong)'
  },
  '.cm-md-image': {
    maxWidth: '100%',
    maxHeight: '60vh',
    verticalAlign: 'middle',
    borderRadius: '6px'
  },
  '.cm-md-image-frame': {
    position: 'relative',
    display: 'inline-block',
    maxWidth: '100%',
    verticalAlign: 'middle'
  },
  '.cm-md-image-edit': {
    position: 'absolute',
    top: '0.4rem',
    insetInlineEnd: '0.4rem',
    padding: '0.15em 0.6em',
    border: '1px solid var(--border-strong)',
    borderRadius: '6px',
    background: 'var(--surface)',
    color: 'var(--text)',
    font: 'inherit',
    fontSize: '0.8rem',
    lineHeight: '1.4',
    cursor: 'pointer',
    opacity: '0'
  },
  '.cm-md-image-frame:hover .cm-md-image-edit, .cm-md-image-edit:focus-visible': { opacity: '1' },
  '.cm-md-math-source, .cm-md-table-source': {
    fontFamily: 'var(--font-mono)',
    fontSize: '0.92em',
    color: 'var(--code)'
  },
  '.cm-md-table-source': { color: 'inherit' },
  '.cm-md-math-display': {
    display: 'block',
    textAlign: 'center',
    padding: '0.4em 0',
    overflowX: 'auto'
  },
  '.cm-md-mermaid': {
    display: 'flex',
    justifyContent: 'center',
    padding: '0.6em 0',
    color: 'var(--text-muted)',
    overflowX: 'auto'
  },
  '.cm-md-mermaid svg': { maxWidth: '100%', height: 'auto' },
  '.cm-md-mermaid-error': {
    justifyContent: 'flex-start',
    fontFamily: 'var(--font-mono)',
    fontSize: '0.85em',
    color: 'var(--danger)',
    whiteSpace: 'pre-wrap'
  },
  // Block widgets sit outside a line, so they repeat the line's side padding.
  '.cm-md-table-wrap': { padding: '0.4em 6px', overflowX: 'auto' },
  '.cm-md-table': { borderCollapse: 'collapse', fontSize: '0.95em' },
  '.cm-md-table th, .cm-md-table td': {
    border: '1px solid var(--border-strong)',
    padding: '0.3em 0.75em',
    textAlign: 'left'
  },
  '.cm-md-table th': { backgroundColor: 'var(--code-bg)', fontWeight: '600' },
  '.cm-md-image-remote': {
    padding: '0.1em 0.6em',
    border: '1px dashed var(--border-strong)',
    borderRadius: '6px',
    background: 'none',
    color: 'var(--text-muted)',
    font: 'inherit',
    fontSize: '0.9em',
    cursor: 'pointer'
  },
  '.cm-md-image-remote:hover': { color: 'var(--text)', borderColor: 'var(--accent)' },
  '.cm-md-image-missing': {
    padding: '0.1em 0.5em',
    border: '1px dashed var(--border-strong)',
    borderRadius: '6px',
    color: 'var(--text-muted)',
    fontSize: '0.9em'
  }
});

const heading = (tag: Tag, fontSize: string) => ({
  tag,
  fontSize,
  fontWeight: '700',
  color: 'var(--text-strong)',
  letterSpacing: '-0.01em'
});

const style = HighlightStyle.define([
  // A level-specific rule replaces the general heading rule instead of adding
  // to it, so every level states its weight and colour itself.
  heading(tags.heading1, '1.9em'),
  heading(tags.heading2, '1.5em'),
  heading(tags.heading3, '1.25em'),
  heading(tags.heading4, '1.1em'),
  heading(tags.heading5, '1em'),
  heading(tags.heading6, '1em'),
  { tag: tags.heading, fontWeight: '700', color: 'var(--text-strong)' },
  { tag: tags.strong, fontWeight: '700' },
  { tag: tags.emphasis, fontStyle: 'italic' },
  { tag: tags.strikethrough, textDecoration: 'line-through' },
  { tag: [tags.link, tags.url], color: 'var(--accent)' },
  { tag: tags.monospace, color: 'var(--code)', fontFamily: 'var(--font-mono)' },
  { tag: tags.quote, color: 'var(--text-muted)' },
  {
    tag: [tags.processingInstruction, tags.meta, tags.contentSeparator],
    color: 'var(--text-muted)'
  }
]);

export const markdownHighlighting = syntaxHighlighting(style);
