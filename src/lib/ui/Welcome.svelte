<script lang="ts">
  import { cloudName, type CloudFolder } from '$lib/core/cloud';
  import { basename } from '$lib/core/paths';
  import type { MessageKey } from '$lib/core/i18n';
  import { shortcutLabel } from '$lib/core/shortcuts';
  import { t } from '$lib/state/i18n.svelte';
  import Icon, { type IconName } from './Icon.svelte';

  interface Props {
    mac: boolean;
    recentFolders: string[];
    cloudFolders: CloudFolder[];
    onopenfolder: () => void;
    onopenfile: () => void;
    onnew: () => void;
    onrecent: (folder: string) => void;
  }

  let { mac, recentFolders, cloudFolders, onopenfolder, onopenfile, onnew, onrecent }: Props = $props();

  const actions: { label: MessageKey; icon: IconName; shortcut: string; run: () => void }[] =
    $derived([
      { label: 'welcome.blank', icon: 'plus', shortcut: 'Mod+N', run: onnew },
      { label: 'welcome.openFile', icon: 'file', shortcut: 'Mod+O', run: onopenfile },
      { label: 'welcome.openFolder', icon: 'folder', shortcut: 'Mod+Shift+O', run: onopenfolder }
    ]);
</script>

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
                onclick={() => onrecent(folder.path)}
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

    {#if recentFolders.length > 0}
      <section aria-labelledby="recent-title">
        <h2 id="recent-title">{t('welcome.recent')}</h2>
        <ul>
          {#each recentFolders as folder (folder)}
            <li>
              <button type="button" class="recent" title={folder} onclick={() => onrecent(folder)}>
                <span class="label">{basename(folder)}</span>
                <span class="path">{folder}</span>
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
    width: min(24rem, 100% - 3rem);
    padding: 2rem 0;
  }
  h1 {
    margin: 0;
    font-size: 1.75rem;
    letter-spacing: -0.02em;
    color: var(--text-strong);
  }
  .tagline {
    margin: 0.3rem 0 1.5rem;
    color: var(--text-muted);
  }
  .actions {
    display: grid;
    gap: 0.4rem;
  }
  button {
    display: flex;
    align-items: center;
    gap: 0.7rem;
    width: 100%;
    padding: 0.6rem 0.8rem;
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
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 0.15rem;
  }
  .recent {
    border-color: transparent;
    padding: 0.4rem 0.8rem;
  }
  .recent .label {
    flex: 0 0 auto;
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
