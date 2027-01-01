/**
 * Files that are not documents: what kind each one is, which of them the
 * file list shows, and how to step through them in the viewer.
 */
import { isMarkdownPath } from './paths';
import type { FileEntry } from './tree';

/** What the viewer can do with a file. `other` has no preview. */
export type FileType = 'markdown' | 'image' | 'video' | 'audio' | 'text' | 'other';

/** What the file list shows: documents only, pictures and recordings, or every file. */
export type Shows = 'documents' | 'media' | 'all';

export const SHOWS: readonly Shows[] = ['documents', 'media', 'all'];

export function isShows(value: unknown): value is Shows {
  return SHOWS.includes(value as Shows);
}

// Only what the system's webview can draw or play by itself.
const TYPES: Record<Exclude<FileType, 'markdown' | 'other'>, readonly string[]> = {
  image: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'svg', 'bmp', 'ico', 'heic', 'tif', 'tiff'],
  video: ['mp4', 'm4v', 'mov', 'webm', 'ogv'],
  audio: ['mp3', 'm4a', 'aac', 'wav', 'ogg', 'oga', 'opus', 'flac'],
  text: [
    'txt',
    'text',
    'log',
    'csv',
    'tsv',
    'json',
    'jsonl',
    'yaml',
    'yml',
    'toml',
    'ini',
    'conf',
    'xml',
    'html',
    'htm',
    'css',
    'js',
    'mjs',
    'cjs',
    'ts',
    'jsx',
    'tsx',
    'svelte',
    'vue',
    'py',
    'rs',
    'go',
    'java',
    'kt',
    'swift',
    'c',
    'h',
    'cpp',
    'hpp',
    'cs',
    'rb',
    'php',
    'sh',
    'zsh',
    'bash',
    'sql',
    'tex',
    'bib',
    'srt',
    'vtt'
  ]
};

const BY_EXTENSION = new Map<string, FileType>(
  Object.entries(TYPES).flatMap(([type, extensions]) =>
    extensions.map((extension) => [extension, type as FileType] as const)
  )
);

/** The extensions the media list is made of: pictures, video and sound. */
export const MEDIA_EXTENSIONS: readonly string[] = [...TYPES.image, ...TYPES.video, ...TYPES.audio];

/** The extension of a file name in lower case, without its dot; empty when it has none. */
export function extensionOf(path: string): string {
  const name = path.slice(Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\')) + 1);
  const dot = name.lastIndexOf('.');
  return dot <= 0 ? '' : name.slice(dot + 1).toLowerCase();
}

export function fileType(path: string): FileType {
  if (isMarkdownPath(path)) return 'markdown';
  return BY_EXTENSION.get(extensionOf(path)) ?? 'other';
}

/** Whether a link to `path` can be followed into the viewer. */
export function isMediaPath(path: string): boolean {
  const type = fileType(path);
  return type === 'image' || type === 'video' || type === 'audio';
}

/**
 * The extensions `listFiles` is asked for: null stands for every file.
 * Documents are listed another way, so they have no answer here.
 */
export function shownExtensions(shows: Exclude<Shows, 'documents'>): string[] | null {
  return shows === 'all' ? null : [...MEDIA_EXTENSIONS];
}

const MIME_TYPES: Record<string, string> = {
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  mov: 'video/quicktime',
  webm: 'video/webm',
  ogv: 'video/ogg',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  oga: 'audio/ogg',
  opus: 'audio/ogg',
  flac: 'audio/flac'
};

/** The media type of a video or sound file, by its name. */
export function mediaMimeType(path: string): string | null {
  return MIME_TYPES[extensionOf(path)] ?? null;
}

/** The files of a tree that the viewer shows, in the order the list has them. */
export function viewable(entries: FileEntry[]): string[] {
  return entries.flatMap((entry) =>
    entry.kind === 'dir'
      ? viewable(entry.children ?? [])
      : fileType(entry.path) === 'markdown'
        ? []
        : [entry.path]
  );
}

export interface Place {
  /** Counted from 1. */
  index: number;
  count: number;
  previous: string | null;
  next: string | null;
}

/** Where `path` is among `paths`, and what comes before and after it; null when it is not there. */
export function placeOf(paths: string[], path: string): Place | null {
  const at = paths.indexOf(path);
  if (at < 0) return null;
  return {
    index: at + 1,
    count: paths.length,
    previous: paths[at - 1] ?? null,
    next: paths[at + 1] ?? null
  };
}

/** How much of a text file the viewer shows. */
export const MAX_PREVIEW_CHARS = 200_000;

/** The beginning of `text` that is shown, and whether something was left out. */
export function previewText(text: string, max = MAX_PREVIEW_CHARS): { text: string; cut: boolean } {
  const body = text.startsWith('\uFEFF') ? text.slice(1) : text;
  return body.length > max ? { text: body.slice(0, max), cut: true } : { text: body, cut: false };
}
