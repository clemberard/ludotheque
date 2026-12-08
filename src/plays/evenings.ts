import type { Game, ID, Play, Player } from '../data/schema';
import { baseGameId, isWinner } from '../stats/common';
import { compareText, normalize } from '../lib/text';

/**
 * Une soirée : les parties d'un même jour au même lieu. Avec les jeux vidéo
 * on enchaîne souvent les sessions (trois Grand Prix de Mario Kart…).
 */
export interface Evening {
  date: string;
  location?: string;
  /** Dans l'ordre de saisie. */
  plays: Play[];
}

const key = (p: Pick<Play, 'date' | 'location'>) => `${p.date}|${normalize(p.location ?? '')}`;

/** Regroupe des parties triées (par date) en soirées, dans le même ordre. */
export function groupEvenings(plays: Play[]): Evening[] {
  const map = new Map<string, Evening>();
  const result: Evening[] = [];
  for (const p of plays) {
    const k = key(p);
    let e = map.get(k);
    if (!e) {
      e = { date: p.date, location: p.location?.trim() || undefined, plays: [] };
      map.set(k, e);
      result.push(e);
    }
    e.plays.push(p);
  }
  return result;
}

/** Les parties de la soirée d'un jour et d'un lieu (lieu vide = sans lieu). */
export function eveningOf(plays: Play[], date: string, location?: string): Evening | undefined {
  return groupEvenings(plays.filter((p) => p.date === date)).find((e) => normalize(e.location ?? '') === normalize(location ?? ''));
}

/** Adresse de la page d'une soirée. */
export function eveningPath(e: Pick<Evening, 'date' | 'location'>): string {
  return `/soirees/${e.date}${e.location ? `?lieu=${encodeURIComponent(e.location)}` : ''}`;
}

export interface EveningSummary {
  minutes: number;
  /** Parties sans durée renseignée. */
  withoutDuration: number;
  players: Player[];
  /** Victoires par joueur (compétitif et équipes), du plus au moins victorieux. */
  wins: { player: Player; wins: number }[];
  /** Le ou les joueurs qui ont gagné le plus (au moins une victoire). */
  champions: Player[];
  coop: { played: number; wins: number };
  /** Jeux joués, avec le nombre de parties. */
  games: { game: Game; count: number }[];
}

export function eveningSummary(e: Evening, games: Game[], players: Player[]): EveningSummary {
  const gamesById = new Map(games.map((g) => [g.id, g]));
  const playersById = new Map(players.map((p) => [p.id, p]));
  const wins = new Map<ID, number>();
  const seen = new Set<ID>();
  const perGame = new Map<ID, number>();
  let minutes = 0;
  let withoutDuration = 0;
  const coop = { played: 0, wins: 0 };

  for (const p of e.plays) {
    if (p.durationMin) minutes += p.durationMin;
    else withoutDuration++;
    const g = baseGameId(p, gamesById);
    perGame.set(g, (perGame.get(g) ?? 0) + 1);
    if (p.mode === 'coop') {
      coop.played++;
      if (p.coopResult === 'win') coop.wins++;
    }
    for (const x of p.participants) {
      seen.add(x.playerId);
      if (!wins.has(x.playerId)) wins.set(x.playerId, 0);
      if (isWinner(p, x)) wins.set(x.playerId, wins.get(x.playerId)! + 1);
    }
  }

  const known = <T extends { player?: Player }>(x: T): x is T & { player: Player } => !!x.player;
  const winList = [...wins]
    .map(([id, n]) => ({ player: playersById.get(id), wins: n }))
    .filter(known)
    .sort((a, b) => b.wins - a.wins || compareText(a.player.name, b.player.name));
  const top = winList[0]?.wins ?? 0;

  return {
    minutes,
    withoutDuration,
    players: [...seen].map((id) => playersById.get(id)).filter((p): p is Player => !!p),
    wins: winList,
    champions: top > 0 ? winList.filter((w) => w.wins === top).map((w) => w.player) : [],
    coop,
    games: [...perGame]
      .map(([id, count]) => ({ game: gamesById.get(id), count }))
      .filter((x): x is { game: Game; count: number } => !!x.game)
      .sort((a, b) => b.count - a.count || compareText(a.game.name, b.game.name)),
  };
}
