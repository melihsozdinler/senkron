/**
 * Interface text in every supported language. English is the reference:
 * its keys define what the other languages must provide.
 */

const en = {
  'toolbar.toggleSidebar': 'Toggle sidebar',
  'toolbar.new': 'New',
  'toolbar.newTip': 'New document',
  'toolbar.openFile': 'Open File',
  'toolbar.openFileTip': 'Open file',
  'toolbar.openFolder': 'Open Folder',
  'toolbar.openFolderTip': 'Open folder',
  'toolbar.save': 'Save',
  'title.notSaved': 'Not saved yet',
  'mode.label': 'Editor mode',
  'mode.preview': 'Preview',
  'mode.previewTip': 'Live preview',
  'mode.source': 'Source',
  'mode.sourceTip': 'Markdown source',
  'error.dismiss': 'Dismiss error',
  'sidebar.label': 'Files',
  'sidebar.empty': 'Open a folder to browse its Markdown files.',
  'sidebar.noFiles': 'No Markdown files in this folder.',
  'sidebar.filter': 'Filter files',
  'sidebar.noMatch': 'No files match “{query}”.',
  'status.saved': 'Saved',
  'status.unsaved': 'Unsaved changes',
  'status.mixed': 'Mixed line endings',
  'status.mixedTip': 'Saving will convert every line ending to one style',
  'status.noDocument': 'No document',
  'status.files.one': '{count} Markdown file',
  'status.files.other': '{count} Markdown files',
  'stats.words.one': '{count} word',
  'stats.words.other': '{count} words',
  'stats.characters.one': '{count} character',
  'stats.characters.other': '{count} characters',
  'welcome.tagline': 'Open a Markdown file or start a new one.',
  'welcome.blank': 'Blank document',
  'welcome.openFile': 'Open a file',
  'welcome.openFolder': 'Open a folder',
  'welcome.recent': 'Recent folders',
  'export.button': 'Export',
  'export.busy': 'Exporting…',
  'export.html': 'HTML file…',
  'export.htmlHint': 'One self-contained file',
  'export.pdf': 'PDF or print…',
  'export.pdfHint': 'Through the print dialog',
  'export.text': 'Plain text…',
  'export.textHint': 'Without any markup',
  'export.copy': 'Copy as rich text',
  'export.copyHint': 'For email or a word processor',
  'export.saved': 'Exported {name}',
  'export.copied': 'Copied as rich text',
  'confirm.discard': 'You have unsaved changes. Discard them?',
  'preview.imageMissing': 'Image not found',
  'preview.imageMissingNamed': 'Image not found: {alt}',
  'preview.diagram': 'Diagram',
  'preview.diagramLoading': 'Rendering diagram…',
  'preview.diagramError': 'Diagram error: {message}',
  'preview.taskDone': 'Task done',
  'language.label': 'Language',
  'sidebar.tabFiles': 'Files',
  'sidebar.tabOutline': 'Outline',
  'sidebar.tabSearch': 'Search',
  'outline.empty': 'No headings in this document.',
  'outline.noDocument': 'Open a document to see its outline.',
  'search.placeholder': 'Search in folder',
  'search.noFolder': 'Open a folder to search it.',
  'search.noResults': 'No results for “{query}”.',
  'search.summary.one': '{count} match',
  'search.summary.other': '{count} matches',
  'quickOpen.label': 'Go to file',
  'quickOpen.placeholder': 'Go to file…',
  'quickOpen.noFolder': 'Open a folder first.',
  'quickOpen.noMatch': 'No matching files.',
  'view.button': 'View',
  'view.autoSave': 'Auto-save',
  'view.autoSaveHint': 'Save shortly after each change',
  'view.focus': 'Focus mode',
  'view.focusHint': 'Dim everything but the current line',
  'view.typewriter': 'Typewriter mode',
  'view.typewriterHint': 'Keep the current line centred',
  'image.needsSave': 'Save the document before adding images.'
} as const;

export type MessageKey = keyof typeof en;
type Messages = Record<MessageKey, string>;

