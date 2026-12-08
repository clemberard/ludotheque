import type { Game, ID } from '../data/schema';
import { isLent, type GamePlaySummary } from './library';
import { parseISODate } from '../lib/dates';
import { normalize } from '../lib/text';
import { isLendable, mediumFromParam, mediumToParam, type MediumFilter } from './medium';

/** « On joue à quoi ? » : critères du tirage. */
export interface PickCriteria {
  players?: number;
  /** Jeux de société, jeux vidéo ou les deux. */
  medium: MediumFilter;
  /** Temps disponible, en minutes. */
  maxDuration?: number;
  /** Au moins un de ces tags (vide = pas de filtre). */
  tags: string[];
  includeLent: boolean;
  /** Tirage sans pondération. */
  pure: boolean;
}

export const defaultCriteria: PickCriteria = { medium: 'all', tags: [], includeLent: false, pure: false };

export interface Candidate {
  game: Game;
  /** Infos manquantes pour vérifier un critère : le jeu reste tirable. */
  missing: ('players' | 'duration')[];
}

/**
 * Jeux de base possédés qui conviennent. Le nombre de joueurs tient compte
 * des extensions possédées (une extension 5-6 joueurs élargit la plage).
 */
export function eligibleGames(games: Game[], c: PickCriteria): Candidate[] {
  const ownedExpansions = new Map<ID, Game[]>();
  for (const g of games) {
    if (g.kind === 'expansion' && g.baseGameId && g.status === 'owned') {
      ownedExpansions.set(g.baseGameId, [...(ownedExpansions.get(g.baseGameId) ?? []), g]);
    }
  }
  const wanted = c.tags.map(normalize);

  const result: Candidate[] = [];
  for (const g of games) {
    if (g.kind !== 'base' || g.status !== 'owned') continue;
    if (c.medium !== 'all' && (g.medium ?? 'board') !== c.medium) continue;
    if (!c.includeLent && isLent(g) && isLendable(g)) continue;
    if (wanted.length && !(g.tags ?? []).some((t) => wanted.includes(normalize(t)))) continue;

    const missing: Candidate['missing'] = [];
    if (c.players) {
      const all = [g, ...(ownedExpansions.get(g.id) ?? [])];
      const mins = all.map((x) => x.minPlayers ?? x.maxPlayers).filter((n): n is number => n !== undefined);
      const maxs = all.map((x) => x.maxPlayers ?? x.minPlayers).filter((n): n is number => n !== undefined);
      if (!mins.length) missing.push('players');
      else if (c.players < Math.min(...mins) || c.players > Math.max(...maxs)) continue;
    }
    if (c.maxDuration) {
      if (g.playTimeMin === undefined) missing.push('duration');
      else if (g.playTimeMin > c.maxDuration) continue;
    }
    result.push({ game: g, missing });
  }
  return result;
}

const DAY = 86_400_000;

export function daysSince(date: string, today: string): number {
  return Math.round((parseISODate(today).getTime() - parseISODate(date).getTime()) / DAY);
}

/**
 * Poids d'un jeu : 4 s'il n'a jamais été joué, 0,5 s'il a été joué ces
 * deux dernières semaines, sinon de 1 à 4 selon l'ancienneté (plafond à 2 ans).
 */
export function pickWeight(summary: GamePlaySummary | undefined, today: string): number {
  if (!summary?.lastPlayed) return 4;
  const d = daysSince(summary.lastPlayed, today);
  if (d < 14) return 0.5;
  return 1 + (Math.min(d, 730) / 730) * 3;
}

/**
 * Bonus de note : un jeu adoré sort plus souvent, un jeu boudé moins.
 * Sans note, rien ne change.
 */
export const RATING_FACTOR: Record<number, number> = { 1: 0.4, 2: 0.7, 3: 1, 4: 1.4, 5: 1.8 };
export const ratingFactor = (rating: number | undefined) => (rating ? (RATING_FACTOR[rating] ?? 1) : 1);

/** Pourquoi ce jeu : « Jamais joué », « Pas sorti depuis 8 mois »… */
export function pickReason(summary: GamePlaySummary | undefined, today: string): string {
  if (!summary?.lastPlayed) return 'Jamais joué';
  const d = daysSince(summary.lastPlayed, today);
  if (d >= 365) return 'Pas sorti depuis plus d’un an';
  if (d >= 60) return `Pas sorti depuis ${Math.floor(d / 30)} mois`;
  if (d <= 0) return 'Déjà joué aujourd’hui';
  if (d === 1) return 'Joué hier';
  return `Joué il y a ${d} jours`;
}

/**
 * Tire un jeu, pondéré par l'ancienneté de la dernière partie et la note. `previousId` n'est pas retiré deux fois de suite (sauf s'il est
 * seul). `random` renvoie un nombre dans [0, 1), comme Math.random.
 */
export function weightedPick(
  candidates: Candidate[],
  summaries: Map<ID, GamePlaySummary>,
  opts: { today: string; pure: boolean; previousId?: ID; random?: () => number },
): Candidate | undefined {
  const pool = candidates.length > 1 ? candidates.filter((c) => c.game.id !== opts.previousId) : candidates;
  if (pool.length === 0) return undefined;
  const weights = pool.map((c) => (opts.pure ? 1 : pickWeight(summaries.get(c.game.id), opts.today) * ratingFactor(c.game.rating)));
  const total = weights.reduce((a, b) => a + b, 0);
  let r = (opts.random ?? Math.random)() * total;
  for (const [i, w] of weights.entries()) {
    r -= w;
    if (r < 0) return pool[i];
  }
  return pool.at(-1);
}

// ---------------------------------------------------------------- URL

const positive = (v: string | null) => {
  const n = Number(v);
  return v && Number.isInteger(n) && n > 0 ? n : undefined;
};

export function criteriaFromParams(p: URLSearchParams): PickCriteria {
  return {
    players: positive(p.get('joueurs')),
    medium: mediumFromParam(p.get('type')),
    maxDuration: positive(p.get('duree')),
    tags: (p.get('tags') ?? '').split(',').map((t) => t.trim()).filter(Boolean),
    includeLent: p.get('pretes') === '1',
    pure: p.get('pur') === '1',
  };
}

export function criteriaToParams(c: PickCriteria): URLSearchParams {
  const p = new URLSearchParams();
  if (c.players) p.set('joueurs', String(c.players));
  const medium = mediumToParam(c.medium);
  if (medium) p.set('type', medium);
  if (c.maxDuration) p.set('duree', String(c.maxDuration));
  if (c.tags.length) p.set('tags', c.tags.join(','));
  if (c.includeLent) p.set('pretes', '1');
  if (c.pure) p.set('pur', '1');
  return p;
}
