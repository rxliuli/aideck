import { detectBrowserLang, type Lang } from '@aideck/shared';

export const LANG_STORAGE_KEY = 'aideck-lang';

export interface LanguageOption {
  code: Lang;
  shortLabel: string;
  nativeLabel: string;
  htmlLang: string;
}

/**
 * Single source of truth for selectable UI languages.
 * Always render `nativeLabel` in its own script so users can find their language
 * regardless of the currently active locale.
 */
export const LANGUAGE_OPTIONS: readonly LanguageOption[] = [
  { code: 'en', shortLabel: 'EN', nativeLabel: 'English', htmlLang: 'en' },
  { code: 'zh', shortLabel: '中', nativeLabel: '简体中文', htmlLang: 'zh-CN' },
  { code: 'jp', shortLabel: '日', nativeLabel: '日本語', htmlLang: 'ja' },
];

export function getLanguageOption(lang: Lang): LanguageOption {
  return LANGUAGE_OPTIONS.find((opt) => opt.code === lang) ?? LANGUAGE_OPTIONS[0]!;
}

export function parseStoredLang(raw: string | null | undefined): Lang | null {
  if (!raw) return null;
  const match = LANGUAGE_OPTIONS.find((opt) => opt.code === raw);
  return match ? match.code : null;
}

export function langToHtmlAttr(lang: Lang): string {
  return getLanguageOption(lang).htmlLang;
}

export function readExplicitStoredLang(
  storage?: Pick<Storage, 'getItem'> | null,
): Lang | null {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
    return parseStoredLang(store?.getItem(LANG_STORAGE_KEY));
  } catch {
    return null;
  }
}

export function readStoredLang(
  storage?: Pick<Storage, 'getItem'> | null,
  fallback: () => Lang = detectBrowserLang,
): Lang {
  return readExplicitStoredLang(storage) ?? fallback();
}

export function persistLang(
  lang: Lang,
  storage?: Pick<Storage, 'setItem'> | null,
): void {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
    store?.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    // Ignore storage errors (e.g. private browsing / restricted context); UI still updates in memory.
  }
}

export function applyHtmlLang(lang: Lang, doc?: Document | null): void {
  const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
  if (!targetDoc?.documentElement) return;
  targetDoc.documentElement.lang = langToHtmlAttr(lang);
}
