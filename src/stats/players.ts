import type { Game, ID, Play } from '../data/schema';
import { baseGameId, isVersus, isWinner, rate } from './common';
import { compareText } from '../lib/text';

export interface PlayerStats {
  plays: number;
  /** Parties compétitives + équipes (le coop est compté à part). */
  versusPlayed: number;
  wins: number;
  winRate?: number;
  coopPlayed: number;
  coopWins: number;
  coopRate?: number;
  lastPlayed?: string;
  /** Jeux les plus joués par ce joueur. */
  favorites: { game: Game; count: number; wins: number }[];
  /** Meilleur score du joueur sur chaque jeu à score. */
  bestScores: { game: Game; score: number; date: string; playId: ID }[];
}

export function playerStats(playerId: ID, plays: Play[], games: Game[]): PlayerStats {
  const gamesById = new Map(games.map((g) => [g.id, g]));
  const mine = plays.filter((p) => p.participants.some((x) => x.playerId === playerId));
  const me = (p: Play) => p.participants.find((x) => x.playerId === playerId)!;

  const versus = mine.filter(isVersus);
  const wins = versus.filter((p) => isWinner(p, me(p))).length;
  const coop = mine.filter((p) => p.mode === 'coop');
  const coopWins = coop.filter((p) => p.coopResult === 'win').length;

  const perGame = new Map<ID, { count: number; wins: number; best?: { score: number; date: string; playId: ID } }>();
  for (const p of mine) {
    const id = baseGameId(p, gamesById);
    const entry = perGame.get(id) ?? { count: 0, wins: 0 };
    entry.count++;
    if (isWinner(p, me(p)) || (p.mode === 'coop' && p.coopResult === 'win')) entry.wins++;
    const score = me(p).score;
    const scoring = gamesById.get(id)?.scoring ?? 'high';
    if (score !== undefined && scoring !== 'none' && p.mode !== 'coop') {
      const better = !entry.best || (scoring === 'low' ? score < entry.best.score : score > entry.best.score);
      if (better) entry.best = { score, date: p.date, playId: p.id };
    }
    perGame.set(id, entry);
  }

  const withGame = [...perGame]
    .map(([id, s]) => ({ game: gamesById.get(id), ...s }))
    .filter((x): x is typeof x & { game: Game } => !!x.game);

  return {
    plays: mine.length,
    versusPlayed: versus.length,
    wins,
    winRate: rate(wins, versus.length),
    coopPlayed: coop.length,
    coopWins,
    coopRate: rate(coopWins, coop.length),
    lastPlayed: mine.reduce<string | undefined>((last, p) => (!last || p.date > last ? p.date : last), undefined),
    favorites: withGame
      .sort((a, b) => b.count - a.count || compareText(a.game.name, b.game.name))
      .slice(0, 5)
      .map(({ game, count, wins: w }) => ({ game, count, wins: w })),
    bestScores: withGame
      .filter((x) => x.best)
      .map((x) => ({ game: x.game, ...x.best! }))
      .sort((a, b) => compareText(a.game.name, b.game.name)),
  };
}
