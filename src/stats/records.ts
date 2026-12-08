import type { Game, ID, Play, Player } from '../data/schema';
import { baseGameId, isVersus, isWinner, rate } from './common';
import { bestScore, mostPlayed, type BestScore } from './games';
import { longestWeekStreak, playsByMonth, totalPlayTime, type Streak } from './history';
import { compareText } from '../lib/text';

const byId = <T extends { id: ID }>(items: T[]) => new Map(items.map((x) => [x.id, x]));

// ------------------------------------------------------------ Face-à-face

export interface HeadToHeadGame {
  game: Game;
  played: number;
  aWins: number;
  bWins: number;
}

export interface HeadToHead {
  /** Parties compétitives ou en équipes jouées ensemble (adversaires ou coéquipiers). */
  versusPlayed: number;
  /** A a gagné et pas B. */
  aWins: number;
  /** B a gagné et pas A. */
  bWins: number;
  /** Aucun des deux, ou les deux (même équipe, ex æquo). */
  others: number;
  /** Parties où A a fait un meilleur score que B (scores renseignés, hors jeux sans score). */
  aBetterScore: number;
  bBetterScore: number;
  coopPlayed: number;
  coopWins: number;
  coopRate?: number;
  byGame: HeadToHeadGame[];
  lastPlayed?: string;
}

/** Bilan des parties jouées par deux joueurs ensemble. */
export function headToHead(aId: ID, bId: ID, plays: Play[], games: Game[]): HeadToHead {
  const gamesById = byId(games);
  const together = plays.filter(
    (p) => p.participants.some((x) => x.playerId === aId) && p.participants.some((x) => x.playerId === bId),
  );
  const result: HeadToHead = {
    versusPlayed: 0,
    aWins: 0,
    bWins: 0,
    others: 0,
    aBetterScore: 0,
    bBetterScore: 0,
    coopPlayed: 0,
    coopWins: 0,
    byGame: [],
  };
  const perGame = new Map<ID, { played: number; aWins: number; bWins: number }>();

  for (const p of together) {
    if (!result.lastPlayed || p.date > result.lastPlayed) result.lastPlayed = p.date;
    if (!isVersus(p)) {
      result.coopPlayed++;
      if (p.coopResult === 'win') result.coopWins++;
      continue;
    }
    const a = p.participants.find((x) => x.playerId === aId)!;
    const b = p.participants.find((x) => x.playerId === bId)!;
    const aw = isWinner(p, a);
    const bw = isWinner(p, b);
    const gameId = baseGameId(p, gamesById);
    const g = perGame.get(gameId) ?? { played: 0, aWins: 0, bWins: 0 };
    g.played++;
    result.versusPlayed++;
    if (aw && !bw) {
      result.aWins++;
      g.aWins++;
    } else if (bw && !aw) {
      result.bWins++;
      g.bWins++;
    } else {
      result.others++;
    }
    perGame.set(gameId, g);

    const scoring = gamesById.get(gameId)?.scoring ?? 'high';
    if (scoring !== 'none' && a.score !== undefined && b.score !== undefined && a.score !== b.score) {
      const aBetter = scoring === 'low' ? a.score < b.score : a.score > b.score;
      if (aBetter) result.aBetterScore++;
      else result.bBetterScore++;
    }
  }

  result.coopRate = rate(result.coopWins, result.coopPlayed);
  result.byGame = [...perGame]
    .map(([id, s]) => ({ game: gamesById.get(id), ...s }))
    .filter((x): x is HeadToHeadGame => !!x.game)
    .sort((x, y) => y.played - x.played || compareText(x.game.name, y.game.name));
  return result;
}

/** Joueurs ayant déjà joué avec `playerId`, du plus fréquent au moins fréquent. */
export function opponents(playerId: ID, plays: Play[], players: Player[]): { player: Player; count: number }[] {
  const counts = new Map<ID, number>();
  for (const p of plays) {
    if (!p.participants.some((x) => x.playerId === playerId)) continue;
    for (const x of p.participants) {
      if (x.playerId !== playerId) counts.set(x.playerId, (counts.get(x.playerId) ?? 0) + 1);
    }
  }
  const playersById = byId(players);
  return [...counts]
    .map(([id, count]) => ({ player: playersById.get(id), count }))
    .filter((x): x is { player: Player; count: number } => !!x.player)
    .sort((a, b) => b.count - a.count || compareText(a.player.name, b.player.name));
}

