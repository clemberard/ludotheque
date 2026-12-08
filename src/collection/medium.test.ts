import { describe, expect, it } from 'vitest';
import { demoDataset } from '../data/demoData';
import { gameSchema, type Game } from '../data/schema';
import { parseDataset } from '../data/validate';
import { buildGame, emptyGameForm, gameToForm, type GameFormValues } from './games';
import { defaultFilters, filterGames, filtersFromParams, filtersToParams, playSummaries, type LibraryFilters } from './library';
import { criteriaFromParams, criteriaToParams, defaultCriteria, eligibleGames } from './pick';
import { filterByMedium, isLendable, mediumOf, platformSuggestions, platformsOf } from './medium';
import { mostPlayed } from '../stats/games';
import { gamesCsv } from '../data/csv';

const NOW = '2026-12-01T10:00:00.000Z';
const data = demoDataset();
const byId = new Map(data.games.map((g) => [g.id, g]));
const ctx = { id: 'g-new', now: NOW, games: data.games };
const form = (patch: Partial<GameFormValues>): GameFormValues => ({ ...emptyGameForm(), ...patch });
const ok = (r: ReturnType<typeof buildGame>): Game => {
  if ('errors' in r) throw new Error(JSON.stringify(r.errors));
  return r.game;
};

describe('schéma', () => {
  it('les données de démo, jeux vidéo compris, sont valides', () => {
    expect(() => parseDataset(demoDataset())).not.toThrow();
  });

  it('un jeu sans support reste un jeu de société, sans plateforme', () => {
    const base = { id: 'x', name: 'X', kind: 'base', status: 'owned', createdAt: NOW, updatedAt: NOW } as const;
    expect(gameSchema.safeParse(base).success).toBe(true);
    expect(gameSchema.safeParse({ ...base, platform: 'Switch' }).success).toBe(false);
    expect(gameSchema.safeParse({ ...base, medium: 'video', platform: 'Switch', format: 'digital' }).success).toBe(true);
  });
});

describe('formulaire', () => {
  it('enregistre la plateforme et le format d’un jeu vidéo', () => {
    const g = ok(buildGame(form({ name: 'Smash Bros', medium: 'video', platform: ' Switch ', format: 'physical' }), ctx));
    expect(g).toMatchObject({ medium: 'video', platform: 'Switch', format: 'physical' });
    expect(gameToForm(g)).toMatchObject({ medium: 'video', platform: 'Switch', format: 'physical' });
  });

  it('oublie plateforme et format quand on repasse en jeu de société', () => {
    const g = ok(buildGame(form({ name: 'Catan', medium: 'board', platform: 'Switch', format: 'digital' }), ctx));
    expect(g).not.toHaveProperty('medium');
    expect(g).not.toHaveProperty('platform');
    expect(g).not.toHaveProperty('format');
  });

  it('un DLC suit le support de son jeu de base, sans plateforme propre', () => {
    const g = ok(buildGame(form({ name: 'Pass', kind: 'expansion', baseGameId: 'g-mk8', platform: 'PC', format: 'digital' }), ctx));
    expect(g).toMatchObject({ medium: 'video', format: 'digital' });
    expect(g).not.toHaveProperty('platform');
  });

  it('un jeu dématérialisé perd son prêt', () => {
    const existing = { ...byId.get('g-mk8')!, loan: { to: 'Thomas', since: '2026-11-01' } };
    const g = ok(buildGame({ ...gameToForm(existing), format: 'digital' }, { ...ctx, id: existing.id, existing }));
    expect(g.loan).toBeUndefined();
    expect(isLendable(g)).toBe(false);
  });
});

