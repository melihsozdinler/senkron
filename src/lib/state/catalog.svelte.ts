import { scanDocument, type Catalog } from '$lib/core/catalog';
import type { Platform } from '$lib/platform/port';

/** Folders with more documents than this are not read through. */
export const MAX_CATALOG_FILES = 3000;

/**
 * What the documents of the open folder link to and how they are tagged.
 * Reading a folder takes a while, so documents are read once and then only
 * when asked: after a save, or after links were rewritten.
 */
export class WorkspaceCatalog {
  docs = $state<Catalog>({});
  /** True when the folder holds more documents than are read. */
  partial = $state(false);

  private readonly platform: Platform;
  /** Counts the lists that were handed in; only the latest one is read to the end. */
  private ticket = 0;
  /** Set when documents were changed behind the catalog's back. */
  private stale = false;

  constructor(platform: Platform) {
    this.platform = platform;
  }

  /**
   * Brings the catalog in line with the documents there are now: reads the
   * ones it has not seen (all of them after `invalidate`) and forgets the rest.
   * A document that cannot be read is left out.
   */
  async sync(files: string[]): Promise<void> {
    const ticket = ++this.ticket;
    const again = this.stale;
    const wanted = files.slice(0, MAX_CATALOG_FILES);
    this.partial = files.length > wanted.length;
    const docs: Catalog = {};
    for (const path of wanted) {
      const known = again ? undefined : this.docs[path];
      if (known) {
        docs[path] = known;
        continue;
      }
      try {
        docs[path] = scanDocument(await this.platform.readTextFile(path), path);
      } catch {
        // Gone or unreadable: it says nothing.
      }
      if (ticket !== this.ticket) return;
    }
    this.docs = docs;
    if (again) this.stale = false;
  }

  /** Says that documents were rewritten on disk; the next `sync` reads them all again. */
  invalidate(): void {
    this.stale = true;
  }

  /** Takes what a document says from its text, as when it was just saved. */
  update(path: string, text: string): void {
    this.docs = { ...this.docs, [path]: scanDocument(text, path) };
  }
}
