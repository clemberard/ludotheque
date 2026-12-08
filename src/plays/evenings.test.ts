import { describe, expect, it } from 'vitest';
import { demoDataset } from '../data/demoData';
import { eveningOf, eveningPath, eveningSummary, groupEvenings } from './evenings';

const { games, plays, players } = demoDataset();

describe('soirées', () => {
  it('regroupe les parties d’un même jour au même lieu', () => {
    const big = groupEvenings(plays).filter((e) => e.plays.length > 1);
    expect(big.map((e) => [e.date, e.location, e.plays.map((p) => p.id)])).toEqual([['2026-12-05', 'Maison', ['pl-10', 'pl-11', 'pl-12']]]);
  });

  it('un autre lieu le même jour, c’est une autre soirée', () => {
    const extra = { ...plays.find((p) => p.id === 'pl-12')!, id: 'x', location: 'Chez Sarah' };
    const evenings = groupEvenings([...plays, extra]).filter((e) => e.date === '2026-12-05');
    expect(evenings.map((e) => [e.location, e.plays.length])).toEqual([
      ['Maison', 3],
      ['Chez Sarah', 1],
    ]);
    expect(eveningOf(plays, '2026-12-05', ' maison ')?.plays).toHaveLength(3);
    expect(eveningOf(plays, '2026-12-05')).toBeUndefined();
  });

  it('adresse de la page', () => {
    expect(eveningPath({ date: '2026-12-05', location: 'Chez Sarah' })).toBe('/soirees/2026-12-05?lieu=Chez%20Sarah');
    expect(eveningPath({ date: '2026-12-05' })).toBe('/soirees/2026-12-05');
  });

  it('bilan : temps, victoires, roi de la soirée, coop, jeux', () => {
    const s = eveningSummary(eveningOf(plays, '2026-12-05', 'Maison')!, games, players);
    expect(s.minutes).toBe(90);
    expect(s.players).toHaveLength(4);
    expect(s.wins.map((w) => [w.player.name, w.wins])).toEqual([
      ['Julie', 1],
      ['Moi', 1],
      ['Sarah', 0],
      ['Thomas', 0],
    ]);
    expect(s.champions.map((p) => p.name)).toEqual(['Julie', 'Moi']);
    expect(s.coop).toEqual({ played: 1, wins: 0 });
    expect(s.games.map((g) => [g.game.name, g.count])).toEqual([
      ['Mario Kart 8 Deluxe', 2],
      ['Overcooked! 2', 1],
    ]);
  });
});
