import type { Game, ID, Play, Player } from './schema';
import { baseGameId, isWinner } from '../stats/common';

/**
 * Export CSV pour les tableurs (Excel, LibreOffice, Google Sheets).
 * - séparateur « ; » et virgule décimale : c'est ce qu'attend Excel en français ;
 * - BOM UTF-8 en tête, sinon Excel affiche mal les accents ;
 * - une cellule texte qui commence par = + - @ (ou tabulation / retour chariot) est
 *   préfixée d'une apostrophe : sinon le tableur l'exécuterait comme une formule
 *   (injection de formule CSV).
 */

export type Cell = string | number | boolean | undefined | null;

const SEPARATOR = ';';
const BOM = '﻿';

const decimal = new Intl.NumberFormat('fr-FR', { useGrouping: false, maximumFractionDigits: 2 });

export function csvCell(value: Cell): string {
  if (value === undefined || value === null) return '';
  let text: string;
  if (typeof value === 'number') text = decimal.format(value).replace('−', '-');
  else if (typeof value === 'boolean') text = value ? 'oui' : 'non';
  else {
    text = value;
    if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  }
  return /[";\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(rows: Cell[][]): string {
  return BOM + rows.map((row) => row.map(csvCell).join(SEPARATOR)).join('\r\n') + '\r\n';
}

const statusText: Record<Game['status'], string> = { owned: 'possédé', wishlist: 'envie', sold: 'vendu', given: 'donné' };
const modeText: Record<Play['mode'], string> = { competitive: 'compétitif', coop: 'coopératif', teams: 'équipes' };
const scoringText: Record<NonNullable<Game['scoring']>, string> = { high: 'plus haut gagne', low: 'plus bas gagne', none: 'sans score' };

/** Un jeu par ligne. */
export function gamesCsv(games: Game[]): string {
  const byId = new Map(games.map((g) => [g.id, g]));
  const header = [
    'Nom', 'Type', 'Jeu de base', 'Statut', 'Support', 'Plateforme', 'Format', 'Éditeur', 'Année', 'Joueurs min', 'Joueurs max', 'Durée (min)', 'Âge min',
    'Score', 'Note', 'Tags', 'Date d’achat', 'Prix', 'Lieu d’achat', 'Prêté à', 'Prêté depuis', 'Notes', 'Ajouté le', 'Id',
  ];
  const rows = games.map((g) => {
    const lent = g.loan && !g.loan.returnedAt ? g.loan : undefined;
    return [
      g.name,
      g.kind === 'expansion' ? 'extension' : 'jeu',
      g.baseGameId ? (byId.get(g.baseGameId)?.name ?? g.baseGameId) : undefined,
      statusText[g.status],
      (g.medium ?? (g.baseGameId ? byId.get(g.baseGameId)?.medium : undefined)) === 'video' ? 'jeu vidéo' : 'jeu de société',
      g.platform ?? (g.baseGameId ? byId.get(g.baseGameId)?.platform : undefined),
      g.format === 'digital' ? 'dématérialisé' : g.format === 'physical' ? 'physique' : undefined,
      g.publisher,
      g.year,
      g.minPlayers,
      g.maxPlayers,
      g.playTimeMin,
      g.minAge,
      g.scoring ? scoringText[g.scoring] : undefined,
      g.rating,
      g.tags?.join(', '),
      g.purchase?.date,
      g.purchase?.price,
      g.purchase?.place,
      lent?.to,
      lent?.since,
      g.notes,
      g.createdAt.slice(0, 10),
      g.id,
    ];
  });
  return toCsv([header, ...rows]);
}

function context(games: Game[], players: Player[]) {
  const gamesById = new Map(games.map((g) => [g.id, g]));
  const playersById = new Map(players.map((p) => [p.id, p]));
  return {
    gamesById,
    gameName: (id: ID) => gamesById.get(id)?.name ?? '?',
    playerName: (id: ID) => playersById.get(id)?.name ?? '?',
  };
}

function result(play: Play, playerName: (id: ID) => string): string {
  if (play.mode === 'coop') return play.coopResult === 'win' ? 'victoire' : play.coopResult === 'loss' ? 'défaite' : '';
  if (play.mode === 'teams') return play.winningTeam ?? '';
  return play.participants.filter((x) => x.winner).map((x) => playerName(x.playerId)).join(', ');
}

/** Une partie par ligne, les joueurs regroupés dans une cellule (« Julie (45), Thomas (38) »). */
export function playsCsv(plays: Play[], games: Game[], players: Player[]): string {
  const { gamesById, gameName, playerName } = context(games, players);
  const header = ['Date', 'Jeu', 'Extensions', 'Mode', 'Joueurs', 'Nombre de joueurs', 'Gagnant(s) / résultat', 'Durée (min)', 'Lieu', 'Notes', 'Id'];
  const rows = plays.map((p) => [
    p.date,
    gameName(baseGameId(p, gamesById)),
    (p.expansionIds ?? []).map(gameName).join(', ') || undefined,
    modeText[p.mode],
    p.participants
      .map((x) => {
        const extras = [x.team, x.score !== undefined ? String(x.score).replace('.', ',') : undefined].filter(Boolean);
        return extras.length ? `${playerName(x.playerId)} (${extras.join(', ')})` : playerName(x.playerId);
      })
      .join(', '),
    p.participants.length,
    result(p, playerName),
    p.durationMin,
    p.location,
    p.notes,
    p.id,
  ]);
  return toCsv([header, ...rows]);
}

/**
 * Une ligne par joueur et par partie : le format le plus pratique pour des
 * tableaux croisés dynamiques (victoires par joueur, scores moyens…).
 */
export function participationsCsv(plays: Play[], games: Game[], players: Player[]): string {
  const { gamesById, gameName, playerName } = context(games, players);
  const header = ['Date', 'Jeu', 'Mode', 'Joueur', 'Équipe', 'Score', 'Rang', 'Gagnant', 'Durée (min)', 'Lieu', 'Id partie'];
  const rows = plays.flatMap((p) =>
    p.participants.map((x) => [
      p.date,
      gameName(baseGameId(p, gamesById)),
      modeText[p.mode],
      playerName(x.playerId),
      x.team,
      x.score,
      x.rank,
      p.mode === 'coop' ? p.coopResult === 'win' : isWinner(p, x),
      p.durationMin,
      p.location,
      p.id,
    ]),
  );
  return toCsv([header, ...rows]);
}

export function csvFileName(kind: 'jeux' | 'parties' | 'participations', now = new Date()): string {
  return `ludotheque-${kind}-${now.toISOString().slice(0, 10)}.csv`;
}
