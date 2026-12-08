import { describe, expect, it } from 'vitest';
import { demoDataset } from '../data/demoData';
import type { Participant, Play } from '../data/schema';
import { availableYears, headToHead, opponents, scoreRecords, tenByTen, yearReview } from './records';
import { filterByMedium } from '../collection/medium';

// Les jeux de société de la démo (les jeux vidéo ont leurs propres tests).
const demo = demoDataset();
const { games } = filterByMedium(demo.games, demo.plays, 'board');
const { players } = demo;
const T = '2026-01-01T00:00:00.000Z';
let n = 0;
const play = (date: string, participants: Participant[], extra: Partial<Play> = {}): Play => ({
  id: `t-${n++}`,
  gameId: 'g-azul',
  date,
  mode: 'competitive',
  participants,
  createdAt: T,
  updatedAt: T,
  ...extra,
});
const moi = (score?: number, winner?: boolean): Participant => ({ playerId: 'p-moi', score, winner });
const julie = (score?: number, winner?: boolean): Participant => ({ playerId: 'p-julie', score, winner });
const thomas = (score?: number, winner?: boolean): Participant => ({ playerId: 'p-thomas', score, winner });

describe('headToHead', () => {
  const plays = [
    play('2026-01-01', [moi(50, true), julie(40)]),
    play('2026-01-02', [moi(30), julie(45, true)]),
    play('2026-01-03', [moi(30), julie(30), thomas(60, true)]),
    play('2026-01-04', [moi(), julie()], { mode: 'coop', gameId: 'g-pandemic', coopResult: 'win' }),
    play('2026-01-05', [moi(), julie()], { mode: 'coop', gameId: 'g-pandemic', coopResult: 'loss' }),
    play('2026-01-06', [moi(10, true), thomas(5)]), // Julie absente : ignorée
    play('2026-01-07', [moi(), julie(undefined, true)], { gameId: 'g-7wd-pantheon' }), // extension → jeu de base
    play('2026-01-08', [{ ...moi(), team: 'A' }, { ...julie(), team: 'A' }, { ...thomas(), team: 'B' }], {
      mode: 'teams',
      gameId: 'g-codenames',
      winningTeam: 'A',
    }),
  ];
  const h = headToHead('p-moi', 'p-julie', plays, games);

  it('compte les victoires de chacun et les autres issues', () => {
    expect(h.versusPlayed).toBe(5);
    expect(h.aWins).toBe(1);
    expect(h.bWins).toBe(2);
    expect(h.others).toBe(2); // Thomas gagne ; même équipe gagnante
  });

  it('compare les scores quand les deux en ont un', () => {
    expect(h.aBetterScore).toBe(1);
    expect(h.bBetterScore).toBe(1); // égalité 30-30 ignorée
  });

  it('compte le coop à part', () => {
    expect(h.coopPlayed).toBe(2);
    expect(h.coopWins).toBe(1);
    expect(h.coopRate).toBe(0.5);
  });

  it('détaille par jeu de base, le plus joué d’abord', () => {
    expect(h.byGame.map((g) => [g.game.id, g.played])).toEqual([
      ['g-azul', 3],
      ['g-7wd', 1],
      ['g-codenames', 1],
    ]);
    expect(h.lastPlayed).toBe('2026-01-08');
  });

  it('est symétrique', () => {
    const r = headToHead('p-julie', 'p-moi', plays, games);
    expect([r.aWins, r.bWins, r.aBetterScore, r.bBetterScore]).toEqual([h.bWins, h.aWins, h.bBetterScore, h.aBetterScore]);
  });

  it('liste les adversaires par fréquence', () => {
    expect(opponents('p-moi', plays, players).map((o) => [o.player.id, o.count])).toEqual([
      ['p-julie', 7],
      ['p-thomas', 3],
    ]);
  });
});

