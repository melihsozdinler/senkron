import { MemoryPlatform } from './memory';
import type { Platform } from './port';
import { TauriPlatform } from './tauri';

export type { Platform } from './port';

export const DEMO_FOLDER = '/demo';

export const DEMO_FILES: Record<string, string> = {
  '/demo/Welcome.md':
    '# Welcome to Senkron\n\nThis is the browser preview. Files live in memory and are lost on reload.\n\n- Open a file from the sidebar\n- Edit it and press Cmd/Ctrl+S\n',
  '/demo/Preview.md':
    '# Live preview\n\nSome *italic*, **bold** and `code` with a [link](https://example.com).\n\n- [ ] First task\n- [x] Finished task\n- A plain bullet\n\n> A quote\n\n---\n\n![Blue box](data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxMjAiIGhlaWdodD0iNDAiPjxyZWN0IHdpZHRoPSIxMjAiIGhlaWdodD0iNDAiIHJ4PSI4IiBmaWxsPSIjMmY1ZmQwIi8+PC9zdmc+)\n',
  '/demo/Rich.md':
    '# Math, tables and diagrams\n\nEuler wrote $e^{i\\pi} + 1 = 0$ long ago.\n\n$$\n\\int_0^1 x^2 \\, dx = \\frac{1}{3}\n$$\n\n| Name | Qty |\n|:-----|----:|\n| **Pen** | 2 |\n| Ink | 10 |\n\n```mermaid\ngraph TD\n  Draft --> Review\n  Review --> Publish\n```\n\nThe end.\n',
  '/demo/notes/Ideas.md': '# Ideas\n\n1. Export to PDF\n2. Image tools\n',
  '/demo/notes/Windows.md': '# CRLF file\r\n\r\nThis file uses Windows line endings.\r\n'
};

declare global {
  interface Window {
    /** Present only in the browser preview; UI tests read it to assert on saves. */
    __senkronFake?: MemoryPlatform;
  }
}

export function isTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

/** Picks the desktop adapter inside Tauri and the in-memory one elsewhere. */
export function createPlatform(): Platform {
  if (isTauri()) return new TauriPlatform();
  const fake = new MemoryPlatform(DEMO_FILES, {
    folder: DEMO_FOLDER,
    file: `${DEMO_FOLDER}/Welcome.md`,
    confirm: (message) => window.confirm(message),
    storage: window.localStorage,
    print: () => window.print(),
    copy: async (html, text) => {
      if (html === null) return navigator.clipboard.writeText(text);
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/html': new Blob([html], { type: 'text/html' }),
          'text/plain': new Blob([text], { type: 'text/plain' })
        })
      ]);
    }
  });
  window.__senkronFake = fake;
  return fake;
}
