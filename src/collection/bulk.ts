import type { Game, ID } from '../data/schema';
import type { Op } from '../data/ops';
import { buildGame, emptyGameForm, saveGameOp, type GameFormValues } from './games';
import { dedupe, normalize } from '../lib/text';

/**
 * Ajout de jeux en lot : un jeu par ligne, avec une syntaxe courte
 * facultative en fin de ligne (dans n'importe quel ordre) :
 *   joueurs `2-4`, `2–4 j`, `1j`, `solo` · durée `45'`, `45 min`, `1h30`
 *   année `(2017)` · prix `34,90 €` · tags `#famille`
 * Exemple : « Azul 2-4 45' (2017) #famille ».
 */
export interface ParsedGameLine {
  name: string;
  minPlayers?: number;
  maxPlayers?: number;
  playTimeMin?: number;
  year?: number;
  price?: number;
  tags: string[];
}

type Extract = (m: RegExpExecArray, out: ParsedGameLine) => void;

// Chaque motif est ancré en fin de ligne et doit être précédé d'un espace :
// « 7 Wonders » ou « Catan3D » ne sont jamais découpés.
const SUFFIXES: { key: string; re: RegExp; apply: Extract }[] = [
  {
    key: 'year',
    re: /\s\((1[89]\d\d|20\d\d)\)$/,
    apply: (m, o) => (o.year = Number(m[1])),
  },
  {
    key: 'price',
    re: /\s(\d+(?:[.,]\d{1,2})?)\s?€$/,
    apply: (m, o) => (o.price = Number(m[1]!.replace(',', '.'))),
  },
  {
    key: 'duration',
    re: /\s(\d{1,2})\s?h\s?(\d{2})?$/i,
    apply: (m, o) => (o.playTimeMin = Number(m[1]) * 60 + Number(m[2] ?? 0)),
  },
  {
    key: 'duration',
    re: /\s(\d{1,3})\s?(?:'|’|min|mn)$/i,
    apply: (m, o) => (o.playTimeMin = Number(m[1])),
  },
  {
    key: 'players',
    re: /\s(\d{1,2})\s?[-–—à]\s?(\d{1,2})(?:\s?j(?:oueurs?)?)?$/i,
    apply: (m, o) => {
      const [a, b] = [Number(m[1]), Number(m[2])];
      [o.minPlayers, o.maxPlayers] = a <= b ? [a, b] : [b, a];
    },
  },
  {
    key: 'players',
    re: /\s(\d{1,2})\s?j(?:oueurs?)?$/i,
    apply: (m, o) => (o.minPlayers = o.maxPlayers = Number(m[1])),
  },
  {
    key: 'players',
    re: /\ssolo$/i,
    apply: (_, o) => (o.minPlayers = o.maxPlayers = 1),
  },
];

/** Une ligne → jeu analysé, ou `undefined` si la ligne est vide. */
export function parseGameLine(raw: string): ParsedGameLine | undefined {
  // Puces d'une liste copiée (« - Azul », « • Azul », « 3. Azul »).
  let rest = ` ${raw.trim().replace(/^(?:[-*•–]|\d+[.)])\s+/, '')}`;
  const tags: string[] = [];
  rest = rest.replace(/\s#([^\s#]+)/g, (_, tag: string) => {
    tags.push(tag.replace(/_/g, ' '));
    return '';
  });

  const out: ParsedGameLine = { name: '', tags: dedupe(tags) };
  const found = new Set<string>();
  let matched = true;
  while (matched) {
    matched = false;
    rest = rest.trimEnd();
    for (const s of SUFFIXES) {
      if (found.has(s.key)) continue;
      const m = s.re.exec(rest);
      if (!m) continue;
      s.apply(m, out);
      found.add(s.key);
      rest = rest.slice(0, m.index);
      matched = true;
      break;
    }
  }
  // Séparateurs laissés entre le nom et les infos (« Azul - 2-4 »).
  out.name = rest.replace(/[\s,;:|–—-]+$/, '').trim();
  if (!out.name && !found.size && !tags.length) return undefined;
  return out;
}

