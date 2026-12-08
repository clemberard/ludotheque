import { describe, expect, it } from 'vitest';
import { demoDataset } from '../data/demoData';
import {
  defaultFilters,
  filterGames,
  filtersFromParams,
  filtersToParams,
  playSummaries,
  type LibraryFilters,
} from './library';
import { distinctValues, normalize } from '../lib/text';
import { formatDuration, formatPlayers } from '../lib/format';
import { filterByMedium } from './medium';

// Les jeux de société de la démo (les jeux vidéo ont leurs propres tests).
const demo = demoDataset();
const data = filterByMedium(demo.games, demo.plays, 'board');
const summaries = playSummaries(data.plays);
const names = (f: Partial<LibraryFilters>) => filterGames(data.games, summaries, { ...defaultFilters, ...f }).map((g) => g.name);

describe('playSummaries', () => {
  it('compte les parties par jeu et par extension, avec la dernière date', () => {
    expect(summaries.get('g-azul')).toEqual({ playCount: 2, lastPlayed: '2026-11-29' });
    expect(summaries.get('g-7wd-pantheon')).toEqual({ playCount: 1, lastPlayed: '2026-10-03' });
    expect(summaries.get('g-terraforming')).toBeUndefined();
  });
});

describe('filterGames', () => {
  it('par défaut : jeux de base possédés, sans extensions ni wishlist, triés par nom', () => {
    expect(names({})).toEqual(['7 Wonders Duel', 'Azul', 'Codenames', 'Golf (jeu de cartes)', 'Pandémie', 'Terraforming Mars']);
  });

  it('recherche sans accents, dans l’éditeur, les tags et les extensions', () => {
    expect(names({ q: 'pandemie' })).toEqual(['Pandémie']);
    expect(names({ q: 'iello' })).toEqual(['Codenames']);
    expect(names({ q: 'coopératif' })).toEqual(['Pandémie']);
    expect(names({ q: 'pantheon' })).toEqual(['7 Wonders Duel']);
  });

  it('« jouable à N » exclut les jeux sans nombre de joueurs connu', () => {
    expect(names({ players: 2 })).toEqual(['7 Wonders Duel', 'Azul', 'Golf (jeu de cartes)', 'Pandémie', 'Terraforming Mars']);
    expect(names({ players: 6 })).toEqual(['Codenames', 'Golf (jeu de cartes)']);
  });

  it('durée max, jamais joué, prêté', () => {
    expect(names({ maxDuration: 30 })).toEqual(['7 Wonders Duel', 'Codenames', 'Golf (jeu de cartes)']);
    expect(names({ neverPlayed: true })).toEqual(['Terraforming Mars']);
    expect(names({ lent: true })).toEqual(['Codenames']);
  });

  it('statut', () => {
    expect(names({ status: 'wishlist' })).toEqual(['Ark Nova', 'Cascadia']);
    expect(names({ status: 'all' })).toHaveLength(8);
  });

  it('tris : nb de parties, dernière partie, date d’achat (valeurs absentes à la fin)', () => {
    expect(names({ sort: 'playCount' }).slice(0, 2)).toEqual(['Azul', '7 Wonders Duel']);
    expect(names({ sort: 'lastPlayed' })).toEqual([
      'Azul',
      'Golf (jeu de cartes)',
      'Codenames',
      'Pandémie',
      '7 Wonders Duel',
      'Terraforming Mars',
    ]);
    expect(names({ sort: 'purchaseDate' })).toEqual([
      'Terraforming Mars',
      'Azul',
      '7 Wonders Duel',
      'Codenames',
      'Pandémie',
      'Golf (jeu de cartes)',
    ]);
  });
});

describe('filtres ↔ URL', () => {
  it('fait l’aller-retour et ignore les valeurs invalides', () => {
    const f: LibraryFilters = { q: 'azul', status: 'all', medium: 'all', players: 3, maxDuration: 60, neverPlayed: true, lent: false, sort: 'playCount' };
    expect(filtersFromParams(filtersToParams(f))).toEqual(f);
    expect(filtersToParams(defaultFilters).toString()).toBe('');
    expect(filtersFromParams(new URLSearchParams('statut=nimporte&joueurs=-2&tri=x'))).toEqual(defaultFilters);
  });
});

describe('texte et formats', () => {
  it('normalise et dédoublonne', () => {
    expect(normalize('  Pandémie ')).toBe('pandemie');
    expect(distinctValues(['Iello', 'iello', undefined, ' Asmodée ', 'asmodee'])).toEqual(['Asmodée', 'Iello']);
  });

  it('formate durées et joueurs', () => {
    expect(formatDuration(45)).toBe('45 min');
    expect(formatDuration(90)).toBe('1 h 30');
    expect(formatDuration(120)).toBe('2 h');
    expect(formatPlayers({ minPlayers: 2, maxPlayers: 4 })).toBe('2 à 4 joueurs');
    expect(formatPlayers({ minPlayers: 2, maxPlayers: 2 })).toBe('2 joueurs');
    expect(formatPlayers({})).toBe('—');
  });
});
