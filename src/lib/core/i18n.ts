/**
 * Interface text in every supported language. The texts live in `locales/`,
 * one file per language; English is the reference the others must match.
 */
import { LOCALES, type Locale, type MessageKey, type Messages, type PluralKey } from './locales';

export type { MessageKey } from './locales';

export type Language = keyof typeof LOCALES;

const locales: Record<Language, Locale> = LOCALES;

/** Languages in the order the picker shows them, each named in itself. */
export const LANGUAGES: { code: Language; name: string }[] = (
  Object.keys(locales) as Language[]
).map((code) => ({ code, name: locales[code].name }));

export const DEFAULT_LANGUAGE: Language = 'en';

export function isLanguage(value: unknown): value is Language {
  return typeof value === 'string' && Object.hasOwn(LOCALES, value);
}

/** The direction the language is written in. */
export function textDirection(language: Language): 'ltr' | 'rtl' {
  return locales[language].dir ?? 'ltr';
}

const BY_LOWER_CASE = new Map(LANGUAGES.map(({ code }) => [code.toLowerCase(), code]));

/** Chinese written with traditional characters, by region or script. */
const TRADITIONAL_CHINESE = /-(tw|hk|mo|hant)\b/;

/** The supported language for one system language tag, such as `de-AT`. */
function matchLanguage(tag: string): Language | null {
  const lower = tag.toLowerCase();
  const exact = BY_LOWER_CASE.get(lower);
  if (exact) return exact;
  const base = lower.split('-')[0];
  if (base === 'zh') return TRADITIONAL_CHINESE.test(lower) ? 'zh-TW' : 'zh-CN';
  // Outside Brazil, Portuguese follows the European standard.
  if (base === 'pt') return lower === 'pt' ? 'pt-BR' : 'pt-PT';
  // Norwegian without a written standard, and Nynorsk readers, get Bokmål.
  if (base === 'no' || base === 'nn') return 'nb';
  return BY_LOWER_CASE.get(base) ?? null;
}

/** Picks the first supported language from the system's preferences. */
export function detectLanguage(preferred: readonly string[]): Language {
  for (const tag of preferred) {
    const match = matchLanguage(tag);
    if (match) return match;
  }
  return DEFAULT_LANGUAGE;
}

export type MessageParams = Record<string, string | number>;

function fill(text: string, params: MessageParams): string {
  return text.replace(/\{(\w+)\}/g, (placeholder, name: string) =>
    name in params ? String(params[name]) : placeholder
  );
}

export function translate(language: Language, key: MessageKey, params: MessageParams = {}): string {
  return fill(locales[language].messages[key], params);
}

/**
 * Translates `key` in the plural form the language uses for `count`, with the
 * number formatted for the language. A form the language does not list falls
 * back to `other`.
 */
export function translateCount(language: Language, key: PluralKey, count: number): string {
  const messages: Messages = locales[language].messages;
  const form = new Intl.PluralRules(language).select(count);
  const text = messages[`${key}.${form}`] ?? messages[`${key}.other`];
  return fill(text, { count: count.toLocaleString(language) });
}

/** Translations for the text CodeMirror shows itself (the find panel). */
export function editorPhrases(language: Language): Record<string, string> {
  return locales[language].phrases;
}
