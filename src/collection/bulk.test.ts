import { describe, expect, it } from 'vitest';
import { demoDataset } from '../data/demoData';
import { buildBulkGames, bulkCommitMessage, defaultBulkOptions, parseGameLine, parseGameList, selectedByDefault } from './bulk';

const NOW = '2026-12-02T10:00:00.000Z';
const data = demoDataset();

describe('parseGameLine', () => {
  it('ligne vide → rien', () => {
    expect(parseGameLine('   ')).toBeUndefined();
  });

  it('nom seul', () => {
    expect(parseGameLine('  Brass : Birmingham ')).toEqual({ name: 'Brass : Birmingham', tags: [] });
  });

  it('syntaxe complète, dans n’importe quel ordre', () => {
    expect(parseGameLine('Azul 2-4 45\' (2017) 34,90 € #familial #abstrait')).toEqual({
      name: 'Azul',
      minPlayers: 2,
      maxPlayers: 4,
      playTimeMin: 45,
      year: 2017,
      price: 34.9,
      tags: ['familial', 'abstrait'],
    });
    expect(parseGameLine('Azul (2017) 45 min 2–4 j')).toMatchObject({ name: 'Azul', minPlayers: 2, maxPlayers: 4, playTimeMin: 45, year: 2017 });
  });

  it('formats de durée et de joueurs', () => {
    expect(parseGameLine('Brass 1h30')).toMatchObject({ playTimeMin: 90 });
    expect(parseGameLine('Brass 2h')).toMatchObject({ playTimeMin: 120 });
    expect(parseGameLine('Brass 60’')).toMatchObject({ playTimeMin: 60 });
    expect(parseGameLine('Patchwork 2j')).toMatchObject({ name: 'Patchwork', minPlayers: 2, maxPlayers: 2 });
    expect(parseGameLine('Onirim solo')).toMatchObject({ name: 'Onirim', minPlayers: 1, maxPlayers: 1 });
    expect(parseGameLine('Codenames 2 à 8 joueurs')).toMatchObject({ minPlayers: 2, maxPlayers: 8 });
    expect(parseGameLine('X 5-2')).toMatchObject({ minPlayers: 2, maxPlayers: 5 });
  });

  it('ne découpe pas les nombres qui font partie du nom', () => {
    expect(parseGameLine('7 Wonders')).toEqual({ name: '7 Wonders', tags: [] });
    expect(parseGameLine('7 Wonders Duel 2j 30\'')).toMatchObject({ name: '7 Wonders Duel', minPlayers: 2, playTimeMin: 30 });
    expect(parseGameLine('1830')).toEqual({ name: '1830', tags: [] });
    expect(parseGameLine('Unlock! 2')).toEqual({ name: 'Unlock! 2', tags: [] });
  });

  it('retire les puces et séparateurs, garde les accents', () => {
    expect(parseGameLine('- Pandémie 2-4')).toMatchObject({ name: 'Pandémie' });
    expect(parseGameLine('• Les Aventuriers du Rail – 2-5')).toMatchObject({ name: 'Les Aventuriers du Rail', minPlayers: 2 });
    expect(parseGameLine('3. Splendor')).toMatchObject({ name: 'Splendor' });
  });

  it('tags avec _ pour les espaces, dédoublonnés', () => {
    expect(parseGameLine('Azul #jeu_de_tuiles #Famille #famille')?.tags).toEqual(['jeu de tuiles', 'Famille']);
  });

  it('infos sans nom → nom vide', () => {
    expect(parseGameLine('#coop 2-4')).toMatchObject({ name: '', minPlayers: 2 });
  });
});

describe('parseGameList', () => {
  it('numérote les lignes, signale doublons et noms manquants', () => {
    const rows = parseGameList('Brass\n\nazul\nBrass 2-4\n#seul', data.games);
    expect(rows.map((r) => [r.line, r.parsed.name, r.duplicate, r.error])).toEqual([
      [1, 'Brass', undefined, undefined],
      [3, 'azul', 'collection', undefined],
      [4, 'Brass', 'batch', undefined],
      [5, '', undefined, 'Nom manquant.'],
    ]);
    expect(rows[1]!.existing?.id).toBe('g-azul');
    expect(rows.map(selectedByDefault)).toEqual([true, false, false, false]);
  });
});

describe('buildBulkGames', () => {
  it('crée des jeux valides avec les options communes', () => {
    let n = 0;
    const rows = parseGameList('Brass 2-4 #lourd\nRoot 2-4 34,90 €', data.games);
    const { games, errors } = buildBulkGames(
      rows,
      { status: 'owned', purchaseDate: '2026-11-30', purchasePlace: 'Philibert', tags: ['Noël'] },
      { now: NOW, games: data.games, newId: () => `g-${++n}` },
    );
    expect(errors).toEqual([]);
    expect(games).toEqual([
      {
        id: 'g-1',
        name: 'Brass',
        kind: 'base',
        minPlayers: 2,
        maxPlayers: 4,
        status: 'owned',
        purchase: { date: '2026-11-30', place: 'Philibert' },
        tags: ['lourd', 'Noël'],
        createdAt: NOW,
        updatedAt: NOW,
      },
      expect.objectContaining({ id: 'g-2', name: 'Root', purchase: { date: '2026-11-30', price: 34.9, place: 'Philibert' } }),
    ]);
  });

  it('liste d’envies : pas de date ni de lieu d’achat', () => {
    const { games } = buildBulkGames(
      parseGameList('Brass', []),
      { ...defaultBulkOptions, status: 'wishlist', purchaseDate: '2026-11-30', purchasePlace: 'Philibert' },
      { now: NOW, games: [], newId: () => 'g-1' },
    );
    expect(games[0]).toMatchObject({ status: 'wishlist' });
    expect(games[0]!.purchase).toBeUndefined();
  });

  it('renvoie les erreurs ligne par ligne', () => {
    const { games, errors } = buildBulkGames(parseGameList('Vieux (1850)\n#x', []), defaultBulkOptions, { now: NOW, games: [], newId: () => 'g' });
    expect(games).toHaveLength(1);
    expect(errors.map((e) => [e.row.line, e.message])).toEqual([[2, 'Nom manquant.']]);
  });

  it('message de commit', () => {
    const g = (name: string) => ({ ...data.games[0]!, name });
    expect(bulkCommitMessage([g('A')])).toBe('Jeu ajouté : A');
    expect(bulkCommitMessage([g('A'), g('B')])).toBe('Jeux ajoutés : A, B');
    expect(bulkCommitMessage([g('A'), g('B'), g('C'), g('D')])).toBe('Jeux ajoutés : 4 jeux');
  });
});
