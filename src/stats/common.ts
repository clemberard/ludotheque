import type { Game, ID, Participant, Play } from '../data/schema';
import { parseISODate, toISODate } from '../lib/dates';

export type Period = 'all' | 'year' | '12m';

export const periodLabel: Record<Period, string> = {
  all: 'Depuis le début',
  year: 'Cette année',
  '12m': '12 derniers mois',
};

/** Première date incluse dans la période (undefined = pas de limite). */
export function periodStart(period: Period, today: string): string | undefined {
  if (period === 'all') return undefined;
  if (period === 'year') return `${today.slice(0, 4)}-01-01`;
  const d = parseISODate(today);
  d.setMonth(d.getMonth() - 12);
  d.setDate(d.getDate() + 1);
  return toISODate(d);
}

export function filterByPeriod(plays: Play[], period: Period, today: string): Play[] {
  const start = periodStart(period, today);
  return plays.filter((p) => (!start || p.date >= start) && p.date <= today);
}

/** Jeu de base d'une partie (une partie saisie à la main sur une extension compte pour son jeu de base). */
export function baseGameId(play: Play, gamesById: Map<ID, Game>): ID {
  const g = gamesById.get(play.gameId);
  return g?.kind === 'expansion' && g.baseGameId ? g.baseGameId : play.gameId;
}

/** Parties où l'on peut gagner individuellement (compétitif) ou en équipe. Le coop est compté à part. */
export const isVersus = (play: Play) => play.mode !== 'coop';

export function isWinner(play: Play, participant: Participant): boolean {
  if (play.mode === 'competitive') return !!participant.winner;
  if (play.mode === 'teams') return !!play.winningTeam && participant.team === play.winningTeam;
  return false;
}

export const rate = (wins: number, total: number) => (total === 0 ? undefined : wins / total);

export const percent = (r: number | undefined) => (r === undefined ? '—' : `${Math.round(r * 100)} %`);
