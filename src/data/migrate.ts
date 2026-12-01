import { CURRENT_SCHEMA_VERSION } from './schema';

/** Données brutes, telles que lues dans les fichiers, avant validation. */
export interface RawDataset {
  games: unknown;
  plays: unknown;
  players: unknown;
  meta: unknown;
}

type Migration = (data: RawDataset) => RawDataset;

/**
 * migrations[n] transforme des données en version n vers la version n + 1.
 * Vide pour l'instant (schemaVersion 1).
 */
const migrations: Record<number, Migration> = {};

export function migrate(data: RawDataset, fromVersion: number): RawDataset {
  if (fromVersion > CURRENT_SCHEMA_VERSION) {
    throw new Error(
      `Les données sont en version ${fromVersion}, plus récente que l'application (version ${CURRENT_SCHEMA_VERSION}). Mets l'application à jour.`,
    );
  }
  let current = data;
  for (let v = fromVersion; v < CURRENT_SCHEMA_VERSION; v++) {
    const step = migrations[v];
    if (!step) throw new Error(`Migration manquante : version ${v} → ${v + 1}.`);
    current = step(current);
  }
  return { ...current, meta: { schemaVersion: CURRENT_SCHEMA_VERSION } };
}
