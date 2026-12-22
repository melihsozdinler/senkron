<script lang="ts">
  import { cloudName, type CloudFolder } from '$lib/core/cloud';
  import type { MessageKey } from '$lib/core/i18n';
  import { basename, dirname, isFolderName } from '$lib/core/paths';
  import { shortcutLabel } from '$lib/core/shortcuts';
  import { t } from '$lib/state/i18n.svelte';
  import Icon, { type IconName } from './Icon.svelte';

  interface Props {
    mac: boolean;
    /** Documents the user is likely to want next, best first. */
    suggested: string[];
    /** Recently opened documents, newest first. */
    recentFiles: string[];
    /** Folders that were opened before, newest first. */
    workspaces: string[];
    cloudFolders: CloudFolder[];
    onopenfolder: () => void;
    onopenfile: () => void;
    onnew: () => void;
    ondocument: (path: string) => void;
    onworkspace: (folder: string) => void;
    onremoveworkspace: (folder: string) => void;
    /** Stops offering a document; the file stays. */
    onforget: (path: string) => void;
    /** Forgets every document that was opened. */
    onclearrecent: () => void;
    /** Creates a folder of that name where the user chooses, and opens it. */
    oncreateworkspace: (name: string) => void;
  }

  let {
    mac,
    suggested,
    recentFiles,
    workspaces,
    cloudFolders,
    onopenfolder,
    onopenfile,
    onnew,
    ondocument,
    onworkspace,
    onremoveworkspace,
    onforget,
    onclearrecent,
    oncreateworkspace
  }: Props = $props();

  const actions: { label: MessageKey; icon: IconName; shortcut: string; run: () => void }[] =
    $derived([
      { label: 'welcome.blank', icon: 'plus', shortcut: 'Mod+N', run: onnew },
      { label: 'welcome.openFile', icon: 'file', shortcut: 'Mod+O', run: onopenfile },
      { label: 'welcome.openFolder', icon: 'folder', shortcut: 'Mod+Shift+O', run: onopenfolder }
    ]);

  const MAX_RECENT_SHOWN = 6;
  /** What is suggested is not listed a second time. */
  const recent = $derived(
    recentFiles.filter((path) => !suggested.includes(path)).slice(0, MAX_RECENT_SHOWN)
  );

  let naming = $state(false);
  let name = $state('');
  const valid = $derived(isFolderName(name));

  function create(event: SubmitEvent) {
    event.preventDefault();
    if (!valid) return;
    oncreateworkspace(name);
    naming = false;
    name = '';
  }

  function cancelOnEscape(event: KeyboardEvent) {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    naming = false;
    name = '';
  }

  function focus(node: HTMLInputElement) {
    node.focus();
  }
</script>