describe('ludothèque', () => {
  const summaries = playSummaries(data.plays);
  const names = (f: Partial<LibraryFilters>) => filterGames(data.games, summaries, { ...defaultFilters, ...f }).map((g) => g.name);

  it('filtre par support et par plateforme', () => {
    expect(names({ medium: 'video', status: 'owned' })).toEqual(['It Takes Two', 'Mario Kart 8 Deluxe', 'Overcooked! 2', 'Super Mario Party Jamboree']);
    expect(names({ medium: 'video', platform: 'PS5' })).toEqual(['It Takes Two']);
    expect(names({ medium: 'board' })).not.toContain('Mario Kart 8 Deluxe');
    expect(names({})).toContain('Mario Kart 8 Deluxe');
  });

  it('la recherche trouve la plateforme', () => {
    expect(names({ q: 'ps5' })).toEqual(['It Takes Two']);
  });

  it('support et plateforme passent dans l’URL', () => {
    const f: LibraryFilters = { ...defaultFilters, medium: 'video', platform: 'Switch' };
    expect(filtersToParams(f).toString()).toBe('type=video&plateforme=Switch');
    expect(filtersFromParams(filtersToParams(f))).toEqual(f);
    // Une plateforme sans « jeux vidéo » n'a pas de sens : elle n'est pas gardée.
    expect(filtersToParams({ ...defaultFilters, platform: 'Switch' }).toString()).toBe('');
  });

  it('plateformes connues et suggestions', () => {
    expect(platformsOf(data.games)).toEqual(['PS5', 'Switch']);
    expect(platformSuggestions(data.games).slice(0, 3)).toEqual(['PS5', 'Switch', 'Switch 2']);
  });
});

describe('« On joue à quoi ? »', () => {
  it('tire parmi un seul support si on le demande', () => {
    const ids = (medium: 'all' | 'board' | 'video') => eligibleGames(data.games, { ...defaultCriteria, medium, players: 2 }).map((c) => c.game.id);
    expect(ids('video').sort()).toEqual(['g-ittakestwo', 'g-jamboree', 'g-mk8', 'g-overcooked']);
    expect(ids('board')).not.toContain('g-mk8');
    expect(ids('all')).toEqual(expect.arrayContaining(['g-mk8', 'g-azul']));
  });

  it('garde le support dans l’URL', () => {
    const c = { ...defaultCriteria, medium: 'board' as const };
    expect(criteriaToParams(c).toString()).toBe('type=societe');
    expect(criteriaFromParams(criteriaToParams(c))).toEqual(c);
  });
});

describe('statistiques', () => {
  it('une extension suit son jeu de base', () => {
    expect(mediumOf(byId.get('g-mk8-pass')!, byId)).toBe('video');
    expect(mediumOf(byId.get('g-7wd-pantheon')!, byId)).toBe('board');
  });

  it('sépare jeux et parties par support', () => {
    const video = filterByMedium(data.games, data.plays, 'video');
    const board = filterByMedium(data.games, data.plays, 'board');
    expect(video.plays.length + board.plays.length).toBe(data.plays.length);
    expect(video.games.map((g) => g.id)).toContain('g-mk8-pass');
    expect(mostPlayed(video.plays, video.games).map((x) => [x.game.name, x.count])).toEqual([
      ['Mario Kart 8 Deluxe', 3],
      ['Overcooked! 2', 2],
      ['Super Mario Party Jamboree', 1],
    ]);
    expect(filterByMedium(data.games, data.plays, 'all')).toEqual({ games: data.games, plays: data.plays });
  });
});

describe('export CSV', () => {
  it('ajoute support, plateforme et format', () => {
    const rows = gamesCsv(data.games).split('\r\n');
    expect(rows[0]).toContain('Statut;Support;Plateforme;Format');
    expect(rows.find((r) => r.startsWith('Mario Kart 8 Deluxe;jeu'))).toContain('jeu vidéo;Switch;physique');
    expect(rows.find((r) => r.startsWith('Mario Kart 8 Deluxe – Pass'))).toContain('jeu vidéo;Switch;dématérialisé');
    expect(rows.find((r) => r.startsWith('Azul;'))).toContain('jeu de société;;');
  });
});
