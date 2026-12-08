import { useSyncExternalStore } from 'react';

/** Préférence d'apparence, gardée dans le localStorage de l'appareil. */
export type ThemePreference = 'system' | 'light' | 'dark';

export const THEME_KEY = 'ludotheque:theme';
const THEME_COLORS = { light: '#f7f4ef', dark: '#0f0e15' } as const;

export function parsePreference(value: string | null | undefined): ThemePreference {
  return value === 'light' || value === 'dark' ? value : 'system';
}

export function resolveTheme(pref: ThemePreference, systemDark: boolean): 'light' | 'dark' {
  return pref === 'system' ? (systemDark ? 'dark' : 'light') : pref;
}

const listeners = new Set<() => void>();
const media = () => window.matchMedia('(prefers-color-scheme: dark)');

export function getPreference(): ThemePreference {
  try {
    return parsePreference(localStorage.getItem(THEME_KEY));
  } catch {
    return 'system';
  }
}

function currentTheme(): 'light' | 'dark' {
  return resolveTheme(getPreference(), media().matches);
}

/** Pose la classe `dark` sur <html> et la couleur de la barre du navigateur. */
export function applyTheme(): void {
  const theme = currentTheme();
  const root = document.documentElement;
  root.classList.toggle('dark', theme === 'dark');
  root.style.colorScheme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[theme]);
}

export function setPreference(pref: ThemePreference): void {
  try {
    if (pref === 'system') localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, pref);
  } catch {
    // Stockage indisponible : le choix vaut pour la session.
  }
  applyTheme();
  listeners.forEach((l) => l());
}

/** Suit les changements du système (préférence « Système »). */
export function watchSystemTheme(): void {
  media().addEventListener('change', () => {
    applyTheme();
    listeners.forEach((l) => l());
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useThemePreference(): ThemePreference {
  return useSyncExternalStore(subscribe, getPreference);
}

export function useIsDark(): boolean {
  return useSyncExternalStore(subscribe, () => currentTheme() === 'dark');
}
