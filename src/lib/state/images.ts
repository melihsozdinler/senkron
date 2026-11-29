import { ASSETS_FOLDER, assetFileName, imageMarkdown } from '$lib/core/assets';
import type { Doc } from '$lib/core/document';
import { imageMimeType } from '$lib/core/export/assets';
import { editablePath, editedName, retarget, type ImageFormat } from '$lib/core/image-edit';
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

/** An image of the document, loaded for the image tools. */
export interface EditableImage {
  /** The target as written in the Markdown. */
  target: string;
  path: string;
  name: string;
  mimeType: string;
  bytes: Uint8Array;
  /** A URL the window can show the image from. */
  url: string;
}

/** Reads the image a Markdown target refers to. */
export async function openImage(
  doc: Doc,
  target: string,
  platform: Platform
): Promise<EditableImage> {
  const path = editablePath(target, doc.path);
  if (path === null) throw new Error(t('image.cannotOpen'));
  return {
    target,
    path,
    name: basename(path),
    // `editablePath` only passes extensions that have a type.
    mimeType: imageMimeType(path) as string,
    bytes: await platform.readBinaryFile(path),
    url: platform.assetUrl(path)
  };
}

/**
 * Stores an edited copy next to the original, which is left as it is, and
 * returns the Markdown target that refers to the copy.
 */
export async function saveEdited(
  image: EditableImage,
  bytes: Uint8Array,
  format: ImageFormat,
  platform: Platform
): Promise<string> {
  const saved = await platform.saveAsset(
    dirname(image.path),
    editedName(image.name, format),
    bytes
  );
  return retarget(image.target, basename(saved));
}
