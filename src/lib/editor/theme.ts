import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { EditorView } from '@codemirror/view';
import { tags } from '@lezer/highlight';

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
    maxWidth: '46rem',
    margin: '0 auto',
    padding: '2rem 1.5rem 40vh',
    caretColor: 'var(--accent)'
  },
  '.cm-cursor': { borderLeftColor: 'var(--accent)' },
  '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground':
    { backgroundColor: 'var(--selection)' },

  // Live preview
  '.cm-md-h1, .cm-md-h2': { paddingTop: '0.5em', paddingBottom: '0.15em' },
  '.cm-md-code': {
    fontFamily: 'var(--font-mono)',
    fontSize: '0.92em',
    backgroundColor: 'var(--code-bg)',
    borderRadius: '4px',
    padding: '0.1em 0.3em'
  },
  '.cm-md-codeblock': {
    fontFamily: 'var(--font-mono)',
    fontSize: '0.92em',
    backgroundColor: 'var(--code-bg)',
    paddingLeft: '0.9em',
    paddingRight: '0.9em'
  },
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
  '.cm-md-image-missing': {
    padding: '0.1em 0.5em',
    border: '1px dashed var(--border-strong)',
    borderRadius: '6px',
    color: 'var(--text-muted)',
    fontSize: '0.9em'
  }
});

const style = HighlightStyle.define([
  { tag: tags.heading, fontWeight: '700', color: 'var(--text-strong)' },
  { tag: tags.heading1, fontSize: '1.6em' },
  { tag: tags.heading2, fontSize: '1.35em' },
  { tag: tags.heading3, fontSize: '1.15em' },
  { tag: tags.strong, fontWeight: '700' },
  { tag: tags.emphasis, fontStyle: 'italic' },
  { tag: tags.strikethrough, textDecoration: 'line-through' },
  { tag: [tags.link, tags.url], color: 'var(--accent)' },
  { tag: tags.monospace, color: 'var(--code)', fontFamily: 'var(--font-mono)' },
  { tag: tags.quote, color: 'var(--text-muted)' },
  { tag: [tags.processingInstruction, tags.meta, tags.contentSeparator], color: 'var(--text-muted)' }
]);

export const markdownHighlighting = syntaxHighlighting(style);
