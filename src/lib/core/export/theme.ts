/**
 * Styles for exported and printed documents. Everything is scoped to
 * `.senkron-doc` so the same rules work inside the app when printing.
 */
export const DOCUMENT_CSS = `
.senkron-doc {
  --doc-text: #24292f;
  --doc-muted: #656d76;
  --doc-border: #d0d7de;
  --doc-soft: #f6f8fa;
  --doc-link: #0969da;
  color: var(--doc-text);
  font: 16px/1.65 -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
  overflow-wrap: break-word;
}
.senkron-doc > :first-child { margin-top: 0; }
.senkron-doc h1, .senkron-doc h2, .senkron-doc h3,
.senkron-doc h4, .senkron-doc h5, .senkron-doc h6 {
  margin: 1.6em 0 0.6em; line-height: 1.25; font-weight: 700; break-after: avoid;
}
.senkron-doc h1 { font-size: 2em; }
.senkron-doc h2 { font-size: 1.5em; padding-bottom: 0.25em; border-bottom: 1px solid var(--doc-border); }
.senkron-doc h3 { font-size: 1.25em; }
.senkron-doc h4 { font-size: 1.1em; }
.senkron-doc h5, .senkron-doc h6 { font-size: 1em; }
.senkron-doc h6 { color: var(--doc-muted); }
.senkron-doc p, .senkron-doc ul, .senkron-doc ol, .senkron-doc blockquote,
.senkron-doc pre, .senkron-doc table, .senkron-doc figure { margin: 0 0 1em; }
.senkron-doc a { color: var(--doc-link); }
.senkron-doc img, .senkron-doc svg { max-width: 100%; height: auto; }
.senkron-doc ul, .senkron-doc ol { padding-left: 1.6em; }
.senkron-doc li + li { margin-top: 0.2em; }
.senkron-doc .contains-task-list { list-style: none; padding-left: 0.2em; }
.senkron-doc .task-list-item input { margin: 0 0.5em 0 0; }
.senkron-doc blockquote {
  padding: 0 1em; color: var(--doc-muted); border-left: 4px solid var(--doc-border);
}
.senkron-doc hr { height: 2px; margin: 1.8em 0; border: 0; background: var(--doc-border); }
.senkron-doc code, .senkron-doc pre {
  font: 0.88em/1.5 ui-monospace, "SF Mono", Menlo, Consolas, monospace;
}
.senkron-doc :not(pre) > code { padding: 0.15em 0.35em; border-radius: 5px; background: var(--doc-soft); }
.senkron-doc pre {
  padding: 0.9em 1em; overflow-x: auto; border-radius: 8px; background: var(--doc-soft);
  break-inside: avoid;
}
.senkron-doc pre code { font-size: 1em; }
.senkron-doc table { border-collapse: collapse; display: block; overflow-x: auto; break-inside: avoid; }
.senkron-doc th, .senkron-doc td { padding: 0.4em 0.8em; border: 1px solid var(--doc-border); }
.senkron-doc th { background: var(--doc-soft); font-weight: 600; }
.senkron-doc figure.diagram { text-align: center; break-inside: avoid; }
.senkron-doc math[display="block"] { margin: 1em 0; overflow-x: auto; }
.senkron-doc mark.note { background: #fff1b8; color: inherit; border-bottom: 2px solid #e8b100; }
.senkron-doc .note-ref { font-size: 0.75em; margin-inline-start: 0.15em; }
.senkron-doc .note-ref a { text-decoration: none; }
.senkron-doc .notes { margin-top: 2.5em; padding-top: 0.5em; border-top: 1px solid var(--doc-border, #d9d9d9); font-size: 0.92em; }
.senkron-doc .notes q { font-style: italic; color: var(--doc-muted); }
.senkron-doc .footnotes { margin-top: 2.5em; font-size: 0.9em; color: var(--doc-muted); }
.senkron-doc .sr-only {
  position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0);
}
.senkron-doc .hljs-comment, .senkron-doc .hljs-quote { color: #6e7781; font-style: italic; }
.senkron-doc .hljs-keyword, .senkron-doc .hljs-selector-tag, .senkron-doc .hljs-literal,
.senkron-doc .hljs-type, .senkron-doc .hljs-built_in { color: #cf222e; }
.senkron-doc .hljs-string, .senkron-doc .hljs-regexp, .senkron-doc .hljs-addition { color: #0a3069; }
.senkron-doc .hljs-number, .senkron-doc .hljs-attr, .senkron-doc .hljs-attribute,
.senkron-doc .hljs-variable, .senkron-doc .hljs-symbol { color: #0550ae; }
.senkron-doc .hljs-title, .senkron-doc .hljs-section, .senkron-doc .hljs-name { color: #8250df; }
.senkron-doc .hljs-deletion { color: #82071e; }
`;

/** Page-level rules that only make sense in a standalone HTML file. */
export const PAGE_CSS = `
html { color-scheme: light dark; }
body { margin: 0; background: #ffffff; }
.senkron-doc { max-width: 46rem; margin: 0 auto; padding: 3rem 1.5rem 5rem; }
@media (prefers-color-scheme: dark) {
  body { background: #0d1117; }
  .senkron-doc {
    --doc-text: #e6edf3; --doc-muted: #8d96a0; --doc-border: #30363d;
    --doc-soft: #161b22; --doc-link: #4493f8;
  }
  .senkron-doc .hljs-keyword, .senkron-doc .hljs-selector-tag, .senkron-doc .hljs-literal,
  .senkron-doc .hljs-type, .senkron-doc .hljs-built_in { color: #ff7b72; }
  .senkron-doc .hljs-string, .senkron-doc .hljs-regexp, .senkron-doc .hljs-addition { color: #a5d6ff; }
  .senkron-doc .hljs-number, .senkron-doc .hljs-attr, .senkron-doc .hljs-attribute,
  .senkron-doc .hljs-variable, .senkron-doc .hljs-symbol { color: #79c0ff; }
  .senkron-doc .hljs-title, .senkron-doc .hljs-section, .senkron-doc .hljs-name { color: #d2a8ff; }
  .senkron-doc .hljs-comment, .senkron-doc .hljs-quote { color: #8b949e; }
}
@media print {
  body { background: #ffffff; }
  .senkron-doc { max-width: none; padding: 0; }
}
@page { margin: 2cm; }
`;
