import { messages as enMessages } from './en';
import { locale as tr } from './tr';
import { locale as de } from './de';
import { locale as fr } from './fr';
import { locale as es } from './es';
import { locale as it } from './it';
import { locale as ptBR } from './pt-br';
import { locale as ptPT } from './pt-pt';
import { locale as nl } from './nl';
import { locale as ca } from './ca';
import { locale as sv } from './sv';
import { locale as da } from './da';
import { locale as nb } from './nb';
import { locale as fi } from './fi';
import { locale as pl } from './pl';
import { locale as cs } from './cs';
import { locale as sk } from './sk';
import { locale as hu } from './hu';
import { locale as ro } from './ro';
import { locale as bg } from './bg';
import { locale as el } from './el';
import { locale as lt } from './lt';
import { locale as uk } from './uk';
import { locale as ru } from './ru';
import { locale as sr } from './sr';
import { locale as hr } from './hr';
import { locale as ar } from './ar';
import { locale as he } from './he';
import { locale as fa } from './fa';
import { locale as ur } from './ur';
import { locale as hi } from './hi';
import { locale as bn } from './bn';
import { locale as id } from './id';
import { locale as ms } from './ms';
import { locale as vi } from './vi';
import { locale as th } from './th';
import { locale as zhCN } from './zh-cn';
import { locale as zhTW } from './zh-tw';
import { locale as ja } from './ja';
import { locale as ko } from './ko';
import { PHRASE_KEYS, type Locale, type PhraseKey } from './types';

/** CodeMirror's phrases are keyed by their English wording, so English maps each to itself. */
const en: Locale = {
  name: 'English',
  messages: enMessages,
  phrases: Object.fromEntries(PHRASE_KEYS.map((key) => [key, key])) as Record<PhraseKey, string>
};

/** Every language the interface is available in, in the order the picker shows them. */
export const LOCALES = {
  en,
  tr,
  de,
  fr,
  es,
  it,
  'pt-BR': ptBR,
  'pt-PT': ptPT,
  nl,
  ca,
  sv,
  da,
  nb,
  fi,
  pl,
  cs,
  sk,
  hu,
  ro,
  bg,
  el,
  lt,
  uk,
  ru,
  sr,
  hr,
  ar,
  he,
  fa,
  ur,
  hi,
  bn,
  id,
  ms,
  vi,
  th,
  'zh-CN': zhCN,
  'zh-TW': zhTW,
  ja,
  ko
} satisfies Record<string, Locale>;

export type { ExtraPluralKey, Locale, MessageKey, Messages, PhraseKey, PluralKey } from './types';
