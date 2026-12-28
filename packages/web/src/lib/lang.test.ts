import { describe, expect, test } from 'bun:test';
import {
  LANG_STORAGE_KEY,
  LANGUAGE_OPTIONS,
  getLanguageOption,
  langToHtmlAttr,
  parseStoredLang,
  persistLang,
  readStoredLang,
} from './lang';

describe('language preference persistence & registry', () => {
  test('exposes native labels and short codes for all supported languages', () => {
    expect(LANGUAGE_OPTIONS.map((o) => o.code)).toEqual(['zh', 'en', 'jp']);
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
    expect(() => persistLang('jp', brokenStore)).not.toThrow();
  });
});
