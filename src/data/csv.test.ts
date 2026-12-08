import { describe, expect, it } from 'vitest';
import { demoDataset } from './demoData';
import { csvCell, gamesCsv, participationsCsv, playsCsv, toCsv } from './csv';

const { games, plays, players } = demoDataset();
const lines = (csv: string) => csv.replace(/^﻿/, '').trimEnd().split('\r\n');

describe('csvCell', () => {
  it('échappe guillemets, séparateurs et retours à la ligne', () => {
    expect(csvCell('simple')).toBe('simple');
    expect(csvCell('a;b')).toBe('"a;b"');
    expect(csvCell('dit "oui"')).toBe('"dit ""oui"""');
    expect(csvCell('ligne 1\nligne 2')).toBe('"ligne 1\nligne 2"');
  });

  it('neutralise les formules (injection CSV)', () => {
    expect(csvCell('=HYPERLINK("http://x")')).toBe(`"'=HYPERLINK(""http://x"")"`);
    expect(csvCell('+33 6')).toBe("'+33 6");
    expect(csvCell('-2')).toBe("'-2");
    expect(csvCell('@SUM(A1)')).toBe("'@SUM(A1)");
  });

  it('écrit les nombres avec une virgule décimale, sans séparateur de milliers', () => {
    expect(csvCell(34.9)).toBe('34,9');
    expect(csvCell(1250)).toBe('1250');
    expect(csvCell(-3)).toBe('-3');
  });

  it('laisse vide undefined et traduit les booléens', () => {
    expect(csvCell(undefined)).toBe('');
    expect(csvCell(true)).toBe('oui');
    expect(csvCell(false)).toBe('non');
  });
});

describe('toCsv', () => {
  it('commence par un BOM et sépare par « ; »', () => {
    const csv = toCsv([['a', 1], ['b', undefined]]);
    expect(csv.startsWith('﻿')).toBe(true);
    expect(lines(csv)).toEqual(['a;1', 'b;']);
  });
});

describe('exports', () => {
  it('jeux : une ligne par jeu, extension rattachée à son jeu de base', () => {
    const rows = lines(gamesCsv(games));
    expect(rows).toHaveLength(games.length + 1);
    expect(rows[0]!.startsWith('Nom;Type;Jeu de base;Statut')).toBe(true);
    const pantheon = rows.find((r) => r.includes('g-7wd-pantheon'))!;
    expect(pantheon).toContain(';extension;7 Wonders Duel;possédé;');
  });

  it('parties : une ligne par partie, avec scores et gagnant', () => {
    const rows = lines(playsCsv(plays, games, players));
    expect(rows).toHaveLength(plays.length + 1);
    const azul = rows.find((r) => r.endsWith(';pl-1'))!;
    expect(azul).toBe('2026-09-14;Azul;;compétitif;Moi (72), Julie (65);2;Moi;35;Maison;;pl-1');
  });

  it('participations : une ligne par joueur et par partie', () => {
    const rows = lines(participationsCsv(plays, games, players));
    const total = plays.reduce((n, p) => n + p.participants.length, 0);
    expect(rows).toHaveLength(total + 1);
    expect(rows.filter((r) => r.endsWith(';pl-1'))).toEqual([
      '2026-09-14;Azul;compétitif;Moi;;72;;oui;35;Maison;pl-1',
      '2026-09-14;Azul;compétitif;Julie;;65;;non;35;Maison;pl-1',
    ]);
  });
});
