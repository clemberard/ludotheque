import { describe, expect, it } from 'vitest';
import { demoDataset } from './demoData';
import { DataValidationError, parseDataset } from './validate';
import { applyOps, inverseOps, serialize, touchedCollections } from './ops';
import { migrate } from './migrate';
import type { Game } from './schema';

const T = '2026-12-01T10:00:00.000Z';

describe('parseDataset', () => {
  it('accepte les données de démo', () => {
    expect(() => parseDataset(demoDataset())).not.toThrow();
  });

  it('rejette une clé inconnue au lieu de la supprimer en silence', () => {
    const raw = demoDataset();
    (raw.games[0] as Record<string, unknown>).couleur = 'bleu';
    expect(() => parseDataset(raw)).toThrow(DataValidationError);
  });

  it('indique le fichier et le nom du jeu fautif', () => {
    const raw = demoDataset();
    const azulIndex = raw.games.findIndex((g) => g.id === 'g-azul');
    (raw.games[azulIndex] as Record<string, unknown>).minPlayers = -1;
    try {
      parseDataset(raw);
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(DataValidationError);
      const err = e as DataValidationError;
      expect(err.file).toBe('games.json');
      expect(err.issues[0]).toContain('« Azul »');
      expect(err.issues[0]).toContain('minPlayers');
    }
  });

  it('exige un jeu de base pour une extension', () => {
    const raw = demoDataset();
    const ext = raw.games.find((g) => g.kind === 'expansion')!;
    delete ext.baseGameId;
    expect(() => parseDataset(raw)).toThrow(/baseGameId/);
  });

  it('refuse des données plus récentes que l’application', () => {
    const raw = { ...demoDataset(), meta: { schemaVersion: 99 } };
    expect(() => parseDataset(raw)).toThrow(/plus récente/);
  });
});

describe('migrate', () => {
  it('ne change rien en version courante', () => {
    const raw = demoDataset();
    expect(migrate(raw, 1)).toEqual(raw);
  });
});

describe('applyOps', () => {
  const newGame: Game = { id: 'g-new', name: 'Ábaco', kind: 'base', status: 'owned', createdAt: T, updatedAt: T };

  it('ajoute, trie par nom (accents compris) et ne mute pas l’entrée', () => {
    const data = demoDataset();
    const before = data.games.length;
    const next = applyOps(data, [{ kind: 'upsert', collection: 'games', value: newGame }]);
    expect(data.games).toHaveLength(before);
    expect(next.games).toHaveLength(before + 1);
    const names = next.games.map((g) => g.name);
    // « Ábaco » est trié comme « Abaco » : juste avant « Ark Nova », pas à la fin après « Z ».
    expect(names.indexOf('Ábaco')).toBe(names.indexOf('Ark Nova') - 1);
    expect(next.plays).toBe(data.plays); // collection non touchée : même référence
  });

  it('est idempotent (rejouer après conflit ne duplique rien)', () => {
    const ops = [{ kind: 'upsert', collection: 'games', value: newGame } as const];
    const once = applyOps(demoDataset(), ops);
    const twice = applyOps(once, ops);
    expect(twice).toEqual(once);
  });

  it('supprime par id', () => {
    const next = applyOps(demoDataset(), [{ kind: 'delete', collection: 'plays', id: 'pl-1' }]);
    expect(next.plays.find((p) => p.id === 'pl-1')).toBeUndefined();
  });

  it('trie les parties par date', () => {
    const data = demoDataset();
    const dates = data.plays.map((p) => p.date);
    expect(dates).toEqual([...dates].sort());
  });

  it('liste les collections touchées', () => {
    expect(
      touchedCollections([
        { kind: 'delete', collection: 'plays', id: 'a' },
        { kind: 'delete', collection: 'plays', id: 'b' },
        { kind: 'upsert', collection: 'games', value: newGame },
      ]),
    ).toEqual(['plays', 'games']);
  });
});

describe('inverseOps', () => {
  const newGame: Game = { id: 'g-new', name: 'Nouveau', kind: 'base', status: 'owned', createdAt: T, updatedAt: T };

  it('annule une suppression', () => {
    const data = demoDataset();
    const ops = [{ kind: 'delete', collection: 'plays', id: 'pl-1' } as const];
    const restored = applyOps(applyOps(data, ops), inverseOps(data, ops));
    expect(restored.plays).toEqual(data.plays);
  });

  it('annule un ajout et une modification', () => {
    const data = demoDataset();
    const edited = { ...data.games[0]!, name: 'Renommé' };
    const ops = [
      { kind: 'upsert', collection: 'games', value: newGame } as const,
      { kind: 'upsert', collection: 'games', value: edited } as const,
    ];
    const restored = applyOps(applyOps(data, ops), inverseOps(data, ops));
    expect(restored.games).toEqual(data.games);
  });

  it('ignore la suppression d’un élément inexistant', () => {
    expect(inverseOps(demoDataset(), [{ kind: 'delete', collection: 'games', id: 'inconnu' }])).toEqual([]);
  });
});

describe('serialize', () => {
  it('indente sur 2 espaces, garde les accents et finit par un retour à la ligne', () => {
    expect(serialize([{ name: 'Pandémie' }])).toBe('[\n  {\n    "name": "Pandémie"\n  }\n]\n');
  });
});
