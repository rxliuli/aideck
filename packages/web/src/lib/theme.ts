export type ThemePreference = 'auto' | 'light' | 'dark';

export const THEME_STORAGE_KEY = 'aideck-color-scheme';

export function parseThemePreference(raw: string | null | undefined): ThemePreference {
  if (raw === 'light' || raw === 'dark') return raw;
  return 'auto';
}

export function themePreferenceToMetaContent(pref: ThemePreference): 'light dark' | 'light' | 'dark' {
  if (pref === 'light' || pref === 'dark') return pref;
  return 'light dark';
}

export function readStoredThemePreference(
  storage?: Pick<Storage, 'getItem'> | null,
): ThemePreference {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
    return parseThemePreference(store?.getItem(THEME_STORAGE_KEY));
  } catch {
    return 'auto';
  }
}

export function persistThemePreference(
  pref: ThemePreference,
  storage?: Pick<Storage, 'setItem' | 'removeItem'> | null,
): void {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
    if (!store) return;
    if (pref === 'auto') {
      store.removeItem(THEME_STORAGE_KEY);
    } else {
      store.setItem(THEME_STORAGE_KEY, pref);
    }
  } catch {
    // Ignore storage errors (e.g. privacy mode / blocked storage); UI still updates in memory.
  }
}

export function applyThemePreference(pref: ThemePreference, doc?: Document | null): void {
  const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
  if (!targetDoc) return;
  let meta = targetDoc.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (!meta) {
    meta = targetDoc.createElement('meta');
    meta.name = 'color-scheme';
    targetDoc.head.appendChild(meta);
  }
  meta.content = themePreferenceToMetaContent(pref);
}
