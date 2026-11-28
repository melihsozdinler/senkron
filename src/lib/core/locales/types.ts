import type { messages } from './en';

export type MessageKey = keyof typeof messages;

/** `status.files` for the pair `status.files.one` / `status.files.other`. */
export type PluralKey<K extends string = MessageKey> = K extends `${infer Base}.one` ? Base : never;

/** Plural forms beyond the two English has; a language adds the ones it needs. */
export type ExtraPluralKey = `${PluralKey}.${'zero' | 'two' | 'few' | 'many'}`;

export type Messages = Record<MessageKey, string> & Partial<Record<ExtraPluralKey, string>>;

/** The text CodeMirror shows itself (the find panel), keyed by its English wording. */
export const PHRASE_KEYS = [
  'Find',
  'Replace',
  'next',
  'previous',
  'all',
  'match case',
  'regexp',
  'by word',
  'replace',
  'replace all',
  'close',
  'current match',
  'on line',
  'replaced $ matches',
  'replaced match on line $',
  'Go to line',
  'go'
] as const;

export type PhraseKey = (typeof PHRASE_KEYS)[number];

export interface Locale {
  /** The language named in itself, as the picker shows it. */
  name: string;
  /** Set for languages written right to left. */
  dir?: 'rtl';
  messages: Messages;
  phrases: Record<PhraseKey, string>;
}
