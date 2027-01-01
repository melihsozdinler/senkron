import { isLanguage, type Language } from './i18n';
import { isShows, type Shows } from './media';
import { clampZoom, DEFAULT_ZOOM, MAX_DOCUMENT_ZOOMS } from './zoom';
import { MAX_VISITS, pruneTransitions, type Transitions, type Visits } from './suggest';

export type EditorMode = 'live' | 'source';

export interface Settings {
  mode: EditorMode;
  sidebar: boolean;
  /** How wide the sidebar is, in rem. */
  sidebarWidth: number;
  /** Null until the user picks one; the system language is used meanwhile. */
  language: Language | null;
  /** Saves a file shortly after each change. Off unless the user turns it on. */
  autoSave: boolean;
  focusMode: boolean;
  typewriter: boolean;
  /** Lets the system underline words it does not know. On unless the user turns it off. */
  spellcheck: boolean;
  /** Writes notes and comments into exports. Off unless the user turns it on. */
  exportNotes: boolean;
  /** The assistant (Claude Code run in the open folder) is turned on. Off unless the user asks for it. */
  assistant: boolean;
  /** What the file list shows: documents only unless the user asks for more. */
  shows: Shows;
  /** The first tour was shown, so it does not open by itself again. */
  toured: boolean;
  /** The size of the interface around the document; 1 is the actual size. */
  uiScale: number;
  /** The scale each document was last read at, where it is not the actual size. */
  zooms: Record<string, number>;
  /** Folder to reopen on launch. */
  lastFolder: string | null;
  /** File to reopen on launch. */
  lastFile: string | null;
  /** The workspaces: folders that were opened, newest first. */
  recentFolders: string[];
  /** Most recently opened files, newest first. */
  recentFiles: string[];
  /** Where the cursor was in recently edited files. */
  positions: Record<string, number>;
  /** The document each workspace was last showing. */
  workspaceFiles: Record<string, string>;
  /** How often and how lately documents were opened; feeds the suggestions. */
  visits: Visits;
  /** Which documents tend to be opened after which. */
  transitions: Transitions;
}

export const SETTINGS_KEY = 'senkron.settings';
export const MAX_RECENT = 8;
export const MAX_RECENT_FILES = 20;
export const MAX_POSITIONS = 50;

/** The width of the sidebar in rem, and how far it can be dragged. */
export const SIDEBAR_WIDTH = 15;
export const MIN_SIDEBAR_WIDTH = 12;
export const MAX_SIDEBAR_WIDTH = 36;

/** A usable sidebar width from any stored or dragged value. */
export function clampSidebar(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return SIDEBAR_WIDTH;
  return Math.min(MAX_SIDEBAR_WIDTH, Math.max(MIN_SIDEBAR_WIDTH, Math.round(value * 10) / 10));
}

export const DEFAULT_SETTINGS: Settings = {
  mode: 'live',
  sidebar: true,
  sidebarWidth: SIDEBAR_WIDTH,
  language: null,
  autoSave: false,
  focusMode: false,
  typewriter: false,
  spellcheck: true,
  exportNotes: false,
  assistant: false,
  shows: 'documents',
  toured: false,
  uiScale: DEFAULT_ZOOM,
  zooms: {},
  lastFolder: null,
  lastFile: null,
  recentFolders: [],
  recentFiles: [],
  positions: {},
  workspaceFiles: {},
  visits: {},
  transitions: {}
};

/** Reads stored settings, falling back to defaults for anything missing or malformed. */
export function parseSettings(raw: string | null): Settings {
  let data: Record<string, unknown> = {};
  try {
    const parsed: unknown = raw === null ? null : JSON.parse(raw);
    if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) {
      data = parsed as Record<string, unknown>;
    }
  } catch {
    // Corrupt settings are not worth failing over.
  }
  const strings = (value: unknown) =>
    Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
  const positions: Record<string, number> = {};
  if (data.positions !== null && typeof data.positions === 'object') {
    for (const [path, value] of Object.entries(data.positions).slice(0, MAX_POSITIONS)) {
      if (typeof value === 'number' && Number.isInteger(value) && value >= 0)
        positions[path] = value;
    }
  }
  const entries = (value: unknown): [string, unknown][] =>
    value !== null && typeof value === 'object' && !Array.isArray(value)
      ? Object.entries(value)
      : [];
  const count = (value: unknown): value is number =>
    typeof value === 'number' && Number.isFinite(value) && value >= 0;

  const zooms: Record<string, number> = {};
  for (const [path, value] of entries(data.zooms).slice(-MAX_DOCUMENT_ZOOMS)) {
    if (count(value) && clampZoom(value) !== DEFAULT_ZOOM) zooms[path] = clampZoom(value);
  }

  const recentFolders = strings(data.recentFolders).slice(0, MAX_RECENT);
  const workspaceFiles: Record<string, string> = {};
  for (const [folder, file] of entries(data.workspaceFiles)) {
    if (recentFolders.includes(folder) && typeof file === 'string') workspaceFiles[folder] = file;
  }
  const visits: Visits = {};
  for (const [path, value] of entries(data.visits).slice(0, MAX_VISITS)) {
    const visit = Object.fromEntries(entries(value));
    if (count(visit.opens) && count(visit.last))
      visits[path] = { opens: visit.opens, last: visit.last };
  }
  const transitions: Transitions = {};
  for (const [from, followers] of entries(data.transitions)) {
    const counted = entries(followers).filter((entry): entry is [string, number] =>
      count(entry[1])
    );
    transitions[from] = Object.fromEntries(counted);
  }

  return {
    mode: data.mode === 'source' ? 'source' : DEFAULT_SETTINGS.mode,
    sidebar: typeof data.sidebar === 'boolean' ? data.sidebar : DEFAULT_SETTINGS.sidebar,
    sidebarWidth: clampSidebar(data.sidebarWidth),
    language: isLanguage(data.language) ? data.language : null,
    autoSave: data.autoSave === true,
    focusMode: data.focusMode === true,
    typewriter: data.typewriter === true,
    spellcheck: data.spellcheck !== false,
    exportNotes: data.exportNotes === true,
    assistant: data.assistant === true,
    shows: isShows(data.shows) ? data.shows : DEFAULT_SETTINGS.shows,
    toured: data.toured === true,
    uiScale: clampZoom(data.uiScale),
    zooms,
    lastFolder: typeof data.lastFolder === 'string' ? data.lastFolder : null,
    lastFile: typeof data.lastFile === 'string' ? data.lastFile : null,
    recentFolders,
    recentFiles: strings(data.recentFiles).slice(0, MAX_RECENT_FILES),
    positions,
    workspaceFiles,
    visits,
    transitions: pruneTransitions(transitions, visits)
  };
}

/** Puts `folder` at the front of the recent list without duplicates. */
export function addRecent(recent: string[], folder: string, max = MAX_RECENT): string[] {
  return [folder, ...recent.filter((item) => item !== folder)].slice(0, max);
}

/** Remembers the cursor position of a file, forgetting the oldest beyond the limit. */
export function rememberPosition(
  positions: Record<string, number>,
  path: string,
  position: number
): Record<string, number> {
  const rest = Object.entries(positions).filter(([key]) => key !== path);
  return Object.fromEntries([...rest.slice(-(MAX_POSITIONS - 1)), [path, position]]);
}
