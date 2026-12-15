import {
  attach,
  detach,
  moveNotes,
  notesPath,
  parseNotes,
  reattach,
  serializeNotes,
  withResolved,
  type DocNotes,
  type LiveNote,
  type Range
} from '$lib/core/notes';
import type { Platform } from '$lib/platform/port';

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * The notes and comments of the open document. They live in a file next to
 * the document; a document without a file keeps them in memory until it is
 * saved.
 */
export class Notes {
  items = $state<LiveNote[]>([]);
  /**
   * Why the notes file cannot be used, when it is there but unreadable.
   * Notes are then switched off, so the file is never written over.
   */
  problem = $state<string | null>(null);
  /** The notes file of the open document; null until the document has a file. */
  path = $state<string | null>(null);

  private readonly platform: Platform;
  private readonly report: (error: unknown) => void;
  /** What the notes file holds; null when there is no file. */
  private written: string | null = null;
  /** Settles when the notes of the document shown last were read. */
  ready: Promise<void> = Promise.resolve();
  /** Counts the documents shown; only the latest may put its notes on show. */
  private loads = 0;
  /** Reads and writes of notes files run one after another. */
  private queue: Promise<unknown> = Promise.resolve();

  constructor(platform: Platform, report: (error: unknown) => void) {
    this.platform = platform;
    this.report = report;
  }

  /**
   * Shows the notes of another document: the one at `docPath`, or none for
   * a document without a file. `text` gives the document's text when asked.
   */
  open(docPath: string | null, text: () => string): Promise<void> {
    const ticket = ++this.loads;
    this.items = [];
    this.problem = null;
    this.path = docPath === null ? null : notesPath(docPath);
    this.written = null;
    const path = this.path;
    if (path === null) return (this.ready = Promise.resolve());
    return (this.ready = this.enqueue(async () => {
      try {
        if (!(await this.platform.fileExists(path))) return;
        const raw = await this.platform.readTextFile(path);
        const notes = parseNotes(raw);
        if (ticket !== this.loads) return;
        this.written = raw;
        // Notes written while the file was being read are kept as well.
        this.items = [...attach(notes, text()), ...this.items];
      } catch (error) {
        if (ticket === this.loads) this.problem = messageOf(error);
      }
    }));
  }

  /** Adds a comment on `range` of `text`, or a note about the whole document without one. */
  add(body: string, range: Range | null, text: string): LiveNote | null {
    const trimmed = body.trim();
    if (trimmed === '' || this.problem !== null) return null;
    const note: LiveNote = {
      id: crypto.randomUUID(),
      text: trimmed,
      created: new Date().toISOString(),
      updated: null,
      anchor: null,
      range
    };
    // The stored form gets its anchor from the range.
    const [stored] = detach([note], text);
    const live = { ...stored, range };
    this.items = [...this.items, live];
    void this.store(text);
    return live;
  }

  edit(id: string, body: string, text: string): void {
    const trimmed = body.trim();
    if (trimmed === '' || this.problem !== null) return;
    this.items = this.items.map((note) =>
      note.id === id && note.text !== trimmed
        ? { ...note, text: trimmed, updated: new Date().toISOString() }
        : note
    );
    void this.store(text);
  }

  /** Marks a note as dealt with, or as open again. */
  resolve(id: string, resolved: boolean, text: string): void {
    if (this.problem !== null) return;
    this.items = this.items.map((note) =>
      note.id === id && (note.resolved === true) !== resolved ? withResolved(note, resolved) : note
    );
    void this.store(text);
  }

  remove(id: string, text: string): void {
    if (this.problem !== null) return;
    this.items = this.items.filter((note) => note.id !== id);
    void this.store(text);
  }

  /** Follows the comments to where the editor has them after an edit. */
  move(ranges: (Range & { id: string })[]): void {
    const moved = moveNotes(this.items, ranges);
    if (moved.some((note, index) => note !== this.items[index])) this.items = moved;
  }

  /**
   * Called when the document was saved: comments that lost their text are
   * looked for again, and the file gets the places the comments are at now.
   */
  settle(text: string): Promise<void> {
    const found = reattach(this.items, text);
    if (found.some((note, index) => note !== this.items[index])) this.items = found;
    return this.store(text);
  }

  /**
   * The open document is now at `docPath`: it was renamed, saved for the
   * first time or saved under another name. Its notes go with it.
   */
  follow(docPath: string, text: string): Promise<void> {
    const path = notesPath(docPath);
    if (path === this.path) return Promise.resolve();
    const ticket = this.loads;
    this.path = path;
    return this.enqueue(async () => {
      if (ticket !== this.loads || this.problem !== null) return;
      try {
        // A renamed document brought its file along; elsewhere there may be
        // none, or one left by a document that was just written over.
        this.written = (await this.platform.fileExists(path))
          ? await this.platform.readTextFile(path)
          : null;
        await this.write(path, text);
      } catch (error) {
        this.report(error);
      }
    });
  }

  /** Brings the notes file up to date with the notes as they are. */
  private store(text: string): Promise<void> {
    const path = this.path;
    const ticket = this.loads;
    if (path === null || this.problem !== null) return Promise.resolve();
    return this.enqueue(async () => {
      // Another document may be open by the time it is this write's turn.
      if (ticket !== this.loads || path !== this.path) return;
      try {
        await this.write(path, text);
      } catch (error) {
        this.report(error);
      }
    });
  }

  private async write(path: string, text: string): Promise<void> {
    const notes = detach(this.items, text);
    if (notes.length === 0) {
      // A document without notes has no notes file.
      if (this.written === null) return;
      await this.platform.trashEntry(path);
      this.written = null;
      return;
    }
    const contents = serializeNotes(notes);
    if (contents === this.written) return;
    await this.platform.writeTextFile(path, contents);
    this.written = contents;
  }

  private enqueue(action: () => Promise<void>): Promise<void> {
    const step = this.queue.then(action);
    this.queue = step;
    return step;
  }
}

/** More documents than this are not looked through for notes. */
export const MAX_NOTED_FILES = 3000;

/** The notes of every document of the open folder, read from their notes files. */
export class FolderNotes {
  items = $state<DocNotes[]>([]);
  loading = $state(false);
  /** Counts the readings; only the latest may show what it found. */
  private loads = 0;

  constructor(private readonly platform: Platform) {}

  /** Reads the notes of the documents at `paths`. A notes file that cannot be read is skipped. */
  async load(paths: string[]): Promise<void> {
    const ticket = ++this.loads;
    this.loading = true;
    const found: DocNotes[] = [];
    for (const path of paths.slice(0, MAX_NOTED_FILES)) {
      try {
        const file = notesPath(path);
        if (!(await this.platform.fileExists(file))) continue;
        const notes = parseNotes(await this.platform.readTextFile(file));
        if (notes.length > 0) found.push({ path, notes });
      } catch {
        // Its document says so when it is opened.
      }
      if (ticket !== this.loads) return;
    }
    if (ticket !== this.loads) return;
    this.items = found;
    this.loading = false;
  }

  /** Forgets what was read, as when another folder is opened. */
  clear(): void {
    this.loads++;
    this.items = [];
    this.loading = false;
  }
}
