import {
  DEFAULT_LANGUAGE,
  translate,
  translateCount,
  type Language,
  type MessageKey,
  type MessageParams
} from '$lib/core/i18n';

/** The interface language. Changing it updates every text that used `t`. */
class I18n {
  language = $state<Language>(DEFAULT_LANGUAGE);
}

export const i18n = new I18n();

export function t(key: MessageKey, params?: MessageParams): string {
  return translate(i18n.language, key, params);
}

export function tCount(key: Parameters<typeof translateCount>[1], count: number): string {
  return translateCount(i18n.language, key, count);
}
