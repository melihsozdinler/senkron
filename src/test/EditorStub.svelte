<script lang="ts">
  // Stands in for the CodeMirror editor in jsdom component tests.
  interface Props {
    docId: number;
    text: string;
    mode: string;
    cursor?: number;
    focusMode?: boolean;
    typewriter?: boolean;
    spellcheck?: boolean;
    oncursor?: (position: number) => void;
    onimages?: (files: File[]) => Promise<string[]>;
    canEditImage?: (target: string) => boolean;
    onimageedit?: (target: string) => Promise<string | null>;
    oncopycode?: (text: string) => Promise<void>;
    notes?: { id: string; from: number; to: number }[];
    onnotes?: (ranges: { id: string; from: number; to: number }[]) => void;
    onselection?: (from: number, to: number) => void;
    files?: { name: string }[];
    tags?: string[];
    onlink?: (link: { kind: 'wiki' | 'link' | 'tag'; target: string }) => void;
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
    spellcheck = false,
    resolveImage,
    onchange,
    oncursor,
    onimages,
    canEditImage,
    onimageedit,
    oncopycode,
    notes = [],
    onnotes,
    onselection,
    files = [],
    tags = [],
    onlink
  }: Props = $props();

  /** What the link that gets followed says. */
  let linkTarget = $state('');

  /** Stands in for pressing "Edit image" on the image with this target. */
  let editTarget = $state('pic.png');
  let edited = $state('');
  /** How pressing "Copy" on a code block ended. */
  let copied = $state('');

  let went = $state(-1);
  let inserted = $state('');

  /** Stands in for the real editor's goTo; tests read it from the element. */
  export function goTo(position: number): void {
    went = position;
    oncursor?.(position);
  }

  let selected = $state('');

  /** Stands in for the real editor's select. */
  export function select(from: number, to: number): void {
    selected = `${from}-${to}`;
    onselection?.(from, to);
  }
</script>

<textarea
  aria-label="Markdown editor"
  data-doc-id={docId}
  data-mode={mode}
  data-cursor={cursor}
  data-focus={focusMode}
  data-typewriter={typewriter}
  data-spellcheck={spellcheck}
  data-went={went}
  data-inserted={inserted}
  data-image={resolveImage('pic.png') ?? ''}
  value={text}
  oninput={(event) => onchange(event.currentTarget.value)}
  data-selected={selected}
  data-notes={notes.map((note) => `${note.from}-${note.to}`).join(',')}
  onselect={(event) => {
    oncursor?.(event.currentTarget.selectionStart);
    onselection?.(event.currentTarget.selectionStart, event.currentTarget.selectionEnd);
  }}
  ondrop={async (event) => {
    event.preventDefault();
    const files = [...(event.dataTransfer?.files ?? [])];
    inserted = (await onimages?.(files))?.join('|') ?? '';
  }}
></textarea>
<input aria-label="Image target" bind:value={editTarget} />
<input
  aria-label="Link target"
  data-files={files.map((file) => file.name).join(',')}
  data-tags={tags.join(',')}
  bind:value={linkTarget}
/>
{#each ['wiki', 'link', 'tag'] as const as kind (kind)}
  <button type="button" onclick={() => onlink?.({ kind, target: linkTarget })}>
    Follow {kind} in editor
  </button>
{/each}
<!-- Stands in for an edit that moved every comment two characters on, or deleted their text. -->
<button
  type="button"
  onclick={() => onnotes?.(notes.map((note) => ({ ...note, from: note.from + 2, to: note.to + 2 })))}
>
  Shift comments in editor
</button>
<button type="button" onclick={() => onnotes?.([])}>Delete commented text in editor</button>
<button
  type="button"
  data-editable={canEditImage?.(editTarget) ?? false}
  data-edited={edited}
  onclick={async () => (edited = String(await onimageedit?.(editTarget)))}
>
  Edit image in editor
</button>
<button
  type="button"
  data-copied={copied}
  onclick={() =>
    oncopycode?.('let a = 1;').then(
      () => (copied = 'yes'),
      () => (copied = 'failed')
    )}
>
  Copy code in editor
</button>
