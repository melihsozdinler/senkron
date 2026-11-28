import { describe, expect, it } from 'vitest';
import { cloudFolderOf, cloudName, type CloudFolder } from './cloud';

const icloud: CloudFolder = { provider: 'icloud', account: null, path: '/Users/a/iCloud' };
const drive: CloudFolder = { provider: 'google-drive', account: 'a@x.org', path: '/Users/a/Drive' };
const shared: CloudFolder = { provider: 'dropbox', account: null, path: '/Users/a/Drive/Dropbox' };
const windows: CloudFolder = {
  provider: 'onedrive',
  account: null,
  path: 'C:\\Users\\a\\OneDrive'
};

describe('cloudName', () => {
  it('names each service', () => {
    expect(cloudName('icloud')).toBe('iCloud Drive');
    expect(cloudName('google-drive')).toBe('Google Drive');
    expect(cloudName('dropbox')).toBe('Dropbox');
    expect(cloudName('onedrive')).toBe('OneDrive');
  });
});

describe('cloudFolderOf', () => {
  const all = [icloud, drive, shared, windows];

  it('finds the folder a path is in', () => {
    expect(cloudFolderOf(all, '/Users/a/iCloud/notes/a.md')).toBe(icloud);
    expect(cloudFolderOf(all, '/Users/a/iCloud')).toBe(icloud);
    expect(cloudFolderOf(all, 'C:\\Users\\a\\OneDrive\\a.md')).toBe(windows);
  });

  it('prefers the innermost folder', () => {
    expect(cloudFolderOf(all, '/Users/a/Drive/Dropbox/a.md')).toBe(shared);
    expect(cloudFolderOf([shared, drive], '/Users/a/Drive/Dropbox/a.md')).toBe(shared);
    expect(cloudFolderOf(all, '/Users/a/Drive/a.md')).toBe(drive);
  });

  it('is null for a path outside every folder', () => {
    expect(cloudFolderOf(all, '/Users/a/iCloudy/a.md')).toBeNull();
    expect(cloudFolderOf(all, '/tmp/a.md')).toBeNull();
    expect(cloudFolderOf([], '/Users/a/iCloud/a.md')).toBeNull();
  });
});
