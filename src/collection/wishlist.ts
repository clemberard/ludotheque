import type { Game, ID, WishPriority } from '../data/schema';
import { compareText } from '../lib/text';
import { formatPrice } from '../lib/format';

/** Liste d'envies, à partager avec la famille (Noël, anniversaires…). */

export const priorityLabel: Record<WishPriority, string> = {
  high: 'Très envie',
  medium: 'Envie',
  low: 'Pourquoi pas',
};

const PRIORITIES: WishPriority[] = ['high', 'medium', 'low'];
/** Sans priorité : rangé avec « Envie ». */
const priorityOf = (g: Game): WishPriority => g.wish?.priority ?? 'medium';

export interface WishItem {
  game: Game;
  /** Jeu de base d'une extension. */
  base?: Game;
  priority: WishPriority;
}

export interface WishGroup {
  priority: WishPriority;
  items: WishItem[];
}

/** Jeux et extensions de la liste d'envies, par priorité puis par nom. */
export function wishlist(games: Game[]): WishGroup[] {
  const byId = new Map<ID, Game>(games.map((g) => [g.id, g]));
  const items = games
    .filter((g) => g.status === 'wishlist')
    .map((g) => ({ game: g, base: g.baseGameId ? byId.get(g.baseGameId) : undefined, priority: priorityOf(g) }))
    .sort((a, b) => compareText(a.game.name, b.game.name));
  return PRIORITIES.map((priority) => ({ priority, items: items.filter((i) => i.priority === priority) })).filter((g) => g.items.length);
}

/** Précisions affichées sous le nom : extension de…, plateforme. */
export function wishDetails(item: WishItem): string {
  const platform = item.game.platform ?? item.base?.platform;
  return [item.base && `extension de ${item.base.name}`, platform].filter(Boolean).join(' · ');
}

/** Texte prêt à coller dans un message. */
export function wishlistText(groups: WishGroup[], title = 'Ma liste d’envies'): string {
  const lines = [`🎁 ${title}`];
  for (const g of groups) {
    lines.push('', `${g.priority === 'high' ? '★★★' : g.priority === 'medium' ? '★★' : '★'} ${priorityLabel[g.priority]}`);
    for (const item of g.items) {
      const details = wishDetails(item);
      const price = item.game.wish?.price;
      let line = `• ${item.game.name}`;
      if (details) line += ` (${details})`;
      if (price !== undefined) line += ` · environ ${formatPrice(price)}`;
      lines.push(line);
      if (item.game.wish?.url) lines.push(`  ${item.game.wish.url}`);
    }
  }
  return lines.join('\n');
}
