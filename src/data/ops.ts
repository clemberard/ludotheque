import type { CollectionName, Dataset, Game, ID, Play, Player } from './schema';

/**
 * Une modification élémentaire. Toutes les écritures passent par des ops :
 * en cas de conflit (sha périmé) ou au retour du réseau, on les rejoue sur
 * la version la plus récente des fichiers au lieu d'écraser.
 */
export type Op =
  | { kind: 'upsert'; collection: 'games'; value: Game }
  | { kind: 'upsert'; collection: 'plays'; value: Play }
  | { kind: 'upsert'; collection: 'players'; value: Player }
  | { kind: 'delete'; collection: CollectionName; id: ID };

type Item = { id: ID };

const collator = new Intl.Collator('fr', { sensitivity: 'base', numeric: true });

function cmp(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

const byName = (a: { name: string; id: ID }, b: { name: string; id: ID }) =>
  collator.compare(a.name, b.name) || cmp(a.id, b.id);

const byDate = (a: Play, b: Play) => cmp(a.date, b.date) || cmp(a.createdAt, b.createdAt) || cmp(a.id, b.id);

/** Ordre stable des fichiers, pour des diffs lisibles. */
export function sortGames(items: Game[]): Game[] {
  return [...items].sort(byName);
}
export function sortPlayers(items: Player[]): Player[] {
  return [...items].sort(byName);
}
export function sortPlays(items: Play[]): Play[] {
  return [...items].sort(byDate);
}

function applyToCollection<T extends Item>(
  items: T[],
  ops: Op[],
  collection: CollectionName,
  sort: (items: T[]) => T[],
): T[] {
  const relevant = ops.filter((op) => op.collection === collection);
  if (relevant.length === 0) return items;
  const byId = new Map(items.map((item) => [item.id, item]));
  for (const op of relevant) {
    if (op.kind === 'upsert') byId.set(op.value.id, op.value as unknown as T);
    else byId.delete(op.id);
  }
  return sort([...byId.values()]);
}

/** Applique des ops sans muter l'entrée. Rejouer les mêmes ops est idempotent. */
export function applyOps(data: Dataset, ops: Op[]): Dataset {
  return {
    ...data,
    games: applyToCollection(data.games, ops, 'games', sortGames),
    plays: applyToCollection(data.plays, ops, 'plays', sortPlays),
    players: applyToCollection(data.players, ops, 'players', sortPlayers),
  };
}

/** Collections touchées par une liste d'ops (= fichiers à réécrire). */
export function touchedCollections(ops: Op[]): CollectionName[] {
  return [...new Set(ops.map((op) => op.collection))];
}

/** Sérialisation lisible et éditable à la main : 2 espaces, retour à la ligne final. */
export function serialize(value: unknown): string {
  return JSON.stringify(value, null, 2) + '\n';
}

/**
 * Ops qui annulent `ops` appliquées sur `data` (l'état AVANT application) :
 * un élément qui existait retrouve sa valeur d'origine, un élément créé est supprimé.
 */
export function inverseOps(data: Dataset, ops: Op[]): Op[] {
  const seen = new Set<string>();
  const inverse: Op[] = [];
  for (const op of ops) {
    const id = op.kind === 'upsert' ? op.value.id : op.id;
    const key = `${op.collection}:${id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const before = (data[op.collection] as Item[]).find((item) => item.id === id);
    if (before) inverse.push({ kind: 'upsert', collection: op.collection, value: before } as Op);
    else if (op.kind === 'upsert') inverse.push({ kind: 'delete', collection: op.collection, id });
  }
  return inverse;
}
