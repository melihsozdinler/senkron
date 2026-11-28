<script lang="ts">
  // Stands in for the CodeMirror editor in jsdom component tests.
  interface Props {
    docId: number;
    text: string;
    onchange: (text: string) => void;
  }

  let { docId, text, onchange }: Props = $props();
</script>

<textarea
  aria-label="Markdown editor"
  data-doc-id={docId}
  value={text}
  oninput={(event) => onchange(event.currentTarget.value)}
></textarea>
