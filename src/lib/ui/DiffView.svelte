<script lang="ts" module>
  export type DiffLayout = 'split' | 'inline';
  export type DiffContent = 'source' | 'visual';
</script>

<script lang="ts">
  import {
    diffBlocks,
    diffLines,
    diffStats,
    lineSections,
    pairRows,
    rowSections,
    type DiffLine
  } from '$lib/core/diff';
  import { splitBlocks } from '$lib/core/markdown/blocks';
  import { t } from '$lib/state/i18n.svelte';
  import Icon from './Icon.svelte';

  interface Props {
    /** What the document is compared with, such as a file name. */
    otherName: string;
    /** The other version of the text, and the one in the editor. */
    other: string;
    current: string;
    /** Turns a piece of Markdown into the HTML the document would show. */
    render: (markdown: string) => Promise<string>;
    onpickfile: () => void;
    /** Puts the other version in place of the current text; offered only when given. */
    onrestore?: () => void;
    onclose: () => void;
  }

  let { otherName, other, current, render, onpickfile, onrestore, onclose }: Props = $props();

  let layout = $state<DiffLayout>('split');
  let content = $state<DiffContent>('source');

  /** Lines of the source, or whole blocks (paragraphs, lists, tables…) for the visual view. */
  const lines = $derived(
    content === 'source'
      ? diffLines(other, current)
      : diffBlocks(splitBlocks(other), splitBlocks(current))
  );
  const stats = $derived(diffStats(lines));
  // A rendered block is taller than a line, so it gets less of them around a change.
  const context = $derived(content === 'source' ? 3 : 1);
  const inline = $derived(lineSections(lines, context));
  const split = $derived(rowSections(pairRows(lines), context));
  const identical = $derived(stats.added === 0 && stats.removed === 0);

  /** Rendered blocks by their Markdown source. */
  let rendered = $state<Record<string, string>>({});
  const requested = new Set<string>();

  $effect(() => {
    if (content !== 'visual') return;
    for (const section of inline) {
      if (section.kind === 'gap') continue;
      for (const { text } of section.items) {
        if (requested.has(text)) continue;
        requested.add(text);
        void render(text).then(
          (html) => (rendered[text] = html),
          // A block that cannot be rendered is shown as its source.
          () => undefined
        );
      }
    }
  });

  const SIGNS = { same: '', added: '+', removed: '−' } as const;

  let closeButton: HTMLButtonElement;
  $effect(() => closeButton.focus());

  function onkeydown(event: KeyboardEvent) {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    onclose();
  }
</script>

<svelte:window {onkeydown} />

