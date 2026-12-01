import { afterEach, describe, expect, it, vi } from 'vitest';
import { addDays, formatDate, parseISODate, todayISO, toISODate } from './dates';
import { hueFromString, initials } from './thumb';

describe('dates', () => {
  afterEach(() => vi.useRealTimers());

  it('todayISO utilise la date locale, pas UTC', () => {
    vi.useFakeTimers();
    // Juste après minuit heure locale : en France, toISOString() donnerait encore la veille (UTC).
    vi.setSystemTime(new Date(2026, 11, 1, 0, 30));
    expect(todayISO()).toBe('2026-12-01');
  });

  it('parseISODate / toISODate font l’aller-retour', () => {
    expect(toISODate(parseISODate('2026-02-28'))).toBe('2026-02-28');
  });

  it('addDays gère les fins de mois et d’année', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
  });

  it('formate en français', () => {
    expect(formatDate('2026-12-01')).toBe('1 décembre 2026');
  });

  it('rejette une date invalide', () => {
    expect(() => parseISODate('pas une date')).toThrow();
  });
});

describe('thumb', () => {
  it('calcule les initiales', () => {
    expect(initials('7 Wonders Duel')).toBe('7W');
    expect(initials('Azul')).toBe('AZ');
    expect(initials('Élevage de dragons')).toBe('ÉD');
    expect(initials('')).toBe('?');
  });

  it('donne une teinte stable', () => {
    expect(hueFromString('Azul')).toBe(hueFromString('azul'));
    expect(hueFromString('Azul')).toBeGreaterThanOrEqual(0);
    expect(hueFromString('Azul')).toBeLessThan(360);
  });
});
