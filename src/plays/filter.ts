import type { Game, ID, Play, Player } from '../data/schema';
import { baseGameId } from '../stats/common';
import { normalize } from '../lib/text';

export interface PlayFilters {
  /** Texte libre : jeu, extension, joueur, lieu, notes. */
  q: string;
  /** Joueur présent à la partie. */
  player?: ID;
  /** Jeu de base (les parties avec ses extensions comptent). */
  game?: ID;
  location?: string;
  mode?: Play['mode'];
  /** Dates incluses, 'yyyy-mm-dd'. */
  from?: string;
  to?: string;
}

export const emptyPlayFilters: PlayFilters = { q: '' };

const MODES: Play['mode'][] = ['competitive', 'coop', 'teams'];
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Filtres ↔ paramètres d'URL (le retour arrière les conserve). */
export function playFiltersFromParams(params: URLSearchParams): PlayFilters {
  const mode = params.get('mode') as Play['mode'] | null;
  const date = (key: string) => {
    const v = params.get(key);
    return v && ISO_DATE.test(v) ? v : undefined;
  };
  return {
    q: params.get('q') ?? '',
    player: params.get('joueur') || undefined,
    game: params.get('jeu') || undefined,
    location: params.get('lieu') || undefined,
    mode: mode && MODES.includes(mode) ? mode : undefined,
    from: date('du'),
    to: date('au'),
  };
}

export function playFiltersToParams(filters: PlayFilters, base?: URLSearchParams): URLSearchParams {
  const params = new URLSearchParams(base);
  const entries: [string, string | undefined][] = [
    ['q', filters.q.trim() ? filters.q : undefined],
    ['joueur', filters.player],
    ['jeu', filters.game],
    ['lieu', filters.location],
    ['mode', filters.mode],
    ['du', filters.from],
    ['au', filters.to],
  ];
  for (const [key, value] of entries) {
    if (value) params.set(key, value);
    else params.delete(key);
  }
  return params;
}

/** Nombre de filtres actifs, hors recherche texte. */
export function activeFilterCount(filters: PlayFilters): number {
  return [filters.player, filters.game, filters.location, filters.mode, filters.from, filters.to].filter(Boolean).length;
}

export function hasFilters(filters: PlayFilters): boolean {
  return !!filters.q.trim() || activeFilterCount(filters) > 0;
}

/** Applique les filtres. Conserve l'ordre d'entrée. */
export function filterPlays(plays: Play[], filters: PlayFilters, games: Game[], players: Player[]): Play[] {
  const gamesById = new Map(games.map((g) => [g.id, g]));
  const playersById = new Map(players.map((p) => [p.id, p]));
  const q = normalize(filters.q.trim());
  const location = filters.location ? normalize(filters.location) : undefined;

  return plays.filter((p) => {
    if (filters.from && p.date < filters.from) return false;
    if (filters.to && p.date > filters.to) return false;
    if (filters.mode && p.mode !== filters.mode) return false;
    if (filters.player && !p.participants.some((x) => x.playerId === filters.player)) return false;
    if (filters.game && baseGameId(p, gamesById) !== filters.game && p.gameId !== filters.game) return false;
    if (location && normalize(p.location ?? '') !== location) return false;
    if (q) {
      const text = [
        gamesById.get(p.gameId)?.name,
        ...(p.expansionIds ?? []).map((id) => gamesById.get(id)?.name),
        p.location,
        p.notes,
        ...p.participants.map((x) => playersById.get(x.playerId)?.name),
      ].join(' ');
      if (!normalize(text).includes(q)) return false;
    }
    return true;
  });
}
