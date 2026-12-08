import type { Game, ID, Play } from '../data/schema';
import { compareText, normalize } from '../lib/text';
import { mediumFromParam, mediumToParam, type MediumFilter } from './medium';

/** Résumé des parties d'un jeu (de base ou extension). */
export interface GamePlaySummary {
  playCount: number;
  lastPlayed?: string; // yyyy-mm-dd
}

/**
 * Nombre de parties et dernière partie par jeu.
 * Une partie compte pour son jeu de base et pour chaque extension utilisée.
 */
export function playSummaries(plays: Play[]): Map<ID, GamePlaySummary> {
  const map = new Map<ID, GamePlaySummary>();
  const add = (id: ID, date: string) => {
    const s = map.get(id) ?? { playCount: 0 };
    s.playCount++;
    if (!s.lastPlayed || date > s.lastPlayed) s.lastPlayed = date;
    map.set(id, s);
  };
  for (const p of plays) {
    add(p.gameId, p.date);
    for (const ext of new Set(p.expansionIds ?? [])) add(ext, p.date);
  }
  return map;
}

/** Un prêt est en cours s'il existe et n'a pas de date de retour. */
export const isLent = (g: Pick<Game, 'loan'>) => !!g.loan && !g.loan.returnedAt;

export type StatusFilter = Game['status'] | 'all';
export type SortKey = 'name' | 'lastPlayed' | 'playCount' | 'purchaseDate' | 'added' | 'rating' | 'priority';

export interface LibraryFilters {
  q: string;
  status: StatusFilter;
  /** Jeux de société, jeux vidéo ou tout. */
  medium: MediumFilter;
  /** Jeux vidéo d'une plateforme. */
  platform?: string;
  /** « Jouable à N joueurs ». */
  players?: number;
  /** Durée max en minutes. */
  maxDuration?: number;
  neverPlayed: boolean;
  lent: boolean;
  sort: SortKey;
}

export const defaultFilters: LibraryFilters = {
  q: '',
  status: 'owned',
  medium: 'all',
  neverPlayed: false,
  lent: false,
  sort: 'name',
};

const STATUSES: StatusFilter[] = ['owned', 'wishlist', 'sold', 'given', 'all'];
const SORTS: SortKey[] = ['name', 'lastPlayed', 'playCount', 'purchaseDate', 'added', 'rating', 'priority'];

const positive = (v: string | null) => {
  const n = Number(v);
  return v && Number.isInteger(n) && n > 0 ? n : undefined;
};

/** Filtres ↔ paramètres d'URL (le retour arrière conserve la recherche). */
export function filtersFromParams(params: URLSearchParams): LibraryFilters {
  const status = params.get('statut') as StatusFilter | null;
  const sort = params.get('tri') as SortKey | null;
  return {
    q: params.get('q') ?? '',
    status: status && STATUSES.includes(status) ? status : defaultFilters.status,
    medium: mediumFromParam(params.get('type')),
    platform: params.get('plateforme') || undefined,
    players: positive(params.get('joueurs')),
    maxDuration: positive(params.get('duree')),
    neverPlayed: params.get('jamais') === '1',
    lent: params.get('prete') === '1',
    sort: sort && SORTS.includes(sort) ? sort : defaultFilters.sort,
  };
}

export function filtersToParams(f: LibraryFilters): URLSearchParams {
  const p = new URLSearchParams();
  if (f.q) p.set('q', f.q);
  if (f.status !== defaultFilters.status) p.set('statut', f.status);
  const medium = mediumToParam(f.medium);
  if (medium) p.set('type', medium);
  if (f.platform && f.medium === 'video') p.set('plateforme', f.platform);
  if (f.players) p.set('joueurs', String(f.players));
  if (f.maxDuration) p.set('duree', String(f.maxDuration));
  if (f.neverPlayed) p.set('jamais', '1');
  if (f.lent) p.set('prete', '1');
  if (f.sort !== defaultFilters.sort) p.set('tri', f.sort);
  return p;
}

