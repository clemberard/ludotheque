import type { Game, GameMedium, ID, Play } from '../data/schema';
import { distinctValues } from '../lib/text';

/**
 * Jeux de société et jeux vidéo. Un jeu sans `medium` est un jeu de société.
 * Une extension (un DLC pour un jeu vidéo) suit toujours son jeu de base.
 */

export type MediumFilter = 'all' | GameMedium;

export const isVideo = (g: Pick<Game, 'medium'>) => g.medium === 'video';

/** Un jeu dématérialisé ne se prête pas. */
export const isLendable = (g: Pick<Game, 'format'>) => g.format !== 'digital';

export function mediumOf(game: Game, gamesById: Map<ID, Game>): GameMedium {
  const base = game.kind === 'expansion' && game.baseGameId ? gamesById.get(game.baseGameId) : undefined;
  return (base ?? game).medium ?? 'board';
}

export function matchesMedium(game: Game, gamesById: Map<ID, Game>, filter: MediumFilter): boolean {
  return filter === 'all' || mediumOf(game, gamesById) === filter;
}

export const hasVideoGames = (games: Game[]) => games.some(isVideo);

/** Plateformes déjà saisies, puis les plus courantes. */
const COMMON_PLATFORMS = ['Switch', 'Switch 2', 'PS5', 'PS4', 'Xbox Series', 'PC'];

export function platformSuggestions(games: Game[]): string[] {
  const used = distinctValues(games.map((g) => g.platform));
  return [...used, ...COMMON_PLATFORMS.filter((p) => !used.includes(p))];
}

export function platformsOf(games: Game[]): string[] {
  return distinctValues(games.filter((g) => g.kind === 'base').map((g) => g.platform));
}

export const mediumLabel: Record<GameMedium, string> = { board: 'Jeu de société', video: 'Jeu vidéo' };

export const mediumOptions: { value: MediumFilter; label: string }[] = [
  { value: 'all', label: 'Tout' },
  { value: 'board', label: 'Société' },
  { value: 'video', label: 'Vidéo' },
];

// ---------------------------------------------------------------- URL

const PARAM: Record<GameMedium, string> = { board: 'societe', video: 'video' };

export function mediumFromParam(v: string | null): MediumFilter {
  if (v === PARAM.board) return 'board';
  if (v === PARAM.video) return 'video';
  return 'all';
}

export const mediumToParam = (m: MediumFilter): string | undefined => (m === 'all' ? undefined : PARAM[m]);

// -------------------------------------------------------------- stats

/**
 * Jeux et parties d'un seul support, pour les statistiques. Une partie suit
 * le support de son jeu (une soirée Mario Kart ne gonfle pas le classement
 * des jeux de société).
 */
export function filterByMedium(games: Game[], plays: Play[], medium: MediumFilter): { games: Game[]; plays: Play[] } {
  if (medium === 'all') return { games, plays };
  const gamesById = new Map(games.map((g) => [g.id, g]));
  return {
    games: games.filter((g) => matchesMedium(g, gamesById, medium)),
    plays: plays.filter((p) => {
      const g = gamesById.get(p.gameId);
      return g ? matchesMedium(g, gamesById, medium) : medium === 'board';
    }),
  };
}
