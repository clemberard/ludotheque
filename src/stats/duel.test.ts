import { describe, expect, it } from 'vitest';
import { demoDataset } from '../data/demoData';
import type { Participant, Play } from '../data/schema';
import { defaultDuo, duel } from './duel';

const { games, plays, players } = demoDataset();
const T = '2026-01-01T00:00:00.000Z';
let n = 0;
const play = (date: string, participants: Participant[], extra: Partial<Play> = {}): Play => ({
  id: `d-${n++}`,
  gameId: 'g-azul',
  date,
  mode: 'competitive',
  participants,
  createdAt: T,
  updatedAt: T,
  ...extra,
});
const win = (moi: boolean): Participant[] => [
  { playerId: 'p-moi', winner: moi },
  { playerId: 'p-julie', winner: !moi },
];

describe('duel', () => {
  it('séries en cours et records, une égalité coupe la série', () => {
    const list = [
      play('2025-06-01', win(true)),
      play('2025-06-02', win(true)),
      play('2025-06-03', win(true)),
      play('2026-01-10', [{ playerId: 'p-moi' }, { playerId: 'p-julie' }]), // personne
      play('2026-02-01', win(false)),
      play('2026-02-02', win(false)),
    ];
    const d = duel('p-moi', 'p-julie', list, games, '2026');
    expect(d.streak).toEqual({ winner: 'b', count: 2 });
    expect(d.longest).toEqual({ a: 3, b: 2 });
    expect([d.all.aWins, d.all.bWins, d.all.others]).toEqual([3, 2, 1]);
    expect([d.year.aWins, d.year.bWins]).toEqual([0, 2]);
    expect(d.recent.map((r) => r.outcome)).toEqual(['b', 'b', 'neither', 'a', 'a', 'a']);
  });

  it('jeux fétiches et coop ensemble, sur la démo', () => {
    const d = duel('p-moi', 'p-julie', plays, games, '2026');
    expect(d.favorite.a?.game.name).toBe('Azul');
    expect(d.favorite.b?.game.name).toBe('Mario Kart 8 Deluxe');
    expect(d.all.coopPlayed).toBe(2);
    expect(d.all.coopWins).toBe(1);
  });

  it('duo par défaut : moi et mon partenaire de jeu le plus fréquent', () => {
    expect(defaultDuo(plays, players)).toEqual(['p-moi', 'p-julie']);
    expect(defaultDuo(plays, players.map((p) => ({ ...p, isMe: false })))?.sort()).toEqual(['p-julie', 'p-moi']);
  });
});
