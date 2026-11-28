import { describe, expect, it } from 'vitest';
import {
  detectLanguage,
  editorPhrases,
  isLanguage,
  LANGUAGES,
  MESSAGES,
  translate,
  translateCount,
  type MessageKey
} from './i18n';

const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();

describe('messages', () => {
  const keys = Object.keys(MESSAGES.en) as MessageKey[];

  it.each(LANGUAGES.map((language) => language.code))('%s has every message, none empty', (code) => {
    expect(Object.keys(MESSAGES[code]).sort()).toEqual([...keys].sort());
    for (const key of keys) expect(MESSAGES[code][key].trim()).not.toBe('');
  });

  it('uses the same placeholders in every language', () => {
    for (const { code } of LANGUAGES) {
      for (const key of keys) {
        expect([code, key, placeholders(MESSAGES[code][key])]).toEqual([
          code,
          key,
          placeholders(MESSAGES.en[key])
        ]);
      }
    }
  });

  it('lists every language in the picker', () => {
    expect(LANGUAGES.map((language) => language.code).sort()).toEqual(Object.keys(MESSAGES).sort());
  });
});

describe('translate', () => {
  it('returns the message in the given language', () => {
    expect(translate('en', 'toolbar.save')).toBe('Save');
    expect(translate('tr', 'toolbar.save')).toBe('Kaydet');
  });

  it('fills in parameters and leaves unknown placeholders visible', () => {
    expect(translate('en', 'export.saved', { name: 'a.html' })).toBe('Exported a.html');
    expect(translate('tr', 'export.saved', { name: 'a.html' })).toBe('a.html dışa aktarıldı');
    expect(translate('en', 'export.saved')).toBe('Exported {name}');
  });
});

describe('translateCount', () => {
  it('chooses singular or plural and formats the number', () => {
    expect(translateCount('en', 'stats.words', 1)).toBe('1 word');
    expect(translateCount('en', 'stats.words', 0)).toBe('0 words');
    expect(translateCount('en', 'stats.characters', 12345)).toBe('12,345 characters');
    expect(translateCount('tr', 'stats.words', 1)).toBe('1 kelime');
    expect(translateCount('tr', 'stats.characters', 12345)).toBe('12.345 karakter');
  });
});

describe('detectLanguage', () => {
  it.each([
    [['tr-TR', 'en-US'], 'tr'],
    [['TR'], 'tr'],
    [['de-DE', 'tr'], 'tr'],
    [['en-GB'], 'en'],
    [['de-DE', 'fr'], 'en'],
    [[], 'en']
  ] as const)('%j -> %s', (preferred, expected) => {
    expect(detectLanguage(preferred)).toBe(expected);
  });
});

describe('isLanguage', () => {
  it('accepts only supported codes', () => {
    expect(isLanguage('tr')).toBe(true);
    expect(isLanguage('de')).toBe(false);
    expect(isLanguage(null)).toBe(false);
    expect(isLanguage('toString')).toBe(false);
  });
});

describe('editorPhrases', () => {
  it('translates the find panel for Turkish and leaves English as it is', () => {
    expect(editorPhrases('en')).toEqual({});
    expect(editorPhrases('tr').Find).toBe('Bul');
    expect(editorPhrases('tr')['replace all']).toBe('tümünü değiştir');
  });

  it('keeps the number placeholder in counted phrases', () => {
    for (const [phrase, translation] of Object.entries(editorPhrases('tr'))) {
      expect([phrase, translation.includes('$')]).toEqual([phrase, phrase.includes('$')]);
    }
  });
});
