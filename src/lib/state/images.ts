import { ASSETS_FOLDER, assetFileName, imageMarkdown } from '$lib/core/assets';
import type { Doc } from '$lib/core/document';
import { basename, dirname, joinPath } from '$lib/core/paths';
import type { Platform } from '$lib/platform/port';
import { t } from './i18n.svelte';

/** What the editor hands over for a pasted or dropped image. */
export interface ImageFile {
  name: string;
  type: string;
  arrayBuffer(): Promise<ArrayBuffer>;
}

/**
 * Stores images in an `assets` folder next to the document and returns the
 * Markdown that refers to them. The document must have been saved, since a
 * relative path needs somewhere to be relative to.
 */
export async function storeImages(
  doc: Doc,
  files: ImageFile[],
  platform: Platform,
  now: () => Date = () => new Date()
): Promise<string[]> {
  if (doc.path === null) throw new Error(t('image.needsSave'));
  const folder = joinPath(dirname(doc.path), ASSETS_FOLDER);
  const snippets: string[] = [];
  for (const file of files) {
    const name = assetFileName(file.name, file.type, now());
    const saved = await platform.saveAsset(folder, name, new Uint8Array(await file.arrayBuffer()));
    snippets.push(imageMarkdown(`${ASSETS_FOLDER}/${basename(saved)}`));
  }
  return snippets;
}
