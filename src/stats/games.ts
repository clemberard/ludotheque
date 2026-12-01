import type { Game, ID, Play, Player } from '../data/schema';
import { baseGameId, isVersus, isWinner, rate } from './common';
import { compareText } from '../lib/text';

const byId = (games: Game[]) => new Map(games.map((g) => [g.id, g]));

/** Jeux les plus joués (parties par jeu de base, extensions comprises). */
export function mostPlayed(plays: Play[], games: Game[], limit = 10): { game: Game; count: number }[] {
  const gamesById = byId(games);
  const counts = new Map<ID, number>();
  for (const p of plays) {
    const id = baseGameId(p, gamesById);
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return [...counts]
    .map(([id, count]) => ({ game: gamesById.get(id), count }))
    .filter((x): x is { game: Game; count: number } => !!x.game)
    .sort((a, b) => b.count - a.count || compareText(a.game.name, b.game.name))
    .slice(0, limit);
}

/** « La honte de l'étagère » : jeux possédés jamais joués, les plus anciens achats d'abord. */
export function shelfOfShame(games: Game[], plays: Play[]): Game[] {
  const gamesById = byId(games);
  const played = new Set(plays.map((p) => baseGameId(p, gamesById)));
  return games
    .filter((g) => g.kind === 'base' && g.status === 'owned' && !played.has(g.id))
    .sort((a, b) => {
      const da = a.purchase?.date;
      const db = b.purchase?.date;
      if (da && db && da !== db) return da < db ? -1 : 1;
      if (!!da !== !!db) return da ? -1 : 1; // sans date d'achat : à la fin
      return compareText(a.name, b.name);
    });
}

export interface CostPerPlay {
  game: Game;
  /** Prix du jeu + prix des extensions possédées. */
  totalPrice?: number;
  plays: number;
  /** undefined si aucune partie ou aucun prix connu. */
  cost?: number;
}

/**
 * Coût par partie = (prix du jeu + prix des extensions possédées) ÷ nombre de parties.
 * Classé du meilleur rapport au pire ; les jeux sans coût calculable à la fin.
 */
export function costPerPlay(games: Game[], plays: Play[]): CostPerPlay[] {
  const gamesById = byId(games);
  const counts = new Map<ID, number>();
  for (const p of plays) {
    const id = baseGameId(p, gamesById);
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return games
    .filter((g) => g.kind === 'base' && g.status === 'owned')
    .map((game) => {
      const prices = [game, ...games.filter((e) => e.kind === 'expansion' && e.baseGameId === game.id && e.status === 'owned')]
        .map((g) => g.purchase?.price)
        .filter((p): p is number => p !== undefined);
      const totalPrice = prices.length ? prices.reduce((a, b) => a + b, 0) : undefined;
      const n = counts.get(game.id) ?? 0;
      return { game, totalPrice, plays: n, cost: totalPrice !== undefined && n > 0 ? totalPrice / n : undefined };
    })
    .sort((a, b) => {
      if (a.cost !== undefined && b.cost !== undefined) return a.cost - b.cost || compareText(a.game.name, b.game.name);
      if ((a.cost === undefined) !== (b.cost === undefined)) return a.cost === undefined ? 1 : -1;
      return compareText(a.game.name, b.game.name);
    });
}

export interface BestScore {
  score: number;
  playerId: ID;
  playId: ID;
  date: string;
}

/** Meilleur score d'une liste de parties, selon le sens du score du jeu. */
export function bestScore(plays: Play[], scoring: Game['scoring']): BestScore | undefined {
  if (scoring === 'none') return undefined;
  let best: BestScore | undefined;
  for (const p of plays) {
    if (p.mode === 'coop') continue;
    for (const x of p.participants) {
      if (x.score === undefined) continue;
      const better = !best || (scoring === 'low' ? x.score < best.score : x.score > best.score);
      if (better) best = { score: x.score, playerId: x.playerId, playId: p.id, date: p.date };
    }
  }
  return best;
}

export interface PlayerRecord {
  player: Player;
  played: number;
  wins: number;
  winRate?: number;
}

/** Taux de victoire par joueur (hors coop), du meilleur au moins bon. */
export function winRates(plays: Play[], players: Player[]): PlayerRecord[] {
  const stats = new Map<ID, { played: number; wins: number }>();
  for (const p of plays.filter(isVersus)) {
    for (const x of p.participants) {
      const s = stats.get(x.playerId) ?? { played: 0, wins: 0 };
      s.played++;
      if (isWinner(p, x)) s.wins++;
      stats.set(x.playerId, s);
    }
  }
  const playersById = new Map(players.map((p) => [p.id, p]));
  const records: PlayerRecord[] = [];
  for (const [id, s] of stats) {
    const player = playersById.get(id);
    if (player) records.push({ player, ...s, winRate: rate(s.wins, s.played) });
  }
  return records.sort((a, b) => (b.winRate ?? 0) - (a.winRate ?? 0) || b.played - a.played || compareText(a.player.name, b.player.name));
}

export interface GameStats {
  plays: number;
  cost?: number;
  totalPrice?: number;
  best?: BestScore;
  winRates: PlayerRecord[];
  coop?: { played: number; wins: number; rate?: number };
  totalMinutes: number;
}

/** Mini-stats de la fiche jeu. Pour une extension : les parties où elle a été utilisée. */
export function gameStats(game: Game, games: Game[], plays: Play[], players: Player[]): GameStats {
  const gamesById = byId(games);
  const own =
    game.kind === 'expansion'
      ? plays.filter((p) => p.expansionIds?.includes(game.id))
      : plays.filter((p) => baseGameId(p, gamesById) === game.id);
  const coopPlays = own.filter((p) => p.mode === 'coop');
  const coopWins = coopPlays.filter((p) => p.coopResult === 'win').length;
  const cost = game.kind === 'base' ? costPerPlay([game, ...games.filter((g) => g.baseGameId === game.id)], plays) : [];
  return {
    plays: own.length,
    cost: cost[0]?.cost,
    totalPrice: cost[0]?.totalPrice,
    best: bestScore(own, (game.kind === 'expansion' ? gamesById.get(game.baseGameId ?? '') : game)?.scoring ?? 'high'),
    winRates: winRates(own, players),
    coop: coopPlays.length ? { played: coopPlays.length, wins: coopWins, rate: rate(coopWins, coopPlays.length) } : undefined,
    totalMinutes: own.reduce((sum, p) => sum + (p.durationMin ?? 0), 0),
  };
}
