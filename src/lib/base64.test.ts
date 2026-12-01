import { describe, expect, it } from 'vitest';
import { base64ToUtf8, utf8ToBase64 } from './base64';

describe('base64 UTF-8', () => {
  it('fait l’aller-retour avec accents, symboles et emoji', () => {
    const text = 'Pandémie · 7 Wonders – Édition € 🎲 « jeu »';
    expect(base64ToUtf8(utf8ToBase64(text))).toBe(text);
  });

  it('produit le même encodage que Node (Buffer)', () => {
    expect(utf8ToBase64('é')).toBe(Buffer.from('é', 'utf8').toString('base64'));
  });

  it('accepte le base64 découpé en lignes comme le renvoie GitHub', () => {
    const b64 = Buffer.from('x'.repeat(200), 'utf8').toString('base64').replace(/(.{60})/g, '$1\n');
    expect(base64ToUtf8(b64)).toBe('x'.repeat(200));
  });

  it('gère les gros contenus', () => {
    const text = 'é'.repeat(300_000);
    expect(base64ToUtf8(utf8ToBase64(text))).toBe(text);
  });
});
