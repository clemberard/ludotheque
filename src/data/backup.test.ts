import { describe, expect, it } from 'vitest';
import { buildBackup, importOps, parseBackup } from './backup';
import { demoDataset } from './demoData';
import { applyOps } from './ops';
import { DataValidationError } from './validate';

describe('sauvegarde', () => {
  it('fait l’aller-retour export → import', () => {
    const data = demoDataset();
    const text = JSON.stringify(buildBackup(data));
    expect(parseBackup(text)).toEqual(data);
  });

  it('refuse un fichier qui n’est pas une sauvegarde', () => {
    expect(() => parseBackup('{"foo": 1}')).toThrow(DataValidationError);
    expect(() => parseBackup('pas du json')).toThrow(/JSON mal formé/);
  });

  it('refuse une sauvegarde aux données invalides', () => {
    const backup = buildBackup(demoDataset());
    (backup.games as { name: string }[])[0]!.name = '';
    expect(() => parseBackup(JSON.stringify(backup))).toThrow(DataValidationError);
  });

  it('importer remplace exactement les données, avec un minimum d’ops', () => {
    const current = demoDataset();
    const incoming = demoDataset();
    incoming.games = incoming.games.filter((g) => g.id !== 'g-ark'); // supprimé
    incoming.games[0] = { ...incoming.games[0]!, notes: 'modifié' }; // modifié
    incoming.players.push({ id: 'p-new', name: 'Zoé' }); // ajouté

    const { ops, summary } = importOps(current, incoming);
    expect(summary).toMatchObject({ added: 1, updated: 1, removed: 1 });
    expect(ops).toHaveLength(3);
    expect(applyOps(current, ops)).toEqual(applyOps(incoming, []));
  });

  it('importer la même chose ne produit aucune op', () => {
    expect(importOps(demoDataset(), demoDataset()).ops).toEqual([]);
  });
});