describe('scoreRecords', () => {
  const plays = [
    play('2026-01-01', [moi(50, true), julie(40)]),
    play('2026-01-02', [moi(30), julie(60, true)]),
    play('2026-01-03', [moi(12, true), julie(20)], { gameId: 'g-golf' }),
    play('2026-01-04', [moi(), julie()], { gameId: 'g-pandemic', mode: 'coop', coopResult: 'win' }),
  ];
  const records = scoreRecords(plays, games);

  it('donne le record selon le sens du score', () => {
    const azul = records.find((r) => r.game.id === 'g-azul')!;
    expect(azul.best).toMatchObject({ score: 60, playerId: 'p-julie' });
    expect(azul.average).toBe(45);
    expect(azul.averageWinning).toBe(55);
    expect(azul.scores).toBe(4);
    const golf = records.find((r) => r.game.id === 'g-golf')!;
    expect(golf.best.score).toBe(12); // le plus bas gagne
  });

  it('ignore le coop et les jeux sans score', () => {
    expect(records.map((r) => r.game.id).sort()).toEqual(['g-azul', 'g-golf']);
  });
});

describe('tenByTen', () => {
  it('plafonne chaque jeu à 10 parties', () => {
    const plays = [
      ...Array.from({ length: 12 }, (_, i) => play(`2026-02-${String(i + 1).padStart(2, '0')}`, [])),
      ...Array.from({ length: 3 }, () => play('2026-03-01', [], { gameId: 'g-golf' })),
    ];
    const t = tenByTen(plays, games);
    expect(t.games.map((g) => [g.game.id, g.count, g.done])).toEqual([
      ['g-azul', 12, true],
      ['g-golf', 3, false],
    ]);
    expect(t.completed).toBe(1);
    expect(t.progress).toBe(13);
    expect(t.goal).toBe(100);
  });
});

describe('yearReview', () => {
  const plays = [
    play('2024-05-01', [moi(10, true), julie(5)], { gameId: 'g-golf' }),
    play('2025-03-01', [moi(10, true), julie(5)], { location: 'Maison', durationMin: 30 }),
    play('2025-03-01', [moi(10, true), julie(5)], { location: 'Maison', durationMin: 30 }),
    play('2025-03-08', [moi(1), julie(5, true), thomas(2)], { location: 'Café', durationMin: 60 }),
    play('2025-07-14', [moi(), thomas()], { gameId: 'g-golf', mode: 'coop', coopResult: 'win' }),
  ];
  const r = yearReview('2025', plays, games, players);

  it('résume l’année', () => {
    expect(r.plays).toBe(4);
    expect(r.previousPlays).toBe(1);
    expect(r.distinctGames).toBe(2);
    expect(r.minutes).toBe(120);
    expect(r.topGames[0]).toMatchObject({ count: 3 });
    expect(r.busiestMonth).toEqual({ month: '2025-03', count: 3 });
    expect(r.busiestDay).toEqual({ date: '2025-03-01', count: 2 });
    expect(r.topLocation).toEqual({ location: 'Maison', count: 2 });
    expect(r.coop).toEqual({ played: 1, wins: 1 });
    expect(r.longestStreak.weeks).toBe(2);
  });

  it('trouve les découvertes (première partie de l’année)', () => {
    expect(r.discoveries.map((g) => g.id)).toEqual(['g-azul']); // le golf a été joué en 2024
  });

  it('exclut « moi » des compagnons et exige 3 parties pour le champion', () => {
    expect(r.companions.map((c) => [c.player.id, c.count])).toEqual([
      ['p-julie', 3],
      ['p-thomas', 2],
    ]);
    expect(r.champion).toMatchObject({ player: { id: 'p-moi' }, wins: 2, played: 3 });
  });

  it('compte les achats de l’année', () => {
    expect(r.purchases).toEqual({ count: 1, spent: 54 }); // Terraforming Mars, 2025-02-01
  });

  it('liste les années disponibles, la plus récente d’abord', () => {
    expect(availableYears(plays)).toEqual(['2025', '2024']);
    expect(availableYears([], games)).toContain('2022');
  });
});
