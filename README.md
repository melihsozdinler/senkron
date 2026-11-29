# Senkron

A free, open-source, local-first Markdown editor for the desktop. No accounts, no telemetry, no paid tier.

**Status:** early, but usable for writing. Image editing tools and import are planned (see the roadmap).

## Features

- **Live preview** of headings, emphasis, links, images, lists, task checkboxes, quotes, tables, KaTeX math and Mermaid diagrams, with a source mode one shortcut away.
- **Files are never rewritten.** Only what you edit changes; line endings and byte-order mark are kept.
- **Find and replace**, with matches inside hidden markup revealed.
- **Quick open** (`Cmd/Ctrl+P`): jump to any file in the folder by typing a few letters.
- **Outline** of the document's headings that follows the cursor.
- **Search across the folder** (`Cmd/Ctrl+Shift+F`), case-insensitive, including Turkish letters.
- **Editing helpers:** paste an address over selected text to make a link, `Tab` to nest list items, automatic closing brackets, formatting shortcuts.
- **Images:** paste or drop an image and it is stored in an `assets` folder next to the document.
- **Focus mode and typewriter mode.**
- **Auto-save** (off by default) and **session restore**: the last folder, file and cursor position come back on launch.
- **Export** to a single self-contained HTML file, PDF through the print dialog, plain text, or the clipboard as rich text.
- **40 interface languages**, including right-to-left ones (Arabic, Hebrew, Persian, Urdu). The translations were machine-written and have not been reviewed by native speakers; corrections are welcome.
- **iCloud Drive, Google Drive, Dropbox and OneDrive folders** are found on the computer and offered on the start screen. Senkron opens the folder the storage app keeps in sync; it never signs in to an account or talks to a cloud service.
- **Start page** with suggested and recent documents. Suggestions are ranked on this computer from your own history: how often and how lately a document was opened, what you usually open after the current one, and whether it is in the open workspace. Nothing is sent anywhere.
- **Workspaces**: every folder you open is remembered with the document it was last showing; switch between them from the sidebar, or create a new workspace folder and start writing in it.
- **Menu** with every command in one place: new document, open, new workspace, recent documents, save, copy the Markdown source or the formatted text, zoom, compare.
- **Zoom** the document from 50% to 300% (`Cmd/Ctrl +`, `-`, `0`, or pick a scale in the status bar). Each document remembers its own scale. The toolbar, sidebar and menus have a separate **interface size** in the view menu.
- **Web images load only when you ask**: a button stands in for an image on another server until you press it, so opening a document tells nobody that you are reading it.
- **Access only to what you open**: the app reads and writes inside folders you picked in a system dialog (or the folder of a file you picked) and your detected cloud folders, and nowhere else. The list is kept outside the window, so nothing running inside it can widen it.
- **Compare** (`Cmd/Ctrl+D`): what you typed since the last save, or the document against any other file. Side by side or in one column, as Markdown source with the changed words marked or as the rendered documents block by block.
- **Changes from other devices**: when a sync replaces the open file, it is reloaded as the window comes back. With unsaved text here nothing is replaced, and saving asks first.

## Develop

Requires Node 24+ and Rust (install with [rustup](https://rustup.rs)).

```sh
npm install
npm run tauri dev     # desktop app
npm run dev           # browser preview with in-memory demo files
```

## Test

| Command | What it runs |
|---|---|
| `npm test` | Unit and component tests (Vitest) |
| `npm run test:coverage` | The same, with coverage; fails below the thresholds in `vite.config.ts` |
| `npm run test:rust` | Rust tests |
| `npm run coverage:rust` | Rust coverage for the core crate (needs `cargo-llvm-cov`); fails below 90% lines |
| `npm run test:e2e` | UI tests in WebKit and Chromium (Playwright; run `npx playwright install webkit chromium` once) |
| `npm run test:all` | Type check plus everything above |

## Architecture

The rule that keeps the app testable: **logic never imports the shell.**

```
src/lib/core/        Pure TypeScript. No DOM, no Tauri. Unit tested, 90% coverage gate.
src/lib/platform/    port.ts is the one interface the UI uses to reach the host.
                     tauri.ts implements it for the desktop app;
                     memory.ts implements it in memory for tests and the browser preview.
src/lib/state/       Reactive app state. Takes a Platform, so tests pass the in-memory one.
src/lib/editor/      CodeMirror 6 wrapper. Needs a real browser, so Playwright covers it.
src/lib/editor/preview/   Live preview. compute.ts decides what to hide, style or replace
                     as plain data (unit tested); widgets.ts draws it (Playwright).
src/lib/ui/          Svelte components. Tested in jsdom with the editor stubbed.
e2e/                 Playwright tests against the built frontend on the in-memory platform.
src-tauri/crates/senkron-core/   Rust logic with no Tauri dependency. `cargo test`.
src-tauri/src/                   Tauri commands: thin wrappers around the core crate.
```

Adding a feature means: put the logic in `core` (TypeScript) or `senkron-core` (Rust) with tests, add what the UI needs to `Platform`, implement it in both adapters, then cover the flow in `e2e/`.

### Files stay untouched

Senkron never rewrites your Markdown. The editor works on the text as written; on save, the original line endings (LF or CRLF) and byte-order mark are restored, and the file is replaced atomically. A property test in `src/lib/core/text-format.test.ts` checks the round trip.

### Live preview

Markdown renders in place while the cursor is elsewhere and shows its source when the cursor reaches it. Rendering only decorates the text; it never edits it. Known limits: display math (`$$...$$`) cannot contain blank lines, and tables or diagrams nested in a quote or list stay as source.

### Export

`src/lib/core/export/render.ts` turns Markdown into an HTML fragment with unified (remark + rehype). The result needs no scripts: code is highlighted at export time, math becomes MathML, mermaid diagrams become inline SVG and local images are embedded as data URIs. The same fragment feeds the HTML file, the print/PDF view and the rich-text clipboard. Raw HTML inside the Markdown is dropped, and images on the web stay as links.

### Languages

Interface text lives in `src/lib/core/locales/`, one file per language. English (`en.ts`) is the reference; a test checks that every other file has the same keys and placeholders. To add a language, copy a file, translate it and list it in `locales/index.ts`. Languages with more than two plural forms add keys such as `stats.words.few`. The app follows the system language until one is picked in the status bar.

## Roadmap

1. Scaffold, open/save, folder sidebar, test architecture — **done**
2. Live preview: headings, emphasis, links, images, code, lists and task lists, quotes, tables, KaTeX math, Mermaid diagrams — **done**
3. Export: single-file HTML, PDF through the print dialog, plain text, copy as rich text — **done**; DOCX and a Typst PDF engine still to come
4. Image tools: paste and drag-drop, resize, crop, convert, compress
5. AI enhance through any local HTTP endpoint (request templates, presets, ComfyUI adapter)
6. Import: HTML and paste, DOCX, CSV/XLSX, URL, basic PDF
7. Optional pandoc formats, slides, local-model text tools, signed releases

## License

[MIT](LICENSE)
