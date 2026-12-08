import { describe, expect, it } from 'vitest';
import { demoDataset } from '../data/demoData';
import type { Play } from '../data/schema';
import { filterByPeriod, isWinner, periodStart } from './common';
import { bestScore, costPerPlay, gameStats, mostPlayed, shelfOfShame, winRates } from './games';
import { playerStats } from './players';
import {
  currentWeekStreak,
  heatmapGrid,
  longestWeekStreak,
  monthGrid,
  playsByMonth,
  shiftMonth,
  totalPlayTime,
  weekStart,
} from './history';
import { filterByMedium } from '../collection/medium';

// Les jeux de société de la démo (les jeux vidéo ont leurs propres tests).
const demo = demoDataset();
const { games, plays } = filterByMedium(demo.games, demo.plays, 'board');
const { players } = demo;
const game = (id: string) => games.find((g) => g.id === id)!;
const T = '2026-01-01T00:00:00.000Z';
const playOn = (date: string, extra: Partial<Play> = {}): Play => ({
  id: `p-${date}-${Math.random()}`,
  gameId: 'g-azul',
  date,
  mode: 'competitive',
  participants: [],
  createdAt: T,
  updatedAt: T,
  ...extra,
});

describe('périodes', () => {
  it('début de période', () => {
    expect(periodStart('all', '2026-12-01')).toBeUndefined();
    expect(periodStart('year', '2026-12-01')).toBe('2026-01-01');
    expect(periodStart('12m', '2026-12-01')).toBe('2025-12-02');
  });
  it('filtre (et ignore les parties dans le futur)', () => {
    const list = [playOn('2025-12-01'), playOn('2025-12-02'), playOn('2026-12-02')];
    expect(filterByPeriod(list, '12m', '2026-12-01').map((p) => p.date)).toEqual(['2025-12-02']);
  });
});

describe('victoires', () => {
  it('compétitif, équipes, coop', () => {
    const teams = plays.find((p) => p.id === 'pl-4')!;
    expect(isWinner(teams, teams.participants[0]!)).toBe(true); // Rouge
    expect(isWinner(teams, teams.participants[2]!)).toBe(false); // Bleu
    const coop = plays.find((p) => p.id === 'pl-3')!;
    expect(isWinner(coop, coop.participants[0]!)).toBe(false);
  });

  it('taux de victoire hors coop, équipes comprises', () => {
    expect(winRates(plays, players).map((r) => [r.player.name, r.wins, r.played])).toEqual([
      ['Julie', 3, 5],
      ['Thomas', 1, 2],
      ['Moi', 2, 5],
      ['Sarah', 0, 2],
    ]);
  });
});

describe('stats jeux', () => {
  it('jeux les plus joués', () => {
    expect(mostPlayed(plays, games).map((x) => [x.game.name, x.count])).toEqual([
      ['Azul', 2],
      ['7 Wonders Duel', 1],
      ['Codenames', 1],
      ['Golf (jeu de cartes)', 1],
      ['Pandémie', 1],
    ]);
  });

  it('une partie saisie sur une extension compte pour le jeu de base', () => {
    const list = [playOn('2026-01-01', { gameId: 'g-7wd-pantheon' })];
    expect(mostPlayed(list, games)).toEqual([{ game: game('g-7wd'), count: 1 }]);
  });

  it('honte de l’étagère : possédés jamais joués, plus anciens achats d’abord', () => {
    expect(shelfOfShame(games, plays).map((g) => g.name)).toEqual(['Terraforming Mars']);
    expect(shelfOfShame(games, []).map((g) => g.name)).toEqual([
      'Pandémie',
      'Codenames',
      '7 Wonders Duel',
      'Azul',
      'Terraforming Mars',
      'Golf (jeu de cartes)', // pas de date d'achat : à la fin
    ]);
  });

  it('coût par partie : jeu + extensions possédées, meilleur rapport d’abord', () => {
    const list = costPerPlay(games, plays);
    expect(list.slice(0, 2).map((x) => [x.game.name, x.cost])).toEqual([
      ['Azul', 17.45],
      ['Codenames', 19.9],
    ]);
    const duel = list.find((x) => x.game.id === 'g-7wd')!;
    expect(duel.totalPrice).toBeCloseTo(39.9);
    expect(duel.cost).toBeCloseTo(39.9);
    // Sans prix ou sans partie : « — », en fin de liste.
    expect(list.slice(-2).map((x) => [x.game.name, x.cost])).toEqual([
      ['Golf (jeu de cartes)', undefined],
      ['Terraforming Mars', undefined],
    ]);
  });

  it('meilleur score selon le sens du score', () => {
    expect(bestScore(plays.filter((p) => p.gameId === 'g-azul'), 'high')).toMatchObject({ score: 80, playerId: 'p-julie' });
    expect(bestScore(plays.filter((p) => p.gameId === 'g-golf'), 'low')).toMatchObject({ score: 12, playerId: 'p-thomas' });
    expect(bestScore(plays, 'none')).toBeUndefined();
  });

  it('mini-stats de la fiche jeu', () => {
    const s = gameStats(game('g-azul'), games, plays, players);
    expect(s).toMatchObject({ plays: 2, cost: 17.45, totalPrice: 34.9, totalMinutes: 80, best: { score: 80 } });
    expect(s.winRates.map((r) => [r.player.name, r.wins, r.played])).toEqual([
      ['Julie', 1, 2],
      ['Moi', 1, 2],
      ['Sarah', 0, 1],
    ]);
    expect(gameStats(game('g-pandemic'), games, plays, players).coop).toEqual({ played: 1, wins: 1, rate: 1 });
    expect(gameStats(game('g-7wd-pantheon'), games, plays, players).plays).toBe(1);
  });
});

