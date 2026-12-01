import type { CollectionName, Dataset } from './schema';
import { CURRENT_SCHEMA_VERSION } from './schema';
import { parseDataset, parseJsonFile, DataValidationError } from './validate';
import type { Op } from './ops';

/** Format du fichier de sauvegarde : un seul JSON avec tout. */
export interface BackupFile {
  app: 'ludotheque';
  exportedAt: string;
  schemaVersion: number;
  games: unknown;
  plays: unknown;
  players: unknown;
}

export function buildBackup(data: Dataset, now = new Date()): BackupFile {
  return {
    app: 'ludotheque',
    exportedAt: now.toISOString(),
    schemaVersion: data.meta.schemaVersion,
    games: data.games,
    plays: data.plays,
    players: data.players,
  };
}

export function backupFileName(now = new Date()): string {
  const d = now.toISOString().slice(0, 10);
  return `ludotheque-sauvegarde-${d}.json`;
}

/** Lit et valide une sauvegarde. Lève DataValidationError si elle est invalide. */
export function parseBackup(text: string): Dataset {
  const raw = parseJsonFile(text, 'sauvegarde') as Partial<BackupFile> | null;
  if (!raw || typeof raw !== 'object' || raw.app !== 'ludotheque') {
    throw new DataValidationError('sauvegarde', ['Ce fichier n’est pas une sauvegarde de Ma Ludothèque.']);
  }
  return parseDataset({
    games: raw.games,
    plays: raw.plays,
    players: raw.players,
    meta: { schemaVersion: raw.schemaVersion ?? CURRENT_SCHEMA_VERSION },
  });
}

export interface ImportSummary {
  counts: Record<CollectionName, number>;
  added: number;
  updated: number;
  removed: number;
}

/**
 * Ops pour REMPLACER les données actuelles par la sauvegarde.
 * Seuls les éléments réellement différents produisent une op (commits plus petits).
 */
export function importOps(current: Dataset, incoming: Dataset): { ops: Op[]; summary: ImportSummary } {
  const ops: Op[] = [];
  let added = 0;
  let updated = 0;
  let removed = 0;

  const diff = <C extends CollectionName>(collection: C) => {
    const before = new Map<string, unknown>(current[collection].map((item) => [item.id, item]));
    const after = new Set<string>();
    for (const item of incoming[collection]) {
      after.add(item.id);
      const old = before.get(item.id);
      if (old === undefined) added++;
      else if (JSON.stringify(old) === JSON.stringify(item)) continue;
      else updated++;
      ops.push({ kind: 'upsert', collection, value: item } as Op);
    }
    for (const id of before.keys()) {
      if (!after.has(id)) {
        removed++;
        ops.push({ kind: 'delete', collection, id });
      }
    }
  };
  diff('games');
  diff('plays');
  diff('players');

  return {
    ops,
    summary: {
      counts: { games: incoming.games.length, plays: incoming.plays.length, players: incoming.players.length },
      added,
      updated,
      removed,
    },
  };
}
