import { describe, expect, it } from 'vitest';
import {
  buildPlay,
  computeRanks,
  detectWinners,
  detectWinningTeam,
  emptyPlayForm,
  hasDefaultParticipants,
  newPlayForm,
  replayForm,
  lastPlayOf,
  nextPhotoPaths,
  nextPlayerColor,
  playToForm,
  recentPlayers,
  withAutoWinners,
  type ParticipantForm,
  type PlayFormValues,
} from './plays';
import { demoDataset } from '../data/demoData';
import type { Game } from '../data/schema';

const NOW = '2026-12-01T20:00:00.000Z';
const data = demoDataset();
const azul = data.games.find((g) => g.id === 'g-azul')!;
const golf = data.games.find((g) => g.id === 'g-golf')!;

const p = (playerId: string, score = '', team = '', winner = false): ParticipantForm => ({ playerId, score, team, winner });
const form = (patch: Partial<PlayFormValues>): PlayFormValues => ({ ...emptyPlayForm('2026-12-01', 'g-azul'), ...patch });

describe('gagnants', () => {
  it('le plus haut score gagne, ex æquo compris', () => {
    expect(detectWinners([p('a', '10'), p('b', '12'), p('c', '12')])).toEqual(new Set(['b', 'c']));
  });
  it('le plus bas score gagne si le jeu le demande', () => {
    expect(detectWinners([p('a', '10'), p('b', '-3'), p('c', '4,5')], 'low')).toEqual(new Set(['b']));
  });
  it('pas de décision sans score ou pour un jeu sans score', () => {
    expect(detectWinners([p('a'), p('b')])).toBeUndefined();
    expect(detectWinners([p('a', '3')], 'none')).toBeUndefined();
  });
  it('ignore les joueurs sans score', () => {
    expect(detectWinners([p('a', '3'), p('b')])).toEqual(new Set(['a']));
  });
  it('équipe gagnante d’après le total, pas de décision en cas d’égalité', () => {
    expect(detectWinningTeam([p('a', '3', 'Rouge'), p('b', '4', 'Rouge'), p('c', '6', 'Bleu')])).toBe('Rouge');
    expect(detectWinningTeam([p('a', '3', 'Rouge'), p('c', '3', 'Bleu')])).toBeUndefined();
    expect(detectWinningTeam([p('a', '3', 'Rouge'), p('c', '6', 'Bleu')], 'low')).toBe('Rouge');
  });
  it('rangs avec ex æquo', () => {
    expect(computeRanks([p('a', '10'), p('b', '20'), p('c', '20'), p('d', '5')])).toEqual(
      new Map([
        ['b', 1],
        ['c', 1],
        ['a', 3],
        ['d', 4],
      ]),
    );
  });
  it('recalcule les gagnants, sauf après une modification manuelle', () => {
    const v = form({ participants: [p('a', '10'), p('b', '20')] });
    expect(withAutoWinners(v, 'high').participants.map((x) => x.winner)).toEqual([false, true]);
    expect(withAutoWinners({ ...v, winnersTouched: true }, 'high')).toEqual({ ...v, winnersTouched: true });
  });
});

describe('buildPlay', () => {
  const ctx = { id: 'pl-new', now: NOW, game: azul, createdBy: 'clemberard' };

  it('compétitif : scores, rangs, gagnants, JSON minimal', () => {
    const r = buildPlay(form({ participants: [p('p-moi', '72', '', true), p('p-julie', '65')], durationMin: '40', location: ' Maison ' }), ctx);
    expect(r).toEqual({
      play: {
        id: 'pl-new',
        gameId: 'g-azul',
        date: '2026-12-01',
        durationMin: 40,
        location: 'Maison',
        mode: 'competitive',
        participants: [
          { playerId: 'p-moi', score: 72, winner: true, rank: 1 },
          { playerId: 'p-julie', score: 65, winner: false, rank: 2 },
        ],
        createdBy: 'clemberard',
        createdAt: NOW,
        updatedAt: NOW,
      },
    });
  });

  it('coop : résultat obligatoire, pas de gagnant individuel', () => {
    expect(buildPlay(form({ mode: 'coop', participants: [p('a')] }), ctx)).toEqual({ errors: { coopResult: 'Victoire ou défaite ?' } });
    const r = buildPlay(form({ mode: 'coop', coopResult: 'win', participants: [p('a', '', '', true)] }), ctx);
    expect('play' in r && r.play).toMatchObject({ coopResult: 'win', participants: [{ playerId: 'a' }] });
  });

  it('équipes : chaque joueur a une équipe, deux équipes minimum', () => {
    expect(buildPlay(form({ mode: 'teams', participants: [p('a', '', 'Rouge'), p('b')] }), ctx)).toMatchObject({ errors: { teams: expect.any(String) } });
    expect(buildPlay(form({ mode: 'teams', participants: [p('a', '', 'Rouge'), p('b', '', 'rouge')] }), ctx)).toMatchObject({
      errors: { teams: 'Il faut au moins deux équipes.' },
    });
    const r = buildPlay(form({ mode: 'teams', winningTeam: 'Bleu', participants: [p('a', '', 'Rouge'), p('b', '', 'Bleu')] }), ctx);
    expect('play' in r && r.play).toMatchObject({ winningTeam: 'Bleu', participants: [{ team: 'Rouge' }, { team: 'Bleu' }] });
  });

  it('erreurs : jeu, joueurs, durée, score', () => {
    expect(buildPlay(form({ gameId: '' }), { ...ctx, game: undefined })).toMatchObject({ errors: { gameId: 'Choisis un jeu.' } });
    expect(buildPlay(form({ participants: [] }), ctx)).toMatchObject({ errors: { participants: expect.any(String) } });
    expect(buildPlay(form({ participants: [p('a', 'abc')], durationMin: '1,5' }), ctx)).toMatchObject({
      errors: { scores: expect.any(String), durationMin: expect.any(String) },
    });
  });

  it('jeu au score le plus bas : rangs inversés', () => {
    const r = buildPlay(form({ gameId: 'g-golf', participants: [p('a', '18'), p('b', '12', '', true)] }), { ...ctx, game: golf });
    expect('play' in r && r.play.participants.map((x) => x.rank)).toEqual([2, 1]);
  });

  it('modifier une partie conserve createdAt et createdBy', () => {
    const existing = data.plays[0]!;
    const r = buildPlay(playToForm(existing), { ...ctx, id: existing.id, existing, createdBy: 'autre', game: data.games.find((g) => g.id === existing.gameId) as Game });
    expect('play' in r && r.play).toMatchObject({ createdAt: existing.createdAt });
    expect('play' in r && r.play.createdBy).toBe(existing.createdBy);
  });

  it('playToForm → buildPlay est sans perte sur les parties de démo', () => {
    for (const play of data.plays) {
      const game = data.games.find((g) => g.id === play.gameId)!;
      const r = buildPlay(playToForm(play), { id: play.id, now: play.updatedAt, game, existing: play, photoPaths: play.photoPaths });
      if ('errors' in r) throw new Error(JSON.stringify(r.errors));
      // Les rangs sont recalculés à partir des scores : on les ignore dans la comparaison.
      const strip = (x: typeof play) => ({ ...x, participants: x.participants.map((q) => ({ ...q, rank: undefined })) });
      expect(strip(r.play)).toEqual(strip(play));
    }
  });
});

