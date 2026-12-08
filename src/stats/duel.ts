import type { Game, ID, Play, Player } from '../data/schema';
import { baseGameId, isVersus, isWinner } from './common';
import { headToHead, opponents, type HeadToHead } from './records';
import { compareText } from '../lib/text';

/** Duel entre deux joueurs (en couple, entre frères et sœurs…). */

/** 'both' : gagnants ensemble (même équipe, ex æquo) ; 'neither' : un autre a gagné, ou personne. */
export type DuelOutcome = 'a' | 'b' | 'both' | 'neither';

export interface DuelResult {
  play: Play;
  game?: Game;
  outcome: DuelOutcome;
}

export interface Duel {
  all: HeadToHead;
  year: HeadToHead;
  /** Série en cours : victoires d'affilée du même joueur (une partie sans vainqueur entre eux l'arrête). */
  streak?: { winner: 'a' | 'b'; count: number };
  /** Plus longue série de chacun. */
  longest: { a: number; b: number };
  /** Le jeu où chacun a battu l'autre le plus souvent. */
  favorite: { a?: { game: Game; wins: number }; b?: { game: Game; wins: number } };
  /** Derniers résultats, du plus récent au plus ancien. */
  recent: DuelResult[];
}

/** Parties compétitives ou en équipes jouées par A et B ensemble, dans l'ordre chronologique. */
function versusTogether(aId: ID, bId: ID, plays: Play[]): Play[] {
  return plays.filter(
    (p) => isVersus(p) && p.participants.some((x) => x.playerId === aId) && p.participants.some((x) => x.playerId === bId),
  );
}

function outcome(p: Play, aId: ID, bId: ID): DuelOutcome {
  const aw = isWinner(p, p.participants.find((x) => x.playerId === aId)!);
  const bw = isWinner(p, p.participants.find((x) => x.playerId === bId)!);
  return aw && bw ? 'both' : aw ? 'a' : bw ? 'b' : 'neither';
}

export function duel(aId: ID, bId: ID, plays: Play[], games: Game[], year: string, recentCount = 10): Duel {
  const gamesById = new Map(games.map((g) => [g.id, g]));
  const results = versusTogether(aId, bId, plays).map((play) => ({
    play,
    game: gamesById.get(baseGameId(play, gamesById)),
    outcome: outcome(play, aId, bId),
  }));

  let run: { winner: 'a' | 'b'; count: number } | undefined;
  const longest = { a: 0, b: 0 };
  for (const r of results) {
    if (r.outcome !== 'a' && r.outcome !== 'b') run = undefined;
    else if (run?.winner === r.outcome) run.count++;
    else run = { winner: r.outcome, count: 1 };
    if (run) longest[run.winner] = Math.max(longest[run.winner], run.count);
  }

  const all = headToHead(aId, bId, plays, games);
  const best = (side: 'aWins' | 'bWins') =>
    [...all.byGame]
      .filter((g) => g[side] > 0)
      .sort((x, y) => y[side] - x[side] || compareText(x.game.name, y.game.name))
      .map((g) => ({ game: g.game, wins: g[side] }))[0];

  return {
    all,
    year: headToHead(aId, bId, plays.filter((p) => p.date.startsWith(year)), games),
    streak: run,
    longest,
    favorite: { a: best('aWins'), b: best('bWins') },
    recent: results.slice(-recentCount).reverse(),
  };
}

/**
 * Duo proposé par défaut : moi et la personne avec qui je joue le plus
 * (sinon les deux joueurs les plus présents).
 */
export function defaultDuo(plays: Play[], players: Player[]): [ID, ID] | undefined {
  const me = players.find((p) => p.isMe);
  if (me) {
    const other = opponents(me.id, plays, players)[0];
    if (other) return [me.id, other.player.id];
  }
  const counts = new Map<ID, number>();
  for (const p of plays) for (const x of p.participants) counts.set(x.playerId, (counts.get(x.playerId) ?? 0) + 1);
  const [a, b] = [...counts].sort((x, y) => y[1] - x[1]).map(([id]) => id);
  return a && b ? [a, b] : undefined;
}
