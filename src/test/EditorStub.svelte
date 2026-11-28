<script lang="ts">
  // Stands in for the CodeMirror editor in jsdom component tests.
  interface Props {
    docId: number;
    text: string;
    mode: string;
    resolveImage: (target: string) => string | null;
    onchange: (text: string) => void;
  }

  let { docId, text, mode, resolveImage, onchange }: Props = $props();
</script>

<textarea
  aria-label="Markdown editor"
  data-doc-id={docId}
  data-mode={mode}
  data-image={resolveImage('pic.png') ?? ''}
  value={text}
  oninput={(event) => onchange(event.currentTarget.value)}
></textarea>
