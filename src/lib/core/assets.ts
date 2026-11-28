const EXTENSIONS: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/svg+xml': 'svg',
  'image/bmp': 'bmp'
};

export const ASSETS_FOLDER = 'assets';

const pad = (value: number) => String(value).padStart(2, '0');

/**
 * A safe file name for a pasted or dropped image. Screenshots arrive with
 * no useful name ("image.png"), so those get a timestamp instead.
 */
export function assetFileName(originalName: string, mimeType: string, now: Date): string {
  const extension = EXTENSIONS[mimeType] ?? /\.([a-z0-9]{1,5})$/i.exec(originalName)?.[1].toLowerCase() ?? 'png';
  const base = originalName
    .replace(/\.[a-z0-9]{1,5}$/i, '')
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '')
    .replace(/\s+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '');
  if (base === '' || /^image$/i.test(base)) {
    const stamp =
      `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-` +
      `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
    return `image-${stamp}.${extension}`;
  }
  return `${base}.${extension}`;
}

/** Markdown for an image stored at `relativePath` (with `/` separators). */
export function imageMarkdown(relativePath: string): string {
  const alt = relativePath
    .slice(relativePath.lastIndexOf('/') + 1)
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/[[\]]/g, '');
  const target = relativePath.split('/').map(encodeURIComponent).join('/');
  return `![${alt}](${target})`;
}
