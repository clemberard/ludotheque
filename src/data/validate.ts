import type { z } from 'zod';
import { collectionSchemas, metaSchema, type CollectionName, type Dataset } from './schema';
import { migrate, type RawDataset } from './migrate';

export const FILE_NAMES = {
  games: 'games.json',
  plays: 'plays.json',
  players: 'players.json',
  meta: 'meta.json',
} as const;

/** Les données sont invalides : l'app doit passer en lecture seule. */
export class DataValidationError extends Error {
  readonly file: string;
  readonly issues: string[];

  constructor(file: string, issues: string[]) {
    super(`Fichier ${file} invalide :\n${issues.join('\n')}`);
    this.name = 'DataValidationError';
    this.file = file;
    this.issues = issues;
  }
}

function formatIssues(error: z.ZodError, raw: unknown): string[] {
  return error.issues.slice(0, 10).map((issue) => {
    const [index, ...rest] = issue.path;
    let where = issue.path.map((p) => (typeof p === 'number' ? `[${p}]` : `.${String(p)}`)).join('');
    // Aide à retrouver l'élément fautif : on affiche son nom quand il existe.
    if (typeof index === 'number' && Array.isArray(raw)) {
      const item = raw[index] as { name?: unknown; id?: unknown } | undefined;
      const label = typeof item?.name === 'string' ? item.name : typeof item?.id === 'string' ? item.id : undefined;
      if (label) where = `[${index}] « ${label} »${rest.map((p) => `.${String(p)}`).join('')}`;
    }
    return `${where || '(racine)'} : ${issue.message}`;
  });
}

function check<T>(schema: z.ZodType<T>, raw: unknown, file: string): T {
  const result = schema.safeParse(raw);
  if (!result.success) throw new DataValidationError(file, formatIssues(result.error, raw));
  return result.data;
}

/** Valide une seule collection (ex. fichier relu après un conflit). */
export function parseCollection<C extends CollectionName>(collection: C, raw: unknown): Dataset[C] {
  const schema = collectionSchemas[collection] as unknown as z.ZodType<Dataset[C]>;
  return check(schema, raw, FILE_NAMES[collection]);
}

/** JSON.parse avec une erreur de validation lisible si le fichier est mal formé. */
export function parseJsonFile(text: string, file: string): unknown {
  try {
    return JSON.parse(text);
  } catch (e) {
    throw new DataValidationError(file, [`JSON mal formé : ${e instanceof Error ? e.message : String(e)}`]);
  }
}

/** Migre puis valide les données brutes. Lève DataValidationError si invalide. */
export function parseDataset(raw: RawDataset): Dataset {
  const meta = check(metaSchema, raw.meta, FILE_NAMES.meta);
  const migrated = migrate(raw, meta.schemaVersion);
  return {
    games: check(collectionSchemas.games, migrated.games, FILE_NAMES.games),
    plays: check(collectionSchemas.plays, migrated.plays, FILE_NAMES.plays),
    players: check(collectionSchemas.players, migrated.players, FILE_NAMES.players),
    meta: check(metaSchema, migrated.meta, FILE_NAMES.meta),
  };
}