describe('stats joueur', () => {
  it('parties, victoires hors coop, coop à part, jeux préférés, meilleurs scores', () => {
    const s = playerStats('p-moi', plays, games);
    expect(s).toMatchObject({ plays: 6, versusPlayed: 5, wins: 2, winRate: 0.4, coopPlayed: 1, coopWins: 1, coopRate: 1, lastPlayed: '2026-11-29' });
    expect(s.favorites[0]).toMatchObject({ game: { name: 'Azul' }, count: 2, wins: 1 });
    expect(s.bestScores.map((b) => [b.game.name, b.score])).toEqual([
      ['7 Wonders Duel', 54],
      ['Azul', 72],
      ['Golf (jeu de cartes)', 18],
    ]);
  });

  it('joueur sans partie', () => {
    expect(playerStats('inconnu', plays, games)).toMatchObject({ plays: 0, winRate: undefined, favorites: [] });
  });
});

describe('historique', () => {
  it('début de semaine (lundi)', () => {
    expect(weekStart('2026-01-05')).toBe('2026-01-05'); // lundi
    expect(weekStart('2026-01-11')).toBe('2026-01-05'); // dimanche
    expect(weekStart('2026-12-01')).toBe('2026-11-30');
  });

  it('parties par mois, mois vides compris', () => {
    expect(playsByMonth(plays, '2026-08', '2026-11')).toEqual([
      { month: '2026-08', count: 0, minutes: 0 },
      { month: '2026-09', count: 1, minutes: 35 },
      { month: '2026-10', count: 2, minutes: 90 },
      { month: '2026-11', count: 3, minutes: 90 },
    ]);
    expect(playsByMonth([], '2025-11', '2026-02').map((m) => m.month)).toEqual(['2025-11', '2025-12', '2026-01', '2026-02']);
  });

  it('plus longue série de semaines et série en cours', () => {
    const list = ['2026-01-05', '2026-01-14', '2026-01-18', '2026-01-21', '2026-02-10'].map((d) => playOn(d));
    expect(longestWeekStreak(list)).toEqual({ weeks: 3, from: '2026-01-05', to: '2026-01-19' });
    expect(longestWeekStreak([])).toEqual({ weeks: 0 });
    expect(currentWeekStreak(list, '2026-01-22')).toBe(3);
    expect(currentWeekStreak(list, '2026-01-27')).toBe(3);
    expect(currentWeekStreak(list, '2026-02-03')).toBe(0);
  });

  it('temps de jeu total', () => {
    expect(totalPlayTime(plays)).toEqual({ minutes: 215, withoutDuration: 0 });
    expect(totalPlayTime([playOn('2026-01-01')])).toEqual({ minutes: 0, withoutDuration: 1 });
  });

  it('grilles calendrier', () => {
    expect(heatmapGrid('2026-12-01', 2)).toEqual([
      ['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29'],
      ['2026-11-30', '2026-12-01', null, null, null, null, null],
    ]);
    const feb = monthGrid('2026-02');
    expect(feb).toHaveLength(5);
    expect(feb[0]).toEqual([null, null, null, null, null, null, '2026-02-01']);
    expect(feb[4]).toEqual(['2026-02-23', '2026-02-24', '2026-02-25', '2026-02-26', '2026-02-27', '2026-02-28', null]);
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
  });
});
