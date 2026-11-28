import { describe, expect, it } from 'vitest';
import { messages as en } from './en';
import { PHRASE_KEYS, type Locale } from './types';

const files = import.meta.glob<{ locale?: Locale }>('./*.ts', { eager: true });
const locales = Object.entries(files)
  .filter(([file, module]) => !file.includes('.test.') && module.locale !== undefined)
  .map(([file, module]) => [file.slice(2, -3), module.locale as Locale] as const);

const keys = Object.keys(en) as (keyof typeof en)[];
const placeholders = (text: string) =>
  [...text.matchAll(/\{\w+\}/g)].map(([match]) => match).sort();
const EXTRA_PLURAL = /^(.+)\.(zero|two|few|many)$/;

describe.each(locales)('locale %s', (_file, locale) => {
  it('names itself', () => {
    expect(locale.name.trim()).not.toBe('');
    expect([undefined, 'rtl']).toContain(locale.dir);
  });

  it('translates every message and nothing else', () => {
    const extra = Object.keys(locale.messages).filter((key) => !(key in en));
    for (const key of extra) {
      const base = EXTRA_PLURAL.exec(key)?.[1];
      expect(`${base}.one` in en, `unknown key ${key}`).toBe(true);
    }
    expect(keys.filter((key) => !(key in locale.messages))).toEqual([]);
  });

  it('keeps the placeholders of the English text', () => {
    for (const [key, text] of Object.entries(locale.messages)) {
      const reference = key in en ? key : `${EXTRA_PLURAL.exec(key)?.[1]}.other`;
      expect(text.trim(), key).not.toBe('');
      const expected = placeholders(en[reference as keyof typeof en]);
      // A language may spell out one or two ("one word") instead of showing the number.
      if (/\.(one|two)$/.test(key) && !text.includes('{')) continue;
      expect(placeholders(text), key).toEqual(expected);
    }
  });

  it('translates every editor phrase, keeping its number', () => {
    expect(Object.keys(locale.phrases).sort()).toEqual([...PHRASE_KEYS].sort());
    for (const key of PHRASE_KEYS) {
      expect(locale.phrases[key].trim(), key).not.toBe('');
      expect(locale.phrases[key].includes('$'), key).toBe(key.includes('$'));
    }
  });
});

it('finds the locale files', () => {
  expect(locales.length).toBeGreaterThan(0);
});