const tr: Messages = {
  'toolbar.toggleSidebar': 'Kenar çubuğunu aç/kapat',
  'toolbar.new': 'Yeni',
  'toolbar.newTip': 'Yeni belge',
  'toolbar.openFile': 'Dosya Aç',
  'toolbar.openFileTip': 'Dosya aç',
  'toolbar.openFolder': 'Klasör Aç',
  'toolbar.openFolderTip': 'Klasör aç',
  'toolbar.save': 'Kaydet',
  'title.notSaved': 'Henüz kaydedilmedi',
  'mode.label': 'Düzenleyici modu',
  'mode.preview': 'Önizleme',
  'mode.previewTip': 'Canlı önizleme',
  'mode.source': 'Kaynak',
  'mode.sourceTip': 'Markdown kaynağı',
  'error.dismiss': 'Hatayı kapat',
  'sidebar.label': 'Dosyalar',
  'sidebar.empty': 'Markdown dosyalarına göz atmak için bir klasör açın.',
  'sidebar.noFiles': 'Bu klasörde Markdown dosyası yok.',
  'sidebar.filter': 'Dosyaları filtrele',
  'sidebar.noMatch': '“{query}” ile eşleşen dosya yok.',
  'status.saved': 'Kaydedildi',
  'status.unsaved': 'Kaydedilmemiş değişiklikler',
  'status.mixed': 'Karışık satır sonları',
  'status.mixedTip': 'Kaydedince tüm satır sonları tek biçime dönüştürülür',
  'status.noDocument': 'Belge yok',
  'status.files.one': '{count} Markdown dosyası',
  'status.files.other': '{count} Markdown dosyası',
  'stats.words.one': '{count} kelime',
  'stats.words.other': '{count} kelime',
  'stats.characters.one': '{count} karakter',
  'stats.characters.other': '{count} karakter',
  'welcome.tagline': 'Bir Markdown dosyası açın ya da yeni bir belgeye başlayın.',
  'welcome.blank': 'Boş belge',
  'welcome.openFile': 'Dosya aç',
  'welcome.openFolder': 'Klasör aç',
  'welcome.recent': 'Son klasörler',
  'export.button': 'Dışa aktar',
  'export.busy': 'Dışa aktarılıyor…',
  'export.html': 'HTML dosyası…',
  'export.htmlHint': 'Kendi kendine yeten tek dosya',
  'export.pdf': 'PDF veya yazdır…',
  'export.pdfHint': 'Yazdırma penceresi üzerinden',
  'export.text': 'Düz metin…',
  'export.textHint': 'Hiçbir biçimlendirme olmadan',
  'export.copy': 'Zengin metin olarak kopyala',
  'export.copyHint': 'E-posta veya kelime işlemci için',
  'export.saved': '{name} dışa aktarıldı',
  'export.copied': 'Zengin metin olarak kopyalandı',
  'confirm.discard': 'Kaydedilmemiş değişiklikleriniz var. Vazgeçilsin mi?',
  'preview.imageMissing': 'Görsel bulunamadı',
  'preview.imageMissingNamed': 'Görsel bulunamadı: {alt}',
  'preview.diagram': 'Diyagram',
  'preview.diagramLoading': 'Diyagram çiziliyor…',
  'preview.diagramError': 'Diyagram hatası: {message}',
  'preview.taskDone': 'Görev tamamlandı',
  'language.label': 'Dil',
  'sidebar.tabFiles': 'Dosyalar',
  'sidebar.tabOutline': 'Ana hatlar',
  'sidebar.tabSearch': 'Ara',
  'outline.empty': 'Bu belgede başlık yok.',
  'outline.noDocument': 'Ana hatları görmek için bir belge açın.',
  'search.placeholder': 'Klasörde ara',
  'search.noFolder': 'Aramak için bir klasör açın.',
  'search.noResults': '“{query}” için sonuç yok.',
  'search.summary.one': '{count} eşleşme',
  'search.summary.other': '{count} eşleşme',
  'quickOpen.label': 'Dosyaya git',
  'quickOpen.placeholder': 'Dosyaya git…',
  'quickOpen.noFolder': 'Önce bir klasör açın.',
  'quickOpen.noMatch': 'Eşleşen dosya yok.',
  'view.button': 'Görünüm',
  'view.autoSave': 'Otomatik kaydet',
  'view.autoSaveHint': 'Her değişiklikten kısa süre sonra kaydeder',
  'view.focus': 'Odak modu',
  'view.focusHint': 'Geçerli satır dışındakileri soluklaştırır',
  'view.typewriter': 'Daktilo modu',
  'view.typewriterHint': 'Geçerli satırı ortada tutar',
  'image.needsSave': 'Görsel eklemeden önce belgeyi kaydedin.'
};

export const MESSAGES = { en, tr } satisfies Record<string, Messages>;

export type Language = keyof typeof MESSAGES;

/** Languages in the order the picker shows them, each named in itself. */
export const LANGUAGES: { code: Language; name: string }[] = [
  { code: 'en', name: 'English' },
  { code: 'tr', name: 'Türkçe' }
];

export const DEFAULT_LANGUAGE: Language = 'en';

export function isLanguage(value: unknown): value is Language {
  return typeof value === 'string' && Object.hasOwn(MESSAGES, value);
}

/** Picks the first supported language from the system's preferences. */
export function detectLanguage(preferred: readonly string[]): Language {
  for (const tag of preferred) {
    const code = tag.toLowerCase().split('-')[0];
    if (isLanguage(code)) return code;
  }
  return DEFAULT_LANGUAGE;
}

export type MessageParams = Record<string, string | number>;

export function translate(language: Language, key: MessageKey, params: MessageParams = {}): string {
  return MESSAGES[language][key].replace(/\{(\w+)\}/g, (placeholder, name: string) =>
    name in params ? String(params[name]) : placeholder
  );
}

type PluralKey<K extends string = MessageKey> = K extends `${infer Base}.one` ? Base : never;

/** Translates `${key}.one` or `${key}.other` for `count`, with the number formatted for the language. */
export function translateCount(language: Language, key: PluralKey, count: number): string {
  const form = new Intl.PluralRules(language).select(count) === 'one' ? 'one' : 'other';
  return translate(language, `${key}.${form}`, { count: count.toLocaleString(language) });
}

/**
 * Translations for the text CodeMirror shows itself (the find panel). Its
 * phrases are keyed by their English wording.
 */
const EDITOR_PHRASES: Record<Language, Record<string, string>> = {
  en: {},
  tr: {
    Find: 'Bul',
    Replace: 'Değiştir',
    next: 'sonraki',
    previous: 'önceki',
    all: 'tümü',
    'match case': 'büyük/küçük harf',
    regexp: 'düzenli ifade',
    'by word': 'tam kelime',
    replace: 'değiştir',
    'replace all': 'tümünü değiştir',
    close: 'kapat',
    'current match': 'geçerli eşleşme',
    'on line': 'satır',
    'replaced $ matches': '$ eşleşme değiştirildi',
    'replaced match on line $': '$. satırdaki eşleşme değiştirildi',
    'Go to line': 'Satıra git',
    go: 'git'
  }
};

export function editorPhrases(language: Language): Record<string, string> {
  return EDITOR_PHRASES[language];
}
