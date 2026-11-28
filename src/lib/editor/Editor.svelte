<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import { Compartment, EditorState } from '@codemirror/state';
  import { EditorView, keymap } from '@codemirror/view';
  import { minimalSetup } from 'codemirror';
  import type { EditorMode } from '$lib/core/settings';
  import { formatKeymap } from './commands';
  import { livePreview } from './preview/extension';
  import { markdownSupport } from './preview/language';
  import { editorTheme, markdownHighlighting } from './theme';

  interface Props {
    /** A new id loads `text` into the editor and resets undo history. */
    docId: number;
    text: string;
    mode: EditorMode;
    /** Turns the target of a Markdown image into a loadable URL, or null. */
    resolveImage: (target: string) => string | null;
    onchange: (text: string) => void;
  }

  let { docId, text, mode, resolveImage, onchange }: Props = $props();

  let host: HTMLDivElement;
  let view: EditorView | undefined;
  const preview = new Compartment();

  const previewFor = (current: EditorMode) =>
    current === 'live' ? livePreview({ resolveImage: (target) => resolveImage(target) }) : [];

  function createState(doc: string): EditorState {
    return EditorState.create({
      doc,
      extensions: [
        keymap.of(formatKeymap),
        minimalSetup,
        EditorView.lineWrapping,
        markdownSupport(),
        markdownHighlighting,
        editorTheme,
        preview.of(previewFor(untrack(() => mode))),
        EditorView.contentAttributes.of({ 'aria-label': 'Markdown editor' }),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) onchange(update.state.doc.toString());
        })
      ]
    });
  }

  $effect(() => {
    void docId;
    const initial = untrack(() => text);
    if (view) view.setState(createState(initial));
    else view = new EditorView({ state: createState(initial), parent: host });
    view.focus();
  });

  $effect(() => {
    const extension = previewFor(mode);
    untrack(() => {
      view?.dispatch({ effects: preview.reconfigure(extension) });
      // Switching mode with the toolbar should not take the cursor away.
      view?.focus();
    });
  });

  onDestroy(() => view?.destroy());
</script>

<div class="editor" class:live={mode === 'live'} data-mode={mode} bind:this={host}></div>

<style>
  .editor {
    height: 100%;
    overflow: hidden;
    --editor-font: var(--font-mono);
  }
  .editor.live {
    --editor-font: var(--font-ui);
  }
  .editor :global(.cm-editor) {
    height: 100%;
  }
</style>
