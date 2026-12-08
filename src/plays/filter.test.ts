import { describe, expect, it } from 'vitest';
import { demoDataset } from '../data/demoData';
import type { Play } from '../data/schema';
import { activeFilterCount, emptyPlayFilters, filterPlays, hasFilters, playFiltersFromParams, playFiltersToParams } from './filter';

const { games, players } = demoDataset();
const T = '2026-01-01T00:00:00.000Z';
const play = (id: string, extra: Partial<Play>): Play => ({
  id,
  gameId: 'g-azul',
  date: '2026-03-01',
  mode: 'competitive',
  participants: [{ playerId: 'p-moi' }],
  createdAt: T,
  updatedAt: T,
  ...extra,
});

const plays = [
  play('a', { date: '2026-01-10', location: 'Maison', participants: [{ playerId: 'p-moi' }, { playerId: 'p-julie' }] }),
  play('b', { date: '2026-02-10', gameId: 'g-7wd-pantheon', location: 'Café Ludique', notes: 'Revanche !' }),
  play('c', { date: '2026-03-10', gameId: 'g-pandemic', mode: 'coop', coopResult: 'win', location: 'maison' }),
  play('d', { date: '2026-04-10', gameId: 'g-7wd', expansionIds: ['g-7wd-pantheon'], participants: [{ playerId: 'p-thomas' }] }),
];
const ids = (list: Play[]) => list.map((p) => p.id);
const run = (f: Partial<typeof emptyPlayFilters>) => ids(filterPlays(plays, { ...emptyPlayFilters, ...f }, games, players));

describe('filterPlays', () => {
  it('sans filtre, garde tout dans l’ordre', () => {
    expect(run({})).toEqual(['a', 'b', 'c', 'd']);
  });

  it('filtre par joueur présent', () => {
    expect(run({ player: 'p-julie' })).toEqual(['a']);
    expect(run({ player: 'p-thomas' })).toEqual(['d']);
  });

  it('filtre par jeu de base, extensions comprises', () => {
    expect(run({ game: 'g-7wd' })).toEqual(['b', 'd']);
  });

  it('filtre par lieu sans tenir compte de la casse', () => {
    expect(run({ location: 'Maison' })).toEqual(['a', 'c']);
  });

  it('filtre par mode et par dates (bornes incluses)', () => {
    expect(run({ mode: 'coop' })).toEqual(['c']);
    expect(run({ from: '2026-02-10', to: '2026-03-10' })).toEqual(['b', 'c']);
  });

  it('cherche dans les noms de jeux, extensions, joueurs, lieux et notes, sans accents', () => {
    expect(run({ q: 'pantheon' })).toEqual(['b', 'd']);
    expect(run({ q: 'revanche' })).toEqual(['b']);
    expect(run({ q: 'julie' })).toEqual(['a']);
    expect(run({ q: 'cafe' })).toEqual(['b']);
  });

  it('combine les filtres', () => {
    expect(run({ location: 'maison', mode: 'competitive' })).toEqual(['a']);
  });
});

describe('filtres ↔ URL', () => {
  it('fait l’aller-retour et garde les autres paramètres', () => {
    const filters = { q: 'azul', player: 'p-moi', game: 'g-azul', location: 'Maison', mode: 'teams' as const, from: '2026-01-01', to: '2026-12-31' };
    const params = playFiltersToParams(filters, new URLSearchParams('vue=liste'));
    expect(params.get('vue')).toBe('liste');
    expect(playFiltersFromParams(params)).toEqual(filters);
  });

  it('ignore les valeurs invalides', () => {
    const f = playFiltersFromParams(new URLSearchParams('mode=nimporte&du=hier&au=2026-13'));
    expect(f).toEqual({ q: '', player: undefined, game: undefined, location: undefined, mode: undefined, from: undefined, to: undefined });
  });

  it('supprime les paramètres vidés', () => {
    const params = playFiltersToParams(emptyPlayFilters, new URLSearchParams('q=x&joueur=p&vue=calendrier'));
    expect(params.toString()).toBe('vue=calendrier');
  });

  it('compte les filtres actifs', () => {
    expect(activeFilterCount({ q: 'x', player: 'p', mode: 'coop' })).toBe(2);
    expect(hasFilters({ q: '  ' })).toBe(false);
    expect(hasFilters({ q: 'x' })).toBe(true);
  });
});
