import { describe, expect, it } from 'vitest';
import type { Game } from '../data/schema';
import {
  criteriaFromParams,
  criteriaToParams,
  defaultCriteria,
  eligibleGames,
  pickReason,
  pickWeight,
  weightedPick,
  type PickCriteria,
} from './pick';
import type { GamePlaySummary } from './library';

const T = '2026-01-01T00:00:00.000Z';
const game = (g: Partial<Game> & Pick<Game, 'id'>): Game => ({ name: g.id, kind: 'base', status: 'owned', createdAt: T, updatedAt: T, ...g });

const games: Game[] = [
  game({ id: 'duo', minPlayers: 2, maxPlayers: 2, playTimeMin: 30, tags: ['Duo'] }),
  game({ id: 'catan', minPlayers: 3, maxPlayers: 4, playTimeMin: 90 }),
  game({ id: 'catan-56', kind: 'expansion', baseGameId: 'catan', minPlayers: 5, maxPlayers: 6 }),
  game({ id: 'flou' }),
  game({ id: 'prete', minPlayers: 2, maxPlayers: 5, loan: { to: 'Julie', since: '2026-01-01' } }),
  game({ id: 'envie', status: 'wishlist', minPlayers: 2, maxPlayers: 4 }),
];
const c = (patch: Partial<PickCriteria>): PickCriteria => ({ ...defaultCriteria, ...patch });
const ids = (cr: PickCriteria) => eligibleGames(games, cr).map((x) => x.game.id);

describe('eligibleGames', () => {
  it('jeux de base possédés, non prêtés par défaut', () => {
    expect(ids(c({}))).toEqual(['duo', 'catan', 'flou']);
    expect(ids(c({ includeLent: true }))).toEqual(['duo', 'catan', 'flou', 'prete']);
  });

  it('nombre de joueurs, élargi par les extensions possédées', () => {
    expect(ids(c({ players: 2 }))).toEqual(['duo', 'flou']);
    expect(ids(c({ players: 6 }))).toEqual(['catan', 'flou']);
    expect(ids(c({ players: 7 }))).toEqual(['flou']);
    const withoutExt = games.map((g) => (g.id === 'catan-56' ? { ...g, status: 'sold' as const } : g));
    expect(eligibleGames(withoutExt, c({ players: 6 })).map((x) => x.game.id)).toEqual(['flou']);
  });

  it('les infos manquantes ne bloquent pas mais sont signalées', () => {
    const flou = eligibleGames(games, c({ players: 4, maxDuration: 60 })).find((x) => x.game.id === 'flou');
    expect(flou?.missing).toEqual(['players', 'duration']);
  });

  it('durée max et tags (sans accents ni casse)', () => {
    expect(ids(c({ maxDuration: 60 }))).toEqual(['duo', 'flou']);
    expect(ids(c({ tags: ['duo'] }))).toEqual(['duo']);
  });
});

describe('pondération', () => {
  const today = '2026-12-02';
  const s = (lastPlayed?: string): GamePlaySummary | undefined => (lastPlayed ? { playCount: 1, lastPlayed } : undefined);

  it('jamais joué > ancien > récent', () => {
    expect(pickWeight(s(), today)).toBe(4);
    expect(pickWeight(s('2026-11-30'), today)).toBe(0.5);
    expect(pickWeight(s('2024-01-01'), today)).toBe(4);
    const mid = pickWeight(s('2026-06-01'), today);
    expect(mid).toBeGreaterThan(1);
    expect(mid).toBeLessThan(4);
  });

  it('raisons lisibles', () => {
    expect(pickReason(s(), today)).toBe('Jamais joué');
    expect(pickReason(s('2026-12-02'), today)).toBe('Déjà joué aujourd’hui');
    expect(pickReason(s('2026-12-01'), today)).toBe('Joué hier');
    expect(pickReason(s('2026-11-12'), today)).toBe('Joué il y a 20 jours');
    expect(pickReason(s('2026-04-01'), today)).toBe('Pas sorti depuis 8 mois');
    expect(pickReason(s('2025-01-01'), today)).toBe('Pas sorti depuis plus d’un an');
  });

  it('tirage déterministe avec un aléa injecté', () => {
    const cands = eligibleGames(games, c({}));
    // duo joué hier (0,5), catan et flou jamais joués (4 chacun) : total 8,5.
    const summaries = new Map([['duo', { playCount: 3, lastPlayed: '2026-12-01' }]]);
    const pick = (r: number, opts: { pure?: boolean; previousId?: string } = {}) =>
      weightedPick(cands, summaries, { today, pure: false, ...opts, random: () => r })?.game.id;
    expect(pick(0)).toBe('duo'); // 0 < 0,5
    expect(pick(0.05)).toBe('duo'); // 0,425 < 0,5
    expect(pick(0.1)).toBe('catan'); // 0,85
    expect(pick(0.99)).toBe('flou');
    // Purement aléatoire : poids 1 partout, 0,5 × 3 = 1,5 → le 2e.
    expect(pick(0.5, { pure: true })).toBe('catan');
    // Le jeu précédent n'est pas retiré : reste duo (0,5) + flou (4), 0,5 × 4,5 = 2,25.
    expect(pick(0.5, { previousId: 'catan' })).toBe('flou');
    // Seul candidat : on le garde même s'il vient d'être tiré.
    expect(weightedPick(cands.slice(0, 1), summaries, { today, pure: false, previousId: 'duo', random: () => 0.7 })?.game.id).toBe('duo');
    expect(weightedPick([], summaries, { today, pure: false })).toBeUndefined();
  });
});

describe('URL', () => {
  it('aller-retour', () => {
    const cr = c({ players: 4, maxDuration: 60, tags: ['coop', 'duo'], includeLent: true, pure: true });
    expect(criteriaFromParams(criteriaToParams(cr))).toEqual(cr);
    expect(criteriaFromParams(new URLSearchParams('joueurs=abc'))).toEqual(defaultCriteria);
  });
});