// ---------------------------------------------------------- Records de score

export interface ScoreRecord {
  game: Game;
  best: BestScore;
  /** Score moyen (tous joueurs), arrondi au dixième. */
  average: number;
  /** Moyenne des scores gagnants (parties compétitives avec un gagnant qui a un score). */
  averageWinning?: number;
  /** Nombre de scores pris en compte. */
  scores: number;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Record, moyenne et moyenne des gagnants pour chaque jeu de base qui se joue avec un score. */
export function scoreRecords(plays: Play[], games: Game[]): ScoreRecord[] {
  const gamesById = byId(games);
  const perGame = new Map<ID, Play[]>();
  for (const p of plays) {
    if (p.mode === 'coop') continue;
    const id = baseGameId(p, gamesById);
    perGame.set(id, [...(perGame.get(id) ?? []), p]);
  }
  const records: ScoreRecord[] = [];
  for (const [id, list] of perGame) {
    const game = gamesById.get(id);
    if (!game || game.scoring === 'none') continue;
    const best = bestScore(list, game.scoring ?? 'high');
    if (!best) continue;
    const all = list.flatMap((p) => p.participants.map((x) => x.score)).filter((s): s is number => s !== undefined);
    const winning = list
      .flatMap((p) => p.participants.filter((x) => isWinner(p, x)).map((x) => x.score))
      .filter((s): s is number => s !== undefined);
    const avg = (xs: number[]) => round1(xs.reduce((a, b) => a + b, 0) / xs.length);
    records.push({
      game,
      best,
      average: avg(all),
      averageWinning: winning.length ? avg(winning) : undefined,
      scores: all.length,
    });
  }
  return records.sort((a, b) => compareText(a.game.name, b.game.name));
}

// --------------------------------------------------------------- Défi 10×10

export interface TenByTen {
  /** Les `size` jeux les plus joués, avec leur progression (plafonnée à `size`). */
  games: { game: Game; count: number; done: boolean }[];
  /** Jeux ayant atteint `size` parties. */
  completed: number;
  /** Parties comptées pour le défi (chaque jeu plafonné à `size`), sur `size × size`. */
  progress: number;
  goal: number;
}

/**
 * Défi « 10×10 » : jouer 10 jeux différents 10 fois chacun sur la période.
 * Les extensions comptent pour leur jeu de base.
 */
export function tenByTen(plays: Play[], games: Game[], size = 10): TenByTen {
  const top = mostPlayed(plays, games, size);
  const list = top.map(({ game, count }) => ({ game, count, done: count >= size }));
  return {
    games: list,
    completed: list.filter((x) => x.done).length,
    progress: list.reduce((sum, x) => sum + Math.min(x.count, size), 0),
    goal: size * size,
  };
}

// ------------------------------------------------------------ Bilan annuel

export interface YearReview {
  year: string;
  plays: number;
  /** Nombre de parties l’année précédente (pour comparer). */
  previousPlays: number;
  distinctGames: number;
  /** Jeux joués pour la première fois cette année. */
  discoveries: Game[];
  minutes: number;
  topGames: { game: Game; count: number }[];
  busiestMonth?: { month: string; count: number };
  busiestDay?: { date: string; count: number };
  longestStreak: Streak;
  /** Joueurs les plus souvent présents (hors « moi »). */
  companions: { player: Player; count: number }[];
  /** Meilleur taux de victoire (au moins 3 parties compétitives). */
  champion?: { player: Player; wins: number; played: number; winRate: number };
  coop: { played: number; wins: number };
  purchases: { count: number; spent: number };
  topLocation?: { location: string; count: number };
  /** Années pour lesquelles il existe au moins une partie, de la plus récente à la plus ancienne. */
  years: string[];
}

export function availableYears(plays: Play[], games: Game[] = []): string[] {
  const years = new Set(plays.map((p) => p.date.slice(0, 4)));
  for (const g of games) if (g.purchase?.date) years.add(g.purchase.date.slice(0, 4));
  return [...years].sort().reverse();
}

export function yearReview(year: string, allPlays: Play[], games: Game[], players: Player[]): YearReview {
  const gamesById = byId(games);
  const plays = allPlays.filter((p) => p.date.startsWith(year));
  const previous = String(Number(year) - 1);

  // Découvertes : jeux dont la toute première partie a lieu cette année.
  const firstPlay = new Map<ID, string>();
  for (const p of allPlays) {
    const id = baseGameId(p, gamesById);
    const first = firstPlay.get(id);
    if (!first || p.date < first) firstPlay.set(id, p.date);
  }
  const discoveries = [...firstPlay]
    .filter(([, date]) => date.startsWith(year))
    .map(([id]) => gamesById.get(id))
    .filter((g): g is Game => !!g)
    .sort((a, b) => compareText(a.name, b.name));

  const months = playsByMonth(plays, `${year}-01`, `${year}-12`);
  const busiestMonth = months.reduce<{ month: string; count: number } | undefined>(
    (best, m) => (m.count > 0 && (!best || m.count > best.count) ? { month: m.month, count: m.count } : best),
    undefined,
  );

  const perDay = new Map<string, number>();
  for (const p of plays) perDay.set(p.date, (perDay.get(p.date) ?? 0) + 1);
  let busiestDay: YearReview['busiestDay'];
  for (const [date, count] of [...perDay].sort(([a], [b]) => (a < b ? -1 : 1))) {
    if (!busiestDay || count > busiestDay.count) busiestDay = { date, count };
  }

  const me = new Set(players.filter((p) => p.isMe).map((p) => p.id));
  const playersById = byId(players);
  const presence = new Map<ID, number>();
  const versus = new Map<ID, { played: number; wins: number }>();
  for (const p of plays) {
    for (const x of p.participants) {
      presence.set(x.playerId, (presence.get(x.playerId) ?? 0) + 1);
      if (isVersus(p)) {
        const s = versus.get(x.playerId) ?? { played: 0, wins: 0 };
        s.played++;
        if (isWinner(p, x)) s.wins++;
        versus.set(x.playerId, s);
      }
    }
  }
  const companions = [...presence]
    .filter(([id]) => !me.has(id))
    .map(([id, count]) => ({ player: playersById.get(id), count }))
    .filter((x): x is { player: Player; count: number } => !!x.player)
    .sort((a, b) => b.count - a.count || compareText(a.player.name, b.player.name))
    .slice(0, 5);

  let champion: YearReview['champion'];
  for (const [id, s] of versus) {
    const player = playersById.get(id);
    if (!player || s.played < 3) continue;
    const winRate = s.wins / s.played;
    if (!champion || winRate > champion.winRate || (winRate === champion.winRate && s.played > champion.played)) {
      champion = { player, ...s, winRate };
    }
  }

  const locations = new Map<string, number>();
  for (const p of plays) if (p.location) locations.set(p.location, (locations.get(p.location) ?? 0) + 1);
  const topLocation = [...locations]
    .sort(([a, x], [b, y]) => y - x || compareText(a, b))
    .map(([location, count]) => ({ location, count }))[0];

  const bought = games.filter((g) => g.purchase?.date?.startsWith(year));
  const coop = plays.filter((p) => p.mode === 'coop');

  return {
    year,
    plays: plays.length,
    previousPlays: allPlays.filter((p) => p.date.startsWith(previous)).length,
    distinctGames: new Set(plays.map((p) => baseGameId(p, gamesById))).size,
    discoveries,
    minutes: totalPlayTime(plays).minutes,
    topGames: mostPlayed(plays, games, 5),
    busiestMonth,
    busiestDay,
    longestStreak: longestWeekStreak(plays),
    companions,
    champion,
    coop: { played: coop.length, wins: coop.filter((p) => p.coopResult === 'win').length },
    purchases: { count: bought.length, spent: bought.reduce((sum, g) => sum + (g.purchase?.price ?? 0), 0) },
    topLocation,
    years: availableYears(allPlays, games),
  };
}
