import { describe, expect, it } from 'vitest';
import {
  extensionOf,
  fileType,
  isMediaPath,
  isShows,
  MEDIA_EXTENSIONS,
  mediaMimeType,
  placeOf,
  previewText,
  shownExtensions,
  viewable
} from './media';
import { buildTree } from './tree';

describe('fileType', () => {
  it('tells documents, pictures, video, sound and text apart by extension', () => {
    expect(fileType('/w/a.md')).toBe('markdown');
    expect(fileType('/w/Photo.JPG')).toBe('image');
    expect(fileType('C:\\w\\clip.mov')).toBe('video');
    expect(fileType('/w/song.flac')).toBe('audio');
    expect(fileType('/w/data.json')).toBe('text');
  });

  it('has no preview for anything else', () => {
    expect(fileType('/w/report.pdf')).toBe('other');
    expect(fileType('/w/Makefile')).toBe('other');
    expect(fileType('/w/.png')).toBe('other');
    expect(fileType('/w.png/readme')).toBe('other');
  });
});

describe('extensionOf', () => {
  it('reads the extension of the name only', () => {
    expect(extensionOf('/a.b/c.TXT')).toBe('txt');
    expect(extensionOf('/a.b/c')).toBe('');
    expect(extensionOf('archive.tar.gz')).toBe('gz');
  });
});

describe('isMediaPath', () => {
  it('holds for pictures, video and sound only', () => {
    expect(isMediaPath('a.png')).toBe(true);
    expect(isMediaPath('a.mp4')).toBe(true);
    expect(isMediaPath('a.mp3')).toBe(true);
    expect(isMediaPath('a.txt')).toBe(false);
    expect(isMediaPath('a.md')).toBe(false);
    expect(isMediaPath('a.zip')).toBe(false);
  });
});

describe('what the list shows', () => {
  it('knows its own modes', () => {
    expect(isShows('media')).toBe(true);
    expect(isShows('everything')).toBe(false);
    expect(isShows(null)).toBe(false);
  });

  it('asks for media extensions, or for every file', () => {
    expect(shownExtensions('all')).toBeNull();
    expect(shownExtensions('media')).toEqual([...MEDIA_EXTENSIONS]);
    expect(MEDIA_EXTENSIONS).toContain('mp4');
    expect(MEDIA_EXTENSIONS).not.toContain('txt');
  });
});

describe('mediaMimeType', () => {
  it('names the type of video and sound', () => {
    expect(mediaMimeType('/w/a.MP4')).toBe('video/mp4');
    expect(mediaMimeType('/w/a.mp3')).toBe('audio/mpeg');
    expect(mediaMimeType('/w/a.png')).toBeNull();
  });
});

describe('viewable and placeOf', () => {
  const tree = buildTree(
    '/w',
    ['/w/z.png', '/w/a.md', '/w/clips/b.mp4', '/w/clips/a.pdf', '/w/clips/notes.md'],
    [],
    () => true
  );

  it('lists what is not a document, in the order of the tree', () => {
    expect(viewable(tree)).toEqual(['/w/clips/a.pdf', '/w/clips/b.mp4', '/w/z.png']);
  });

  it('finds the neighbours of a file', () => {
    const paths = viewable(tree);
    expect(placeOf(paths, '/w/clips/b.mp4')).toEqual({
      index: 2,
      count: 3,
      previous: '/w/clips/a.pdf',
      next: '/w/z.png'
    });
    expect(placeOf(paths, '/w/clips/a.pdf')?.previous).toBeNull();
    expect(placeOf(paths, '/w/z.png')?.next).toBeNull();
    expect(placeOf(paths, '/w/elsewhere.png')).toBeNull();
  });
});

describe('previewText', () => {
  it('shows a short text whole, without its byte-order mark', () => {
    expect(previewText('\uFEFFhello')).toEqual({ text: 'hello', cut: false });
  });

  it('cuts a long text and says so', () => {
    expect(previewText('abcdef', 4)).toEqual({ text: 'abcd', cut: true });
  });
});
