import { describe, expect, it } from 'vitest';
import { demoDataset } from '../data/demoData';
import { buildGame, deleteBlocker, emptyGameForm, findDuplicate, gameToForm, lendGame, nextGameForm, returnGame, suggestions, type GameFormValues } from './games';
import type { Game } from '../data/schema';

const NOW = '2026-12-01T10:00:00.000Z';
const data = demoDataset();
const ctx = { id: 'g-new', now: NOW, games: data.games };
const form = (patch: Partial<GameFormValues>): GameFormValues => ({ ...emptyGameForm(), ...patch });
const ok = (r: ReturnType<typeof buildGame>): Game => {
  if ('errors' in r) throw new Error(JSON.stringify(r.errors));
  return r.game;
};

describe('buildGame', () => {
  it('seul le nom est obligatoire, et le JSON reste minimal', () => {
    expect(ok(buildGame(form({ name: '  Brass  ' }), ctx))).toEqual({
      id: 'g-new',
      name: 'Brass',
      kind: 'base',
      status: 'owned',
      createdAt: NOW,
      updatedAt: NOW,
    });
    expect(buildGame(form({ name: ' ' }), ctx)).toEqual({ errors: { name: 'Le nom est obligatoire.' } });
  });

  it('convertit les nombres, accepte la virgule dans le prix, dédoublonne les tags', () => {
    const g = ok(
      buildGame(
        form({ name: 'Brass', minPlayers: '2', maxPlayers: '4', playTimeMin: '120', purchasePrice: '54,90', purchaseDate: '2026-11-01', tags: ['Eco', 'eco', 'lourd'] }),
        ctx,
      ),
    );
    expect(g).toMatchObject({ minPlayers: 2, maxPlayers: 4, playTimeMin: 120, purchase: { date: '2026-11-01', price: 54.9 }, tags: ['Eco', 'lourd'] });
  });

  it('signale les erreurs par champ', () => {
    const r = buildGame(form({ name: 'X', minPlayers: '5', maxPlayers: '2', year: '2,5', purchasePrice: 'gratuit' }), ctx);
    expect(r).toEqual({
      errors: {
        maxPlayers: 'Doit être supérieur ou égal au minimum.',
        year: 'Nombre entier attendu.',
        purchasePrice: 'Prix invalide.',
      },
    });
  });

  it('refuse une URL d’image invalide', () => {
    const r = buildGame(form({ name: 'X', imageUrl: 'pas une url' }), ctx);
    expect('errors' in r && r.errors.imageUrl).toMatch(/Adresse d’image invalide/);
  });

  it('extension : exige un jeu de base valide', () => {
    expect(buildGame(form({ name: 'Ext', kind: 'expansion' }), ctx)).toMatchObject({ errors: { baseGameId: 'Choisis le jeu de base.' } });
    expect(buildGame(form({ name: 'Ext', kind: 'expansion', baseGameId: 'g-7wd-pantheon' }), ctx)).toMatchObject({
      errors: { baseGameId: 'Le jeu de base ne peut pas être une extension.' },
    });
    expect(ok(buildGame(form({ name: 'Ext', kind: 'expansion', baseGameId: 'g-azul' }), ctx))).toMatchObject({ kind: 'expansion', baseGameId: 'g-azul' });
  });

  it('un jeu qui a des extensions ne peut pas devenir une extension', () => {
    const duel = data.games.find((g) => g.id === 'g-7wd')!;
    const r = buildGame({ ...gameToForm(duel), kind: 'expansion', baseGameId: 'g-azul' }, { ...ctx, id: duel.id, existing: duel });
    expect('errors' in r && r.errors.kind).toBeTruthy();
  });

  it('modifier un jeu conserve createdAt, le prêt et la photo', () => {
    const codenames = data.games.find((g) => g.id === 'g-codenames')!;
    const g = ok(
      buildGame({ ...gameToForm(codenames), notes: 'Top' }, { ...ctx, id: codenames.id, existing: codenames, photoPath: 'photos/games/g-codenames.webp' }),
    );
    expect(g).toEqual({ ...codenames, notes: 'Top', photoPath: 'photos/games/g-codenames.webp', updatedAt: NOW });
  });

  it('gameToForm → buildGame est sans perte', () => {
    for (const game of data.games) {
      const g = ok(buildGame(gameToForm(game), { ...ctx, id: game.id, existing: game, photoPath: game.photoPath, now: game.updatedAt }));
      expect(g).toEqual(game);
    }
  });
});

describe('prêts et suppression', () => {
  const azul = data.games.find((g) => g.id === 'g-azul')!;

  it('prêter puis rendre', () => {
    const lent = lendGame(azul, ' Julie ', '2026-12-01', NOW, 'p-julie');
    expect(lent.loan).toEqual({ to: 'Julie', playerId: 'p-julie', since: '2026-12-01' });
    expect(returnGame(lent, '2026-12-10', NOW).loan).toEqual({ to: 'Julie', playerId: 'p-julie', since: '2026-12-01', returnedAt: '2026-12-10' });
  });

  it('bloque la suppression d’un jeu joué ou ayant des extensions', () => {
    expect(deleteBlocker(azul, data)).toMatch(/2 parties/);
    expect(deleteBlocker(data.games.find((g) => g.id === 'g-7wd-pantheon')!, data)).toMatch(/1 partie/);
    expect(deleteBlocker(data.games.find((g) => g.id === 'g-terraforming')!, data)).toBeUndefined();
    const noPlays = { ...data, plays: [] };
    expect(deleteBlocker(data.games.find((g) => g.id === 'g-7wd')!, noPlays)).toMatch(/extension/);
  });

  it('suggestions d’autocomplétion', () => {
    const s = suggestions(data.games);
    expect(s.publishers).toContain('Iello');
    expect(s.tags).toContain('coopératif');
    expect(s.borrowers).toEqual(['Thomas']);
  });
});

describe('saisie en série', () => {
  it('findDuplicate ignore accents, casse et le jeu lui-même', () => {
    expect(findDuplicate(data.games, ' AZUL ')?.id).toBe('g-azul');
    expect(findDuplicate(data.games, 'Azul', 'g-azul')).toBeUndefined();
    expect(findDuplicate(data.games, '')).toBeUndefined();
  });

  it('nextGameForm garde ce qui se répète et vide le reste', () => {
    const prev = {
      ...emptyGameForm(),
      name: 'Azul',
      publisher: 'Plan B',
      minPlayers: '2',
      status: 'wishlist' as const,
      purchasePlace: 'Philibert',
      tags: ['familial'],
      notes: 'x',
    };
    expect(nextGameForm(prev)).toEqual({ ...emptyGameForm(), publisher: 'Plan B', status: 'wishlist', purchasePlace: 'Philibert', tags: ['familial'] });
  });
});
