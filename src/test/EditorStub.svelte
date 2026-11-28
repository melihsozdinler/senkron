<script lang="ts">
  // Stands in for the CodeMirror editor in jsdom component tests.
  interface Props {
    docId: number;
    text: string;
    mode: string;
    cursor?: number;
    focusMode?: boolean;
    typewriter?: boolean;
    oncursor?: (position: number) => void;
    onimages?: (files: File[]) => Promise<string[]>;
    resolveImage: (target: string) => string | null;
    onchange: (text: string) => void;
  }

  let {
    docId,
    text,
    mode,
    cursor = 0,
    focusMode = false,
    typewriter = false,
    resolveImage,
    onchange,
    oncursor,
    onimages
  }: Props = $props();

  let went = $state(-1);
  let inserted = $state('');

  /** Stands in for the real editor's goTo; tests read it from the element. */
  export function goTo(position: number): void {
    went = position;
    oncursor?.(position);
  }
</script>

<textarea
  aria-label="Markdown editor"
  data-doc-id={docId}
  data-mode={mode}
  data-cursor={cursor}
  data-focus={focusMode}
  data-typewriter={typewriter}
  data-went={went}
  data-inserted={inserted}
  data-image={resolveImage('pic.png') ?? ''}
  value={text}
  oninput={(event) => onchange(event.currentTarget.value)}
  onselect={(event) => oncursor?.(event.currentTarget.selectionStart)}
  ondrop={async (event) => {
    event.preventDefault();
    const files = [...(event.dataTransfer?.files ?? [])];
    inserted = (await onimages?.(files))?.join('|') ?? '';
  }}
></textarea>
