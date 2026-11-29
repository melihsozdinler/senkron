<script lang="ts">
  import { diffSections, diffStats, type DiffLine } from '$lib/core/diff';
  import { t } from '$lib/state/i18n.svelte';
  import Icon from './Icon.svelte';

  interface Props {
    /** What the document is compared with, such as a file name. */
    otherName: string;
    lines: DiffLine[];
    onpickfile: () => void;
    onclose: () => void;
  }

  let { otherName, lines, onpickfile, onclose }: Props = $props();

  const sections = $derived(diffSections(lines));
  const stats = $derived(diffStats(lines));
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
    <button type="button" onclick={onpickfile}>{t('compare.file')}</button>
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
    {#if sections.length === 0}
      <p class="identical" dir="auto">{t('compare.identical')}</p>
    {:else}
      <table>
        <tbody>
          {#each sections as section, index (index)}
            {#if section.kind === 'gap'}
              <tr class="gap">
                <td colspan="4" dir="auto">{t('compare.unchanged', { count: section.count })}</td>
              </tr>
            {:else}
              {#each section.lines as line, row (row)}
                <tr class={line.kind} data-kind={line.kind}>
                  <td class="number">{line.left ?? ''}</td>
                  <td class="number">{line.right ?? ''}</td>
                  <td class="sign">{SIGNS[line.kind]}</td>
                  <td class="text" dir="auto"
                    >{#if line.parts}{#each line.parts as part, piece (piece)}{#if part.changed}<mark
                            >{part.text}</mark
                          >{:else}{part.text}{/if}{/each}{:else}{line.text}{/if}</td
                  >
                </tr>
              {/each}
            {/if}
          {/each}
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
    padding: 0.25rem 0.7rem;
    border: 1px solid var(--border-strong);
    border-radius: 6px;
    background: var(--surface);
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
  button:hover {
    background: var(--hover);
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
  tr.added {
    background: var(--diff-added);
  }
  tr.removed {
    background: var(--diff-removed);
  }
  mark {
    border-radius: 2px;
    color: inherit;
  }
  tr.added mark {
    background: var(--diff-added-strong);
  }
  tr.removed mark {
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
