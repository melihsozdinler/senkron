import { isLanguage, type Language } from './i18n';

export type EditorMode = 'live' | 'source';

export interface Settings {
  mode: EditorMode;
  sidebar: boolean;
  /** Null until the user picks one; the system language is used meanwhile. */
  language: Language | null;
  /** Saves a file shortly after each change. Off unless the user turns it on. */
  autoSave: boolean;
  focusMode: boolean;
  typewriter: boolean;
  /** Folder to reopen on launch. */
  lastFolder: string | null;
  /** File to reopen on launch. */
  lastFile: string | null;
  /** Most recently opened folders, newest first. */
  recentFolders: string[];
  /** Most recently opened files, newest first. */
  recentFiles: string[];
  /** Where the cursor was in recently edited files. */
  positions: Record<string, number>;
}

export const SETTINGS_KEY = 'senkron.settings';
export const MAX_RECENT = 5;
export const MAX_RECENT_FILES = 20;
export const MAX_POSITIONS = 50;

export const DEFAULT_SETTINGS: Settings = {
  mode: 'live',
  sidebar: true,
  language: null,
  autoSave: false,
  focusMode: false,
  typewriter: false,
  lastFolder: null,
  lastFile: null,
  recentFolders: [],
  recentFiles: [],
  positions: {}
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
      if (typeof value === 'number' && Number.isInteger(value) && value >= 0) positions[path] = value;
    }
  }
  return {
    mode: data.mode === 'source' ? 'source' : DEFAULT_SETTINGS.mode,
    sidebar: typeof data.sidebar === 'boolean' ? data.sidebar : DEFAULT_SETTINGS.sidebar,
    language: isLanguage(data.language) ? data.language : null,
    autoSave: data.autoSave === true,
    focusMode: data.focusMode === true,
    typewriter: data.typewriter === true,
    lastFolder: typeof data.lastFolder === 'string' ? data.lastFolder : null,
    lastFile: typeof data.lastFile === 'string' ? data.lastFile : null,
    recentFolders: strings(data.recentFolders).slice(0, MAX_RECENT),
    recentFiles: strings(data.recentFiles).slice(0, MAX_RECENT_FILES),
    positions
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
