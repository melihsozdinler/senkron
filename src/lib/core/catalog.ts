import { findLinks, linkedPath, resolveWiki, wikiName } from './links';
import { markdownParser } from './markdown/syntax';
import { foldCase } from './text';

/** What one document says about the others: where it points and how it is tagged. */
export interface DocInfo {
  /** The files its links and images point at. */
  targets: string[];
  /** The names in its `[[document links]]`; what they mean depends on the documents there are. */
  wiki: string[];
  /** Its tags, without the `#`, as first written, each once whatever its case. */
  tags: string[];
}

/** What every document of the open folder says, by path. */
export type Catalog = Record<string, DocInfo>;

/** The tags of a document, in the order they first appear. Code is skipped. */
export function findTags(text: string): string[] {
  const tags = new Map<string, string>();
  if (!text.includes('#')) return [];
  markdownParser.parse(text).iterate({
    enter(node) {
      if (node.name !== 'Hashtag') return;
      const tag = text.slice(node.from + 1, node.to);
      if (!tags.has(foldCase(tag))) tags.set(foldCase(tag), tag);
    }
  });
  return [...tags.values()];
}

export function scanDocument(text: string, path: string): DocInfo {
  const targets = new Set<string>();
  const wiki = new Set<string>();
  for (const link of findLinks(text)) {
    if (link.kind === 'wiki') wiki.add(wikiName(link.target));
    else {
      const target = linkedPath(link.target, path);
      if (target !== null) targets.add(target);
    }
  }
  return { targets: [...targets], wiki: [...wiki], tags: findTags(text) };
}

/** The documents that link to `path`, in the order of `files`. */
export function backlinks(catalog: Catalog, path: string, files: string[]): string[] {
  return files.filter((file) => {
    const info = catalog[file];
    if (!info || file === path) return false;
    return (
      info.targets.includes(path) ||
      info.wiki.some((name) => resolveWiki(name, file, files) === path)
    );
  });
}

export interface TagCount {
  tag: string;
  /** How many documents carry it. */
  count: number;
}

/** Every tag in use, the most used first. Case does not tell tags apart. */
export function tagCounts(catalog: Catalog): TagCount[] {
  const counts = new Map<string, TagCount>();
  for (const info of Object.values(catalog)) {
    for (const tag of info.tags) {
      const known = counts.get(foldCase(tag));
      if (known) known.count += 1;
      else counts.set(foldCase(tag), { tag, count: 1 });
    }
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

/**
 * Whether a document carries `tag`. A tag covers the ones nested under it,
 * so `project` also finds `project/alpha`.
 */
export function hasTag(info: DocInfo | undefined, tag: string): boolean {
  const wanted = foldCase(tag);
  return (
    info?.tags.some((own) => {
      const folded = foldCase(own);
      return folded === wanted || folded.startsWith(`${wanted}/`);
    }) ?? false
  );
}
