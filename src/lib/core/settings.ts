import { isLanguage, type Language } from './i18n';

export type EditorMode = 'live' | 'source';

export interface Settings {
  mode: EditorMode;
  sidebar: boolean;
  /** Null until the user picks one; the system language is used meanwhile. */
  language: Language | null;
  /** Folder to reopen on launch. */
  lastFolder: string | null;
  /** Most recently opened folders, newest first. */
  recentFolders: string[];
}

export const SETTINGS_KEY = 'senkron.settings';
export const MAX_RECENT = 5;

export const DEFAULT_SETTINGS: Settings = {
  mode: 'live',
  sidebar: true,
  language: null,
  lastFolder: null,
  recentFolders: []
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
  const recent = Array.isArray(data.recentFolders)
    ? data.recentFolders.filter((item): item is string => typeof item === 'string')
    : [];
  return {
    mode: data.mode === 'source' ? 'source' : DEFAULT_SETTINGS.mode,
    sidebar: typeof data.sidebar === 'boolean' ? data.sidebar : DEFAULT_SETTINGS.sidebar,
    language: isLanguage(data.language) ? data.language : null,
    lastFolder: typeof data.lastFolder === 'string' ? data.lastFolder : null,
    recentFolders: recent.slice(0, MAX_RECENT)
  };
}

/** Puts `folder` at the front of the recent list without duplicates. */
export function addRecent(recent: string[], folder: string): string[] {
  return [folder, ...recent.filter((item) => item !== folder)].slice(0, MAX_RECENT);
}