{#snippet cell(line: DiffLine | null)}
  {#if line === null}{:else if content === 'visual'}
    {#if rendered[line.text] === undefined}
      <pre class="pending">{line.text}</pre>
    {:else}
      <div class="senkron-doc">
        <!-- Rendered by the export pipeline, which drops raw HTML. -->
        <!-- eslint-disable-next-line svelte/no-at-html-tags -->
        {@html rendered[line.text]}
      </div>
    {/if}
  {:else if line.parts}{#each line.parts as part, piece (piece)}{#if part.changed}<mark
          >{part.text}</mark
        >{:else}{part.text}{/if}{/each}{:else}{line.text}{/if}
{/snippet}

<div class="diff" role="dialog" aria-label={t('compare.button')}>
  <header>
    <span class="names">
      <span class="name" data-testid="diff-other">{otherName}</span>
      <span aria-hidden="true">→</span>
      <span class="name">{t('compare.current')}</span>
    </span>
    <span class="stats" data-testid="diff-stats">
      <span class="plus">+{stats.added}</span>
      <span class="minus">−{stats.removed}</span>
    </span>
    <span class="spacer"></span>
    <div class="segmented" role="group">
      <button type="button" aria-pressed={layout === 'split'} onclick={() => (layout = 'split')}>
        {t('compare.split')}
      </button>
      <button type="button" aria-pressed={layout === 'inline'} onclick={() => (layout = 'inline')}>
        {t('compare.inline')}
      </button>
    </div>
    <div class="segmented" role="group">
      <button
        type="button"
        aria-pressed={content === 'source'}
        onclick={() => (content = 'source')}
      >
        {t('mode.source')}
      </button>
      <button
        type="button"
        aria-pressed={content === 'visual'}
        onclick={() => (content = 'visual')}
      >
        {t('mode.preview')}
      </button>
    </div>
    {#if onrestore}
      <button type="button" class="plain" disabled={identical} onclick={onrestore}>
        {t('history.restore')}
      </button>
    {/if}
    <button type="button" class="plain" onclick={onpickfile}>{t('compare.file')}</button>
    <button
      type="button"
      class="icon"
      aria-label={t('compare.close')}
      title={t('compare.close')}
      bind:this={closeButton}
      onclick={onclose}
    >
      <Icon name="close" size={16} />
    </button>
  </header>

  <!-- The texts are the user's, so each line takes the direction of its content. -->
  <div class="body" dir="ltr">
    {#if identical}
      <p class="identical" dir="auto">{t('compare.identical')}</p>
    {:else}
      <table class={[layout, content]} data-layout={layout} data-content={content}>
        <tbody>
          {#if layout === 'inline'}
            {#each inline as section, index (index)}
              {#if section.kind === 'gap'}
                <tr class="gap">
                  <td colspan="4" dir="auto">{t('compare.unchanged', { count: section.count })}</td>
                </tr>
              {:else}
                {#each section.items as line, row (row)}
                  <tr class={line.kind} data-kind={line.kind}>
                    <td class="number">{line.left ?? ''}</td>
                    <td class="number">{line.right ?? ''}</td>
                    <td class="sign">{SIGNS[line.kind]}</td>
                    <td class="text" dir="auto">{@render cell(line)}</td>
                  </tr>
                {/each}
              {/if}
            {/each}
          {:else}
            {#each split as section, index (index)}
              {#if section.kind === 'gap'}
                <tr class="gap">
                  <td colspan="4" dir="auto">{t('compare.unchanged', { count: section.count })}</td>
                </tr>
              {:else}
                {#each section.items as row, position (position)}
                  {@const left = row.changed && row.left ? 'removed' : row.left ? 'same' : 'empty'}
                  {@const right = row.changed && row.right ? 'added' : row.right ? 'same' : 'empty'}
                  <tr data-changed={row.changed}>
                    <td class={['number', left]}>{row.left?.left ?? ''}</td>
                    <td class={['text', 'half', left]} data-side="left" data-kind={left} dir="auto"
                      >{@render cell(row.left)}</td
                    >
                    <td class={['number', 'divider', right]}>{row.right?.right ?? ''}</td>
                    <td class={['text', 'half', right]} data-side="right" data-kind={right} dir="auto"
                      >{@render cell(row.right)}</td
                    >
                  </tr>
                {/each}
              {/if}
            {/each}
          {/if}
        </tbody>
      </table>
    {/if}
  </div>
</div>

<style>
  .diff {
    position: absolute;
    inset: 0;
    z-index: 10;
    display: grid;
    grid-template-rows: auto 1fr;
    background: var(--surface);
  }
  header {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.4rem 0.75rem;
    border-bottom: 1px solid var(--border);
    background: var(--chrome);
    font-size: 0.85rem;
  }
  .names {
    display: flex;
    gap: 0.4rem;
    min-width: 0;
    color: var(--text-muted);
  }
  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--text-strong);
    font-weight: 600;
  }
  .stats {
    display: flex;
    gap: 0.4rem;
    font-variant-numeric: tabular-nums;
    font-weight: 600;
  }
  .plus {
    color: #1a7f37;
  }
  .minus {
    color: var(--danger);
  }
  .spacer {
    flex: 1;
  }
  button {
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
  .plain {
    padding: 0.25rem 0.7rem;
    border: 1px solid var(--border-strong);
    border-radius: 6px;
    background: var(--surface);
  }
  .plain:hover,
  button.icon:hover {
    background: var(--hover);
  }
  .segmented {
    display: flex;
    padding: 2px;
    border-radius: 7px;
    background: var(--hover);
  }
  .segmented button {
    padding: 0.15rem 0.6rem;
    border: 0;
    border-radius: 5px;
    background: none;
    color: var(--text-muted);
    white-space: nowrap;
  }
  .segmented button[aria-pressed='true'] {
    background: var(--surface);
    color: var(--text-strong);
    box-shadow: 0 0 0 1px var(--border);
  }
  button:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 1px;
  }
  button.icon {
    display: inline-flex;
    padding: 0.3rem;
    border-color: transparent;
    background: none;
  }
  .body {
    overflow: auto;
  }
  .identical {
    margin: 3rem 1rem;
    text-align: center;
    color: var(--text-muted);
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-family: var(--font-mono);
    font-size: 0.82rem;
    line-height: 1.5;
  }
  td {
    padding: 0 0.5rem;
    vertical-align: top;
  }
  .number {
    width: 1%;
    min-width: 2.5rem;
    text-align: right;
    color: var(--text-muted);
    user-select: none;
    font-variant-numeric: tabular-nums;
  }
  .sign {
    width: 1%;
    color: var(--text-muted);
    user-select: none;
  }
  .text {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  tr.added,
  td.added {
    background: var(--diff-added);
  }
  tr.removed,
  td.removed {
    background: var(--diff-removed);
  }
  td.empty {
    background: var(--chrome);
  }
  table.split {
    table-layout: fixed;
  }
  table.split .number {
    width: 3rem;
  }
  table.split .divider {
    border-inline-start: 1px solid var(--border);
  }
  /* The visual view shows rendered blocks: numbers mean little and prose needs room. */
  table.visual .number {
    color: transparent;
  }
  table.visual td {
    padding-block: 0.35rem;
    border-bottom: 1px solid var(--border);
  }
  table.visual .text {
    white-space: normal;
    font-family: var(--font-ui);
    font-size: 0.9rem;
  }
  .text :global(.senkron-doc) {
    max-width: none;
    margin: 0;
    padding: 0;
    font-size: inherit;
    background: none;
  }
  .text :global(.senkron-doc > :last-child) {
    margin-bottom: 0;
  }
  .pending {
    margin: 0;
    font: inherit;
    white-space: pre-wrap;
    color: var(--text-muted);
  }
  mark {
    border-radius: 2px;
    color: inherit;
  }
  .added mark {
    background: var(--diff-added-strong);
  }
  .removed mark {
    background: var(--diff-removed-strong);
  }
  .gap td {
    padding: 0.3rem 0.75rem;
    background: var(--chrome);
    color: var(--text-muted);
    font-family: var(--font-ui);
    font-size: 0.78rem;
    text-align: center;
  }
</style>
