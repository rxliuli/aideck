import { describe, expect, test } from 'bun:test';
import {
  THEME_STORAGE_KEY,
  parseThemePreference,
  persistThemePreference,
  readStoredThemePreference,
  themePreferenceToMetaContent,
} from './theme';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
    removeItem(key: string) {
      map.delete(key);
    },
  };
}

describe('theme preference helpers', () => {
  test('defaults invalid or missing values to auto', () => {
    expect(parseThemePreference(null)).toBe('auto');
    expect(parseThemePreference(undefined)).toBe('auto');
    expect(parseThemePreference('sepia')).toBe('auto');
    expect(parseThemePreference('light')).toBe('light');
    expect(parseThemePreference('dark')).toBe('dark');
  });

  test('maps preferences to color-scheme meta content', () => {
    expect(themePreferenceToMetaContent('auto')).toBe('light dark');
    expect(themePreferenceToMetaContent('light')).toBe('light');
    expect(themePreferenceToMetaContent('dark')).toBe('dark');
  });

  test('persists explicit overrides and removes storage key on auto', () => {
    const store = createMemoryStorage();
    expect(readStoredThemePreference(store)).toBe('auto');

    persistThemePreference('dark', store);
    expect(store.getItem(THEME_STORAGE_KEY)).toBe('dark');
    expect(readStoredThemePreference(store)).toBe('dark');

    persistThemePreference('light', store);
    expect(store.getItem(THEME_STORAGE_KEY)).toBe('light');
    expect(readStoredThemePreference(store)).toBe('light');

    persistThemePreference('auto', store);
    expect(store.getItem(THEME_STORAGE_KEY)).toBeNull();
    expect(readStoredThemePreference(store)).toBe('auto');
  });

  test('handles throwing storage gracefully', () => {
    const throwingStore = {
      getItem() {
        throw new Error('blocked');
      },
      setItem() {
        throw new Error('blocked');
      },
      removeItem() {
        throw new Error('blocked');
      },
    };
    expect(readStoredThemePreference(throwingStore)).toBe('auto');
    expect(() => persistThemePreference('dark', throwingStore)).not.toThrow();
  });
});
