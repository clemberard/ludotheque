import type { Game } from '../data/schema';

const euros = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });

export function formatPrice(price: number | undefined): string {
  return price === undefined ? '—' : euros.format(price);
}

export function formatDuration(minutes: number | undefined): string {
  if (!minutes) return '—';
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`;
}

export function formatPlayers(game: Pick<Game, 'minPlayers' | 'maxPlayers'>): string {
  const { minPlayers: min, maxPlayers: max } = game;
  if (!min && !max) return '—';
  if (min && max) return min === max ? `${min} joueur${min > 1 ? 's' : ''}` : `${min} à ${max} joueurs`;
  return min ? `${min}+ joueurs` : `jusqu’à ${max} joueurs`;
}

export const plural = (n: number, word: string, pluralWord = `${word}s`) => `${n} ${n > 1 ? pluralWord : word}`;

export const statusLabel: Record<Game['status'], string> = {
  owned: 'Dans ma collection',
  wishlist: 'Liste d’envies',
  sold: 'Vendu',
  given: 'Donné',
};

export const scoringLabel: Record<NonNullable<Game['scoring']>, string> = {
  high: 'Le score le plus haut gagne',
  low: 'Le score le plus bas gagne',
  none: 'Pas de score',
};
