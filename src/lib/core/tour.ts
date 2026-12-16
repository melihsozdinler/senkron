import type { MessageKey } from './i18n';

/** A key the tour names, written the way `shortcutLabel` reads it. */
export type TourShortcut = 'Mod+E' | 'Mod+P';

export interface TourStep {
  id: string;
  icon: 'home' | 'edit' | 'folder' | 'note' | 'files' | 'assistant';
  title: MessageKey;
  text: MessageKey;
  /** Fills `{shortcut}` in the text. */
  shortcut?: TourShortcut;
}

/** What a first launch walks through, in order. */
export const TOUR_STEPS: readonly TourStep[] = [
  { id: 'welcome', icon: 'home', title: 'tour.welcomeTitle', text: 'tour.welcomeText' },
  {
    id: 'write',
    icon: 'edit',
    title: 'tour.writeTitle',
    text: 'tour.writeText',
    shortcut: 'Mod+E'
  },
  {
    id: 'folder',
    icon: 'folder',
    title: 'tour.folderTitle',
    text: 'tour.folderText',
    shortcut: 'Mod+P'
  },
  { id: 'links', icon: 'note', title: 'tour.linksTitle', text: 'tour.linksText' },
  { id: 'share', icon: 'files', title: 'tour.shareTitle', text: 'tour.shareText' },
  { id: 'private', icon: 'assistant', title: 'tour.privateTitle', text: 'tour.privateText' }
];

/** The step `by` places from `index`, staying within the tour. */
export function tourStep(index: number, by: number, count = TOUR_STEPS.length): number {
  return Math.min(Math.max(index + by, 0), count - 1);
}