describe('suggestions et joueurs', () => {
  it('joueurs récents : moi d’abord, puis par dernière partie', () => {
    expect(recentPlayers(data.players, data.plays).map((x) => x.name)).toEqual(['Moi', 'Julie', 'Sarah', 'Thomas']);
  });

  it('dernière partie d’un jeu', () => {
    expect(lastPlayOf(data.plays, 'g-azul')?.id).toBe('pl-6');
    expect(lastPlayOf(data.plays, 'g-terraforming')).toBeUndefined();
  });

  it('chemins des photos : continuent la numérotation', () => {
    expect(nextPhotoPaths('pl1', [], ['webp', 'jpg'])).toEqual(['photos/plays/pl1-1.webp', 'photos/plays/pl1-2.jpg']);
    expect(nextPhotoPaths('pl1', ['photos/plays/pl1-3.webp'], ['webp'])).toEqual(['photos/plays/pl1-4.webp']);
  });

  it('couleur de joueur : première libre', () => {
    expect(nextPlayerColor(data.players)).toBe('#0891b2');
  });
});

describe('rejouer et joueurs suggérés', () => {
  const pl = (id: string) => data.plays.find((x) => x.id === id)!;
  const ids = (v: PlayFormValues) => v.participants.map((x) => x.playerId);

  it('replayForm reprend jeu, extensions, mode, joueurs, équipes et lieu — pas le reste', () => {
    const v = replayForm(pl('pl-2'), data.players, '2026-12-02');
    expect(v).toEqual({
      ...emptyPlayForm('2026-12-02', 'g-7wd', 'competitive'),
      expansionIds: ['g-7wd-pantheon'],
      location: 'Maison',
      participants: [p('p-moi'), p('p-julie')],
    });
    const teams = replayForm(pl('pl-4'), data.players, '2026-12-02');
    expect(teams.mode).toBe('teams');
    expect(teams.winningTeam).toBe('');
    expect(teams.participants.map((x) => x.team)).toEqual(['Rouge', 'Rouge', 'Bleu', 'Bleu']);
  });

  it('les joueurs archivés ne sont pas repris', () => {
    const players = data.players.map((x) => (x.id === 'p-julie' ? { ...x, archived: true } : x));
    expect(ids(replayForm(pl('pl-6'), players, '2026-12-02'))).toEqual(['p-moi', 'p-sarah']);
  });

  it('nouvelle partie d’un jeu : joueurs de sa dernière partie, « moi » toujours inclus', () => {
    expect(ids(newPlayForm(data.plays, data.players, '2026-12-02', 'g-azul'))).toEqual(['p-moi', 'p-julie', 'p-sarah']);
    expect(newPlayForm(data.plays, data.players, '2026-12-02', 'g-codenames').mode).toBe('teams');
    // Jeu jamais joué ou pas de jeu : seulement moi.
    expect(ids(newPlayForm(data.plays, data.players, '2026-12-02', 'g-terraforming'))).toEqual(['p-moi']);
    expect(ids(newPlayForm(data.plays, data.players, '2026-12-02'))).toEqual(['p-moi']);
    // « Moi » absent de la dernière partie : ajouté en premier.
    const plays = [...data.plays, { ...pl('pl-6'), id: 'pl-7', date: '2026-12-01', participants: [{ playerId: 'p-julie' }] }];
    expect(ids(newPlayForm(plays, data.players, '2026-12-02', 'g-azul'))).toEqual(['p-moi', 'p-julie']);
  });

  it('hasDefaultParticipants', () => {
    expect(hasDefaultParticipants({ participants: [] }, data.players)).toBe(true);
    expect(hasDefaultParticipants({ participants: [p('p-moi')] }, data.players)).toBe(true);
    expect(hasDefaultParticipants({ participants: [p('p-moi', '12')] }, data.players)).toBe(false);
    expect(hasDefaultParticipants({ participants: [p('p-julie')] }, data.players)).toBe(false);
  });
});
