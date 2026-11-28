export interface TextStats {
  words: number;
  characters: number;
}

/** Counts whitespace-separated words that contain at least one letter or digit. */
export function textStats(text: string): TextStats {
  const words = text.match(/\S*[\p{L}\p{N}]\S*/gu)?.length ?? 0;
  return { words, characters: Array.from(text.replace(/\n/g, '')).length };
}

export function describeStats({ words, characters }: TextStats): string {
  const plural = (count: number, noun: string) =>
    `${count.toLocaleString('en-US')} ${noun}${count === 1 ? '' : 's'}`;
  return `${plural(words, 'word')} · ${plural(characters, 'character')}`;
}