export type DuplicateKind = 'collection' | 'batch';

export interface BulkRow {
  /** Numéro de ligne dans le texte (à partir de 1). */
  line: number;
  /** Clé stable pour l'interface (ligne + nom). */
  key: string;
  parsed: ParsedGameLine;
  error?: string;
  duplicate?: DuplicateKind;
  /** Jeu existant de même nom, si doublon avec la collection. */
  existing?: Game;
}

/** Analyse tout le texte ; signale les noms manquants et les doublons. */
export function parseGameList(text: string, games: Game[]): BulkRow[] {
  const known = new Map(games.map((g) => [normalize(g.name), g]));
  const seen = new Set<string>();
  const rows: BulkRow[] = [];
  text.split(/\r?\n/).forEach((raw, i) => {
    const parsed = parseGameLine(raw);
    if (!parsed) return;
    const key = normalize(parsed.name);
    const row: BulkRow = { line: i + 1, key: `${i}:${key}`, parsed };
    if (!parsed.name) row.error = 'Nom manquant.';
    else if (known.has(key)) {
      row.duplicate = 'collection';
      row.existing = known.get(key);
    } else if (seen.has(key)) row.duplicate = 'batch';
    seen.add(key);
    rows.push(row);
  });
  return rows;
}

/** Une ligne est cochée par défaut si elle est valide et n'est pas un doublon. */
export const selectedByDefault = (row: BulkRow) => !row.error && !row.duplicate;

export interface BulkOptions {
  status: 'owned' | 'wishlist';
  purchaseDate: string;
  purchasePlace: string;
  /** Tags ajoutés à chaque jeu du lot. */
  tags: string[];
}

export const defaultBulkOptions: BulkOptions = { status: 'owned', purchaseDate: '', purchasePlace: '', tags: [] };

const str = (n: number | undefined) => (n === undefined ? '' : String(n));

export function bulkRowToForm(p: ParsedGameLine, o: BulkOptions): GameFormValues {
  const owned = o.status === 'owned';
  return {
    ...emptyGameForm(),
    name: p.name,
    status: o.status,
    minPlayers: str(p.minPlayers),
    maxPlayers: str(p.maxPlayers),
    playTimeMin: str(p.playTimeMin),
    year: str(p.year),
    purchasePrice: p.price === undefined ? '' : String(p.price).replace('.', ','),
    purchaseDate: owned ? o.purchaseDate : '',
    purchasePlace: owned ? o.purchasePlace : '',
    tags: dedupe([...p.tags, ...o.tags]),
  };
}

export interface BulkContext {
  now: string;
  games: Game[];
  newId: () => ID;
}

/**
 * Lignes cochées → jeux validés (même validation que le formulaire).
 * Les lignes invalides sont renvoyées avec leur message.
 */
export function buildBulkGames(rows: BulkRow[], options: BulkOptions, ctx: BulkContext): { games: Game[]; errors: { row: BulkRow; message: string }[] } {
  const games: Game[] = [];
  const errors: { row: BulkRow; message: string }[] = [];
  for (const row of rows) {
    if (row.error) {
      errors.push({ row, message: row.error });
      continue;
    }
    const result = buildGame(bulkRowToForm(row.parsed, options), { id: ctx.newId(), now: ctx.now, games: ctx.games });
    if ('errors' in result) errors.push({ row, message: Object.values(result.errors).filter(Boolean).join(' ') });
    else games.push(result.game);
  }
  return { games, errors };
}

export const bulkOps = (games: Game[]): Op[] => games.map(saveGameOp);

/** Message de commit : les noms s'il y en a peu, sinon le nombre. */
export function bulkCommitMessage(games: Game[]): string {
  if (games.length === 1) return `Jeu ajouté : ${games[0]!.name}`;
  if (games.length <= 3) return `Jeux ajoutés : ${games.map((g) => g.name).join(', ')}`;
  return `Jeux ajoutés : ${games.length} jeux`;
}
