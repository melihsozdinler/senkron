/**
 * Folders that a cloud storage app keeps in sync on this computer. Senkron
 * opens them like any other folder; the storage app does the syncing.
 */
export type CloudProvider = 'icloud' | 'google-drive' | 'dropbox' | 'onedrive';

export interface CloudFolder {
  provider: CloudProvider;
  /** The account or organisation, when it is known. */
  account: string | null;
  path: string;
}

/** Product names, which are not translated. */
const NAMES: Record<CloudProvider, string> = {
  icloud: 'iCloud Drive',
  'google-drive': 'Google Drive',
  dropbox: 'Dropbox',
  onedrive: 'OneDrive'
};

export function cloudName(provider: CloudProvider): string {
  return NAMES[provider];
}

/** The folder of `folders` that `path` is in, preferring the innermost one. */
export function cloudFolderOf(folders: readonly CloudFolder[], path: string): CloudFolder | null {
  let best: CloudFolder | null = null;
  for (const folder of folders) {
    const inside =
      path === folder.path ||
      path.startsWith(`${folder.path}/`) ||
      path.startsWith(`${folder.path}\\`);
    if (inside && (best === null || folder.path.length > best.path.length)) best = folder;
  }
  return best;
}
