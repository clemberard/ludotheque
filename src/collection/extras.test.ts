import { describe, expect, it } from 'vitest';
import { demoDataset } from '../data/demoData';
import { gameSchema, type Game } from '../data/schema';
import { buildGame, emptyGameForm, gameToForm, rateGame, type GameFormValues } from './games';
import { defaultFilters, filterGames, playSummaries } from './library';
import { ratingFactor, weightedPick, type Candidate } from './pick';
import { wishlist, wishlistText } from './wishlist';
import { formatPrice } from '../lib/format';

const NOW = '2026-12-01T10:00:00.000Z';
const data = demoDataset();
const byId = new Map(data.games.map((g) => [g.id, g]));
const ctx = { id: 'g-new', now: NOW, games: data.games };
const form = (patch: Partial<GameFormValues>): GameFormValues => ({ ...emptyGameForm(), ...patch });
const ok = (r: ReturnType<typeof buildGame>): Game => {
  if ('errors' in r) throw new Error(JSON.stringify(r.errors));
  return r.game;
};

describe('note', () => {
  it('se saisit dans le formulaire et se retire', () => {
    const g = ok(buildGame(form({ name: 'Brass', rating: 4 }), ctx));
    expect(g.rating).toBe(4);
    expect(gameToForm(g).rating).toBe(4);
    expect(ok(buildGame(form({ name: 'Brass', rating: 0 }), ctx))).not.toHaveProperty('rating');
  });

  it('se change d’un geste depuis la fiche', () => {
    const azul = byId.get('g-azul')!;
    expect(rateGame(azul, 3, NOW)).toMatchObject({ rating: 3, updatedAt: NOW });
    expect(rateGame(azul, undefined, NOW)).not.toHaveProperty('rating');
  });

  it('est bornée de 1 à 5 par le schéma', () => {
    const base = { id: 'x', name: 'X', kind: 'base', status: 'owned', createdAt: NOW, updatedAt: NOW } as const;
    expect(gameSchema.safeParse({ ...base, rating: 6 }).success).toBe(false);
    expect(gameSchema.safeParse({ ...base, rating: 2.5 }).success).toBe(false);
  });

  it('tri « mieux notés », les jeux sans note à la fin', () => {
    const names = filterGames(data.games, playSummaries(data.plays), { ...defaultFilters, sort: 'rating' }).map((g) => g.name);
    expect(names.slice(0, 2)).toEqual(['Azul', 'Mario Kart 8 Deluxe']);
    expect(names.at(-1)).toBe('Terraforming Mars');
  });

  it('un jeu adoré sort plus souvent au tirage', () => {
    expect(ratingFactor(5)).toBeGreaterThan(ratingFactor(undefined));
    expect(ratingFactor(1)).toBeLessThan(1);
    const c = (id: string, rating?: number): Candidate => ({ game: { ...byId.get('g-azul')!, id, rating }, missing: [] });
    const pool = [c('adore', 5), c('bof', 1)];
    let adore = 0;
    for (let i = 0; i < 100; i++) {
      const r = i / 100;
      if (weightedPick(pool, new Map(), { today: '2026-12-08', pure: false, random: () => r })?.game.id === 'adore') adore++;
    }
    expect(adore).toBe(82); // 1,8 / (1,8 + 0,4)
  });
});

describe('liste d’envies', () => {
  it('garde priorité, prix et lien tant que le jeu est une envie', () => {
    const g = ok(buildGame(form({ name: 'Brass', status: 'wishlist', wishPriority: 'high', wishPrice: '54,90', wishUrl: 'https://boutique.example/brass' }), ctx));
    expect(g.wish).toEqual({ priority: 'high', price: 54.9, url: 'https://boutique.example/brass' });
    expect(gameToForm(g)).toMatchObject({ wishPriority: 'high', wishPrice: '54,9', wishUrl: 'https://boutique.example/brass' });
    // Acheté : les infos d'envie disparaissent.
    expect(ok(buildGame({ ...gameToForm(g), status: 'owned' }, ctx))).not.toHaveProperty('wish');
  });

  it('signale un prix ou un lien invalides', () => {
    expect(buildGame(form({ name: 'X', status: 'wishlist', wishPrice: 'cher' }), ctx)).toEqual({ errors: { wishPrice: 'Prix invalide.' } });
    expect(buildGame(form({ name: 'X', status: 'wishlist', wishUrl: 'boutique' }), ctx)).toEqual({
      errors: { wishUrl: 'Lien invalide (doit commencer par https://).' },
    });
  });

  it('groupe par priorité, extensions et jeux vidéo compris', () => {
    const groups = wishlist(data.games);
    expect(groups.map((g) => [g.priority, g.items.map((i) => i.game.name)])).toEqual([
      ['high', ['Ark Nova', 'Super Mario Bros. Wonder']],
      ['medium', ['Cascadia']],
      ['low', ['7 Wonders Duel – Agora']],
    ]);
  });

  it('donne un texte prêt à envoyer', () => {
    const text = wishlistText(wishlist(data.games));
    expect(text.split('\n')).toEqual([
      '🎁 Ma liste d’envies',
      '',
      '★★★ Très envie',
      `• Ark Nova · environ ${formatPrice(59.9)}`,
      `• Super Mario Bros. Wonder (Switch) · environ ${formatPrice(49.99)}`,
      '',
      '★★ Envie',
      `• Cascadia · environ ${formatPrice(34.9)}`,
      '',
      '★ Pourquoi pas',
      `• 7 Wonders Duel – Agora (extension de 7 Wonders Duel) · environ ${formatPrice(15.0)}`,
    ]);
  });
});
