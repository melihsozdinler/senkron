import { describe, expect, it } from 'vitest';
import {
  detectLanguage,
  editorPhrases,
  isLanguage,
  LANGUAGES,
  textDirection,
  translate,
  translateCount
} from './i18n';

describe('languages', () => {
  it('offers forty, each named once', () => {
    expect(LANGUAGES).toHaveLength(40);
    expect(new Set(LANGUAGES.map((language) => language.name)).size).toBe(40);
    expect(LANGUAGES[0]).toEqual({ code: 'en', name: 'English' });
  });

  it('includes every locale file', () => {
    const files = Object.keys(import.meta.glob('./locales/*.ts'))
      .map((file) => file.slice('./locales/'.length, -'.ts'.length))
      .filter((name) => !['index', 'types'].includes(name) && !name.includes('.test'));
    expect(LANGUAGES.map((language) => language.code.toLowerCase()).sort()).toEqual(files.sort());
  });

  it.each(LANGUAGES.map((language) => language.code))('%s is a code the runtime knows', (code) => {
    expect(Intl.PluralRules.supportedLocalesOf(code)).toEqual([code]);
    expect(Intl.NumberFormat.supportedLocalesOf(code)).toEqual([code]);
  });
});

describe('translate', () => {
  it('returns the message in the given language', () => {
    expect(translate('en', 'toolbar.save')).toBe('Save');
    expect(translate('tr', 'toolbar.save')).toBe('Kaydet');
    expect(translate('de', 'toolbar.save')).toBe('Speichern');
    expect(translate('ja', 'toolbar.save')).toBe('保存');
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

  it('uses the extra plural forms a language has', () => {
    const words = (count: number) => translateCount('ru', 'stats.words', count);
    expect(words(1)).toBe('1 слово');
    expect(words(3)).toBe('3 слова');
    expect(words(5)).toBe('5 слов');
    expect(words(21)).toBe('21 слово');
    expect(
      new Set([0, 1, 2, 3, 11, 100].map((n) => translateCount('ar', 'stats.words', n))).size
    ).toBe(6);
  });

  it.each(LANGUAGES.map((language) => language.code))(
    '%s shows the number for any count',
    (code) => {
      for (const count of [0, 1, 2, 3, 5, 11, 21, 100, 1000000]) {
        const text = translateCount(code, 'status.files', count);
        // Arabic and Hebrew spell out one and two.
      if (count > 2) expect(text).toContain(count.toLocaleString(code));
        expect(text).not.toMatch(/[{}]/);
      }
    }
  );
});

describe('detectLanguage', () => {
  it.each([
    [['tr-TR', 'en-US'], 'tr'],
    [['TR'], 'tr'],
    [['de-DE', 'tr'], 'de'],
    [['en-GB'], 'en'],
    [['xx-XX', 'fr'], 'fr'],
    [['pt'], 'pt-BR'],
    [['pt-br'], 'pt-BR'],
    [['pt-PT'], 'pt-PT'],
    [['pt-AO'], 'pt-PT'],
    [['zh'], 'zh-CN'],
    [['zh-Hans-SG'], 'zh-CN'],
    [['zh-TW'], 'zh-TW'],
    [['zh-HK'], 'zh-TW'],
    [['zh-Hant'], 'zh-TW'],
    [['no'], 'nb'],
    [['nn-NO'], 'nb'],
    [['sw-KE', 'eo'], 'en'],
    [[], 'en']
  ] as const)('%j -> %s', (preferred, expected) => {
    expect(detectLanguage(preferred)).toBe(expected);
  });
});

describe('isLanguage', () => {
  it('accepts only supported codes', () => {
    expect(isLanguage('tr')).toBe(true);
    expect(isLanguage('zh-TW')).toBe(true);
    expect(isLanguage('zh')).toBe(false);
    expect(isLanguage('eo')).toBe(false);
    expect(isLanguage(null)).toBe(false);
    expect(isLanguage('toString')).toBe(false);
  });
});

describe('textDirection', () => {
  it('is right to left for Arabic, Hebrew, Persian and Urdu only', () => {
    const rtl = LANGUAGES.filter(({ code }) => textDirection(code) === 'rtl').map(
      ({ code }) => code
    );
    expect(rtl.sort()).toEqual(['ar', 'fa', 'he', 'ur']);
    expect(textDirection('en')).toBe('ltr');
  });
});

describe('editorPhrases', () => {
  it('translates the find panel and leaves English as it is', () => {
    expect(editorPhrases('en').Find).toBe('Find');
    expect(editorPhrases('tr').Find).toBe('Bul');
    expect(editorPhrases('tr')['replace all']).toBe('tümünü değiştir');
    expect(editorPhrases('de').Find).not.toBe('Find');
  });
});
