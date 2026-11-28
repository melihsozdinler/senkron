<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import { markdown } from '@codemirror/lang-markdown';
  import { EditorState } from '@codemirror/state';
  import { EditorView } from '@codemirror/view';
  import { minimalSetup } from 'codemirror';
  import { markdownHighlighting, editorTheme } from './theme';

  interface Props {
    /** A new id loads `text` into the editor and resets undo history. */
    docId: number;
    text: string;
    onchange: (text: string) => void;
  }

  let { docId, text, onchange }: Props = $props();

  let host: HTMLDivElement;
  let view: EditorView | undefined;

  function createState(doc: string): EditorState {
    return EditorState.create({
      doc,
      extensions: [
        minimalSetup,
        EditorView.lineWrapping,
        markdown(),
        markdownHighlighting,
        editorTheme,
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

  onDestroy(() => view?.destroy());
</script>

<div class="editor" bind:this={host}></div>

<style>
  .editor {
    height: 100%;
    overflow: hidden;
  }
  .editor :global(.cm-editor) {
    height: 100%;
  }
</style>
