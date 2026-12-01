import { describe, expect, it } from 'vitest';
import { parsePreference, resolveTheme } from './lib/theme';
import { swSource } from '../build/serviceWorker';

describe('thème', () => {
  it('lit la préférence stockée, « système » par défaut', () => {
    expect(parsePreference('dark')).toBe('dark');
    expect(parsePreference('light')).toBe('light');
    expect(parsePreference(null)).toBe('system');
    expect(parsePreference('n’importe quoi')).toBe('system');
  });

  it('résout « système » selon l’appareil, sinon le choix explicite', () => {
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
  });
});

describe('service worker', () => {
  const src = swSource('abc123', ['./', './index.html', './assets/index-x.js']);

  it('versionne le cache et liste les fichiers à précharger', () => {
    expect(src).toContain("const CACHE = 'ludotheque-abc123';");
    expect(src).toContain('["./","./index.html","./assets/index-x.js"]');
  });

  it('est du JavaScript valide', () => {
    expect(() => new Function(src)).not.toThrow();
  });

  it('ne s’occupe que des GET de son propre site (pas de GitHub)', () => {
    expect(src).toContain("req.method !== 'GET'");
    expect(src).toContain('url.origin !== self.location.origin');
  });
});