{#snippet documents(title: MessageKey, id: string, paths: string[], clear: boolean)}
  {#if paths.length > 0}
    <section aria-labelledby={id}>
      <div class="heading">
        <h2 {id}>{t(title)}</h2>
        {#if clear}
          <button type="button" class="clear" onclick={onclearrecent}>
            {t('welcome.clearRecent')}
          </button>
        {/if}
      </div>
      <ul>
        {#each paths as path (path)}
          <li class="row">
            <button type="button" class="recent" title={path} onclick={() => ondocument(path)}>
              <Icon name="file" size={16} />
              <span class="label">{basename(path)}</span>
              <span class="path" dir="ltr">{dirname(path)}</span>
            </button>
            <button
              type="button"
              class="remove"
              aria-label="{t('workspace.remove')}: {basename(path)}"
              title={t('workspace.remove')}
              onclick={() => onforget(path)}
            >
              <Icon name="close" size={14} />
            </button>
          </li>
        {/each}
      </ul>
    </section>
  {/if}
{/snippet}

<div class="welcome">
  <div class="inner">
    <h1>Senkron</h1>
    <p class="tagline">{t('welcome.tagline')}</p>

    <div class="actions">
      {#each actions as action (action.label)}
        <button type="button" onclick={action.run}>
          <Icon name={action.icon} />
          <span class="label">{t(action.label)}</span>
          <kbd>{shortcutLabel(action.shortcut, mac)}</kbd>
        </button>
      {/each}
    </div>

    {@render documents('welcome.suggested', 'suggested-title', suggested, recent.length === 0)}
    {@render documents('welcome.recentFiles', 'recent-files-title', recent, true)}

    <section aria-labelledby="workspaces-title">
      <h2 id="workspaces-title">{t('welcome.workspaces')}</h2>
      <ul>
        {#each workspaces as folder (folder)}
          <li class="row">
            <button type="button" class="recent" title={folder} onclick={() => onworkspace(folder)}>
              <Icon name="folder" size={16} />
              <span class="label">{basename(folder)}</span>
              <span class="path" dir="ltr">{folder}</span>
            </button>
            <button
              type="button"
              class="remove"
              aria-label="{t('workspace.remove')}: {basename(folder)}"
              title={t('workspace.remove')}
              onclick={() => onremoveworkspace(folder)}
            >
              <Icon name="close" size={14} />
            </button>
          </li>
        {/each}
        <li>
          {#if naming}
            <form onsubmit={create}>
              <input
                type="text"
                aria-label={t('workspace.name')}
                placeholder={t('workspace.name')}
                autocomplete="off"
                spellcheck="false"
                bind:value={name}
                onkeydown={cancelOnEscape}
                use:focus
              />
              <button type="submit" class="create" disabled={!valid}>{t('workspace.create')}</button>
            </form>
          {:else}
            <button type="button" class="recent" onclick={() => (naming = true)}>
              <Icon name="plus" size={16} />
              <span class="label">{t('welcome.newWorkspace')}</span>
            </button>
          {/if}
        </li>
      </ul>
    </section>

    {#if cloudFolders.length > 0}
      <section aria-labelledby="cloud-title">
        <h2 id="cloud-title">{t('welcome.cloud')}</h2>
        <ul>
          {#each cloudFolders as folder (folder.path)}
            <li>
              <button
                type="button"
                class="recent"
                title={folder.path}
                onclick={() => onworkspace(folder.path)}
              >
                <Icon name="cloud" size={16} />
                <span class="label">{cloudName(folder.provider)}</span>
                <span class="path" dir="ltr">{folder.account ?? ''}</span>
              </button>
            </li>
          {/each}
        </ul>
      </section>
    {/if}
  </div>
</div>

<style>
  .welcome {
    display: grid;
    place-items: center;
    height: 100%;
    overflow: auto;
  }
  .inner {
    width: min(28rem, 100% - 3rem);
    padding: 2rem 0;
  }
  h1 {
    margin: 0;
    font-size: 1.75rem;
    letter-spacing: -0.02em;
    color: var(--text-strong);
  }
  .tagline {
    margin: 0.25rem 0 1.5rem;
    color: var(--text-muted);
  }
  .actions {
    display: grid;
    gap: 0.5rem;
  }
  button {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    width: 100%;
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--border);
    border-radius: 8px;
    background: var(--surface);
    color: var(--text);
    font: inherit;
    text-align: start;
    cursor: pointer;
  }
  button:hover {
    background: var(--hover);
    border-color: var(--border-strong);
  }
  button:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
  .label {
    flex: 1;
    min-width: 0;
  }
  kbd {
    font: inherit;
    font-size: 0.8rem;
    color: var(--text-muted);
  }
  h2 {
    margin: 1.75rem 0 0.5rem;
    font-size: 0.75rem;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--text-muted);
  }
  .heading {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 1rem;
  }
  .clear {
    width: auto;
    padding: 0.125rem 0.375rem;
    border-color: transparent;
    background: none;
    color: var(--text-muted);
    font-size: 0.75rem;
  }
  .clear:hover,
  .clear:focus-visible {
    color: var(--text);
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 0.125rem;
  }
  .recent {
    border-color: transparent;
    padding: 0.5rem 0.75rem;
  }
  .recent .label {
    flex: 0 0 auto;
  }
  .row {
    display: flex;
    align-items: center;
  }
  .remove {
    flex: 0 0 auto;
    width: auto;
    padding: 0.25rem;
    border-color: transparent;
    background: none;
    color: var(--text-muted);
    opacity: 0;
  }
  .row:hover .remove,
  .remove:focus-visible {
    opacity: 1;
  }
  form {
    display: flex;
    gap: 0.5rem;
    padding: 0.25rem 0;
  }
  input {
    flex: 1;
    min-width: 0;
    padding: 0.5rem 0.5rem;
    border: 1px solid var(--border-strong);
    border-radius: 8px;
    background: var(--surface);
    color: var(--text);
    font: inherit;
  }
  input:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 1px;
  }
  .create {
    width: auto;
    padding: 0.5rem 1rem;
  }
  .create:disabled {
    opacity: 0.45;
    cursor: default;
  }
  .path {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 0.8rem;
    color: var(--text-muted);
  }
</style>