export function activeFilterCount(f: LibraryFilters): number {
  return [f.status !== defaultFilters.status, !!f.players, !!f.maxDuration, f.neverPlayed, f.lent].filter(Boolean).length;
}

const priorityRank = (g: Game) => ({ high: 0, medium: 1, low: 2 })[g.wish?.priority ?? 'medium'];

function matchesQuery(g: Game, q: string): boolean {
  if (!q) return true;
  const haystack = normalize([g.name, g.publisher ?? '', g.platform ?? '', ...(g.tags ?? [])].join(' '));
  return normalize(q)
    .split(/\s+/)
    .every((word) => haystack.includes(word));
}

/**
 * Jeux de base filtrés et triés. Les extensions n'apparaissent pas dans la
 * grille (elles sont sur la fiche du jeu de base), mais la recherche texte
 * trouve le jeu de base via le nom de ses extensions.
 */
export function filterGames(games: Game[], summaries: Map<ID, GamePlaySummary>, f: LibraryFilters): Game[] {
  const expansionsByBase = new Map<ID, Game[]>();
  for (const g of games) {
    if (g.kind === 'expansion' && g.baseGameId) {
      expansionsByBase.set(g.baseGameId, [...(expansionsByBase.get(g.baseGameId) ?? []), g]);
    }
  }

  const result = games.filter((g) => {
    if (g.kind !== 'base') return false;
    if (f.status !== 'all' && g.status !== f.status) return false;
    if (f.medium !== 'all' && (g.medium ?? 'board') !== f.medium) return false;
    if (f.medium === 'video' && f.platform && normalize(g.platform ?? '') !== normalize(f.platform)) return false;
    if (f.q && !matchesQuery(g, f.q) && !(expansionsByBase.get(g.id) ?? []).some((e) => matchesQuery(e, f.q))) return false;
    if (f.players) {
      // Un jeu sans nombre de joueurs renseigné n'est pas retenu : on ne peut pas savoir.
      const min = g.minPlayers ?? g.maxPlayers;
      const max = g.maxPlayers ?? g.minPlayers;
      if (min === undefined || max === undefined || f.players < min || f.players > max) return false;
    }
    if (f.maxDuration && (g.playTimeMin === undefined || g.playTimeMin > f.maxDuration)) return false;
    if (f.neverPlayed && (summaries.get(g.id)?.playCount ?? 0) > 0) return false;
    if (f.lent && !isLent(g)) return false;
    return true;
  });

  const byName = (a: Game, b: Game) => compareText(a.name, b.name);
  const count = (g: Game) => summaries.get(g.id)?.playCount ?? 0;
  const last = (g: Game) => summaries.get(g.id)?.lastPlayed ?? '';
  const bought = (g: Game) => g.purchase?.date ?? '';
  // Les valeurs absentes vont toujours à la fin.
  const desc = (a: string, b: string) => (a === b ? 0 : !a ? 1 : !b ? -1 : a < b ? 1 : -1);

  const sorters: Record<SortKey, (a: Game, b: Game) => number> = {
    name: byName,
    playCount: (a, b) => count(b) - count(a) || byName(a, b),
    lastPlayed: (a, b) => desc(last(a), last(b)) || byName(a, b),
    purchaseDate: (a, b) => desc(bought(a), bought(b)) || byName(a, b),
    added: (a, b) => desc(a.createdAt, b.createdAt) || byName(a, b),
    // Mieux notés d'abord, les jeux sans note à la fin.
    rating: (a, b) => (b.rating ?? 0) - (a.rating ?? 0) || byName(a, b),
    // Liste d'envies : « Très envie » d'abord (sans priorité = « Envie »).
    priority: (a, b) => priorityRank(a) - priorityRank(b) || byName(a, b),
  };
  return result.sort(sorters[f.sort]);
}
