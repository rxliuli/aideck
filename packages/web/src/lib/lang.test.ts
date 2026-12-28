import { describe, expect, test } from 'vitest';
import { detectBrowserLang } from '@aideck/shared';
import {
  LANG_STORAGE_KEY,
  LANGUAGE_OPTIONS,
  getLanguageOption,
  langToHtmlAttr,
  parseStoredLang,
  persistLang,
  readExplicitStoredLang,
  readStoredLang,
} from './lang';

describe('language preference persistence & registry', () => {
  test('exposes native labels and short codes for all supported languages', () => {
    expect(LANGUAGE_OPTIONS.map((o) => o.code)).toEqual(['en', 'zh', 'jp']);
    expect(getLanguageOption('zh').nativeLabel).toBe('简体中文');
    expect(getLanguageOption('en').nativeLabel).toBe('English');
    expect(getLanguageOption('jp').nativeLabel).toBe('日本語');
  });

  test('parses valid stored language codes and rejects unknown values', () => {
    expect(parseStoredLang('zh')).toBe('zh');
    expect(parseStoredLang('en')).toBe('en');
    expect(parseStoredLang('jp')).toBe('jp');
    expect(parseStoredLang('fr')).toBeNull();
    expect(parseStoredLang(null)).toBeNull();
  });

  test('maps internal lang codes to BCP-47 html lang attributes', () => {
    expect(langToHtmlAttr('zh')).toBe('zh-CN');
    expect(langToHtmlAttr('en')).toBe('en');
    expect(langToHtmlAttr('jp')).toBe('ja');
  });

  test('reads persisted language and falls back cleanly when unset or invalid', () => {
    const map = new Map<string, string>();
    const store = {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => {
        map.set(k, v);
      },
    };

    expect(readStoredLang(store, () => 'en')).toBe('en');
    persistLang('zh', store);
    expect(map.get(LANG_STORAGE_KEY)).toBe('zh');
    expect(readStoredLang(store, () => 'en')).toBe('zh');

    map.set(LANG_STORAGE_KEY, 'invalid');
    expect(readStoredLang(store, () => 'jp')).toBe('jp');
  });

  test('handles throwing storage gracefully', () => {
    const brokenStore = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };

    expect(readStoredLang(brokenStore, () => 'zh')).toBe('zh');
    expect(readExplicitStoredLang(brokenStore)).toBeNull();
    expect(() => persistLang('jp', brokenStore)).not.toThrow();
  });

  test('detectBrowserLang honors navigator.languages order and falls back to en', () => {
    expect(detectBrowserLang({ languages: ['zh-CN', 'en-US'], language: 'en-US' })).toBe('zh');
    expect(detectBrowserLang({ languages: ['fr-FR', 'ja-JP'], language: 'fr-FR' })).toBe('jp');
    expect(detectBrowserLang({ languages: ['de-DE', 'fr-FR'], language: 'de-DE' })).toBe('en');
    expect(detectBrowserLang(null)).toBe('en');
  });
});
