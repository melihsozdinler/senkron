import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

const host = process.env.TAURI_DEV_HOST;

export default defineConfig({
  plugins: [sveltekit()],

  // Tauri expects a fixed port and its own error output.
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: host || '127.0.0.1',
    hmr: host ? { protocol: 'ws', host, port: 1421 } : undefined,
    watch: { ignored: ['**/src-tauri/**'] }
  },

  // Component tests need Svelte's browser build rather than the server one.
  resolve: process.env.VITEST ? { conditions: ['browser'] } : undefined,

  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
    setupFiles: ['src/test-setup.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'lcov'],
      reportsDirectory: 'coverage/web',
      include: ['src/lib/**/*.{ts,svelte}'],
      exclude: [
        'src/lib/**/*.test.ts',
        // These need a real browser layout engine; covered by Playwright.
        'src/lib/editor/Editor.svelte',
        'src/lib/editor/theme.ts',
        'src/lib/editor/preview/widgets.ts',
        'src/lib/ui/image-codec.ts'
      ],
      thresholds: {
        lines: 80,
        functions: 80,
        branches: 80,
        statements: 80,
        'src/lib/core/**': { lines: 90, functions: 90, branches: 90, statements: 90 },
        'src/lib/editor/preview/{compute,inline,table,language}.ts': {
          lines: 90,
          functions: 90,
          branches: 85,
          statements: 90
        }
      }
    }
  }
});
