<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete';
  import { highlightSelectionMatches, search, searchKeymap } from '@codemirror/search';
  import { Compartment, EditorState, Prec } from '@codemirror/state';
  import { EditorView, highlightActiveLine, keymap } from '@codemirror/view';
  import { minimalSetup } from 'codemirror';
  import { editorPhrases } from '$lib/core/i18n';
  import type { EditorMode } from '$lib/core/settings';
  import { i18n, t } from '$lib/state/i18n.svelte';
  import { formatKeymap } from './commands';
  import { indentListItem, outdentListItem } from './lists';
  import type { FileItem } from '$lib/core/fuzzy';
  import { linkAt, linkCompletion, type FollowedLink } from './links';
  import { noteMarks, noteRanges, sameRanges, setNotes, type NoteRange } from './notes';
  import { linkPaste } from './paste';
  import { insertTable, nextCell, nextRow, previousCell, tableTools } from './tables';
  import { livePreview } from './preview/extension';
  import { markdownSupport } from './preview/language';
  import { editorTheme, markdownHighlighting } from './theme';

  interface Props {
    /** A new id loads `text` into the editor and resets undo history. */
    docId: number;
    text: string;
    mode: EditorMode;
    /** Where to put the cursor when the document is loaded. */
    cursor?: number;
    /** Dims everything except the paragraph being written. */
    focusMode?: boolean;
    /** Keeps the line being written in the middle of the window. */
    typewriter?: boolean;
    /** Lets the system mark words it does not know, in the languages it is set up for. */
    spellcheck?: boolean;
    /** Turns the target of a Markdown image into a loadable URL, or null. */
    resolveImage: (target: string) => string | null;
    onchange: (text: string) => void;
    oncursor?: (position: number) => void;
    /** Stores pasted or dropped images and returns the Markdown to insert for them. */
    onimages?: (files: File[]) => Promise<string[]>;
    /** Whether the image tools can work on the image at a Markdown target. */
    canEditImage?: (target: string) => boolean;
    /** Opens the image tools; resolves to the new target, or null when nothing changed. */
    onimageedit?: (target: string) => Promise<string | null>;
    /** Puts the code of a code block on the clipboard. */
    oncopycode?: (text: string) => Promise<void>;
    /** The text that carries a comment; it is marked. */
    notes?: NoteRange[];
    /** Called with where the comments are after an edit moved or removed one. */
    onnotes?: (ranges: NoteRange[]) => void;
    /** Called with the selected text's place whenever it changes. */
    onselection?: (from: number, to: number) => void;
    /** The documents offered after `[[`. */
    files?: FileItem[];
    /** The tags offered after `#`. */
    tags?: string[];
    /** Called when a link or tag is followed with Cmd/Ctrl and a click. */
    onlink?: (link: FollowedLink) => void;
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

  let host: HTMLDivElement;
  let view: EditorView | undefined;
  const preview = new Compartment();
  const phrases = new Compartment();
  const writing = new Compartment();
  const spelling = new Compartment();
  /** Set while Shift is held for a paste, which asks for the text as it is. */
  let plainPaste = false;

  const previewFor = (current: EditorMode) =>
    current === 'live'
      ? livePreview({
          resolveImage: (target) => resolveImage(target),
          canEditImage: (target) => canEditImage?.(target) ?? false,
          editImage: async (target) => (await onimageedit?.(target)) ?? null,
          copyText: async (text) => oncopycode?.(text)
        })
      : [];
  // Correcting and capitalising on its own would rewrite Markdown markup.
  const spellingFor = (on: boolean) =>
    EditorView.contentAttributes.of({
      spellcheck: on ? 'true' : 'false',
      autocorrect: 'off',
      autocapitalize: 'off'
    });
  const phrasesFor = () => EditorState.phrases.of(editorPhrases(i18n.language));
  const writingFor = (focus: boolean, centre: boolean) => [
    focus ? highlightActiveLine() : [],
    centre
      ? EditorState.transactionExtender.of((transaction) =>
          transaction.selection || transaction.docChanged
            ? {
                effects: EditorView.scrollIntoView(transaction.newSelection.main.head, {
                  y: 'center'
                })
              }
            : null
        )
      : []
  ];

  const imagesIn = (data: DataTransfer | null) =>
    [...(data?.files ?? [])].filter((file) => file.type.startsWith('image/'));

  function insertImages(target: EditorView, files: File[], position?: number) {
    if (!onimages) return;
    const startDoc = target.state.doc;
    const startId = docId;
    void onimages(files).then((snippets) => {
      // Storing can take a while; the images belong to the document they were given to.
      if (snippets.length === 0 || docId !== startId) return;
      // A drop position is only good while the text is as it was; after an
      // edit the image goes where the cursor is now.
      const dropped = position !== undefined && target.state.doc === startDoc;
      const { from, to } = dropped
        ? { from: position, to: position }
        : target.state.selection.main;
      const insert = snippets.join('\n');
      target.dispatch({
        changes: { from, to, insert },
        selection: { anchor: from + insert.length },
        scrollIntoView: true,
        userEvent: 'input.paste'
      });
      target.focus();
    });
  }

  const inputHandlers = EditorView.domEventHandlers({
    keydown(event) {
      plainPaste = event.shiftKey;
    },
    mousedown(event, target) {
      if (!onlink || event.button !== 0 || !(event.metaKey || event.ctrlKey)) return false;
      const pos = target.posAtCoords({ x: event.clientX, y: event.clientY });
      const link = pos === null ? null : linkAt(target.state, pos);
      if (link === null) return false;
      event.preventDefault();
      onlink(link);
      return true;
    },
    paste(event, target) {
      const images = imagesIn(event.clipboardData);
      if (images.length > 0 && onimages) {
        event.preventDefault();
        insertImages(target, images);
        return true;
      }
      const pasted = event.clipboardData?.getData('text/plain') ?? '';
      const spec = plainPaste ? null : linkPaste(target.state, pasted);
      if (spec === null) return false;
      event.preventDefault();
      target.dispatch(spec);
      return true;
    },
    drop(event, target) {
      const images = imagesIn(event.dataTransfer);
      if (images.length === 0 || !onimages) return false;
      event.preventDefault();
      const position = target.posAtCoords({ x: event.clientX, y: event.clientY }) ?? undefined;
      insertImages(target, images, position);
      return true;
    }
  });

  function createState(doc: string, position: number): EditorState {
    return EditorState.create({
      doc,
      selection: { anchor: Math.min(Math.max(position, 0), doc.length) },
      extensions: [
        keymap.of(formatKeymap),
        // Above the Markdown keymap, so Tab nests list items instead of leaving the editor.
        Prec.high(
          keymap.of([
            // In a table, Tab and Enter move between its cells.
            { key: 'Tab', run: nextCell },
            { key: 'Shift-Tab', run: previousCell },
            { key: 'Enter', run: nextRow },
            { key: 'Mod-Alt-t', run: insertTable },
            { key: 'Tab', run: indentListItem },
            { key: 'Shift-Tab', run: outdentListItem }
          ])
        ),
        keymap.of([...closeBracketsKeymap, ...searchKeymap]),
        minimalSetup,
        EditorView.lineWrapping,
        // Each line runs in the direction of its own text, whatever the interface language.
        EditorView.perLineTextDirection.of(true),
        closeBrackets(),
        search({ top: true }),
        highlightSelectionMatches(),
        markdownSupport(),
        markdownHighlighting,
        noteMarks(),
        tableTools((action) => t(`table.${action}`)),
        linkCompletion(
          () => files,
          () => tags
        ),
        editorTheme,
        inputHandlers,
        phrases.of(untrack(phrasesFor)),
        spelling.of(untrack(() => spellingFor(spellcheck))),
        writing.of(untrack(() => writingFor(focusMode, typewriter))),
        preview.of(previewFor(untrack(() => mode))),
        EditorView.contentAttributes.of({ 'aria-label': 'Markdown editor' }),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) onchange(update.state.doc.toString());
          if (update.selectionSet || update.docChanged) {
            const { head, from, to } = update.state.selection.main;
            oncursor?.(head);
            onselection?.(from, to);
          }
          if (update.docChanged) {
            const before = noteRanges(update.startState);
            const after = noteRanges(update.state);
            if (!sameRanges(before, after)) onnotes?.(after);
          }
        })
      ]
    });
  }

  /** Moves the cursor to `position` and brings it into view. */
  export function goTo(position: number): void {
    if (!view) return;
    const anchor = Math.min(Math.max(position, 0), view.state.doc.length);
    view.dispatch({
      selection: { anchor },
      effects: EditorView.scrollIntoView(anchor, { y: 'start', yMargin: 24 })
    });
    view.focus();
  }

  $effect(() => {
    void docId;
    const state = untrack(() => createState(text, cursor));
    if (view) view.setState(state);
    else view = new EditorView({ state, parent: host });
    const head = state.selection.main.head;
    if (head > 0) view.dispatch({ effects: EditorView.scrollIntoView(head, { y: 'center' }) });
    view.focus();
  });

  /** Selects a stretch of text and brings it into view. */
  export function select(from: number, to: number): void {
    if (!view) return;
    const length = view.state.doc.length;
    const anchor = Math.min(Math.max(from, 0), length);
    const head = Math.min(Math.max(to, anchor), length);
    view.dispatch({
      selection: { anchor, head },
      effects: EditorView.scrollIntoView(anchor, { y: 'center' })
    });
    view.focus();
  }

  // After the effect that loads a document, so the marks land in its text.
  $effect(() => {
    void docId;
    const wanted = notes;
    untrack(() => {
      if (view && !sameRanges(noteRanges(view.state), wanted)) {
        view.dispatch({ effects: setNotes.of(wanted) });
      }
    });
  });

  $effect(() => {
    const extension = previewFor(mode);
    untrack(() => {
      view?.dispatch({ effects: preview.reconfigure(extension) });
      // Switching mode with the toolbar should not take the cursor away.
      view?.focus();
    });
  });

  $effect(() => {
    const extension = phrasesFor();
    untrack(() => view?.dispatch({ effects: phrases.reconfigure(extension) }));
  });

  $effect(() => {
    const extension = writingFor(focusMode, typewriter);
    untrack(() => view?.dispatch({ effects: writing.reconfigure(extension) }));
  });

  $effect(() => {
    const extension = spellingFor(spellcheck);
    untrack(() => view?.dispatch({ effects: spelling.reconfigure(extension) }));
  });

  onDestroy(() => view?.destroy());
</script>

<div
  class="editor"
  class:live={mode === 'live'}
  class:focus={focusMode}
  class:typewriter
  data-mode={mode}
  bind:this={host}
></div>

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
  .editor :global(.cm-line) {
    unicode-bidi: plaintext;
  }
  /* Focus mode: everything but the line being written fades back. */
  .editor.focus :global(.cm-line) {
    opacity: 0.35;
    transition: opacity 120ms;
  }
  .editor.focus :global(.cm-line.cm-activeLine) {
    opacity: 1;
    background: none;
  }
  /* Typewriter mode: room to keep the first and last lines centred. */
  .editor.typewriter :global(.cm-content) {
    padding-top: 45vh;
    padding-bottom: 45vh;
  }
</style>
