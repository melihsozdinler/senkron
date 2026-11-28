import { translateCount, type Language } from './i18n';

export interface TextStats {
  words: number;
  characters: number;
}

/** Counts whitespace-separated words that contain at least one letter or digit. */
export function textStats(text: string): TextStats {
  const words = text.match(/\S*[\p{L}\p{N}]\S*/gu)?.length ?? 0;
  return { words, characters: Array.from(text.replace(/\n/g, '')).length };
}

export function describeStats({ words, characters }: TextStats, language: Language = 'en'): string {
  return [
    translateCount(language, 'stats.words', words),
    translateCount(language, 'stats.characters', characters)
  ].join(' · ');
}
