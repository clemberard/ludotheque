import type { DataStore, StoreEvent } from './DataStore';
import type { Dataset } from './schema';
import { applyOps, type Op } from './ops';
import { parseDataset } from './validate';
import type { RawDataset } from './migrate';

/**
 * Stockage dans le localStorage du navigateur, utilisé pour le mode démo.
 * Les photos restent en mémoire (perdues au rechargement) : suffisant pour une démo.
 */
export class LocalStore implements DataStore {
  readonly kind = 'demo' as const;
  private readonly photos = new Map<string, string>();
  private readonly key: string;
  private readonly seed: () => Dataset;

  constructor(key: string, seed: () => Dataset) {
    this.key = key;
    this.seed = seed;
  }

  private readRaw(): RawDataset {
    const stored = localStorage.getItem(this.key);
    if (!stored) return this.seed();
    return JSON.parse(stored) as RawDataset;
  }

  async load(): Promise<Dataset> {
    return parseDataset(this.readRaw());
  }

  async apply(ops: Op[], _message: string): Promise<void> {
    const next = applyOps(parseDataset(this.readRaw()), ops);
    localStorage.setItem(this.key, JSON.stringify(next));
  }

  async uploadPhoto(path: string, blob: Blob): Promise<void> {
    const previous = this.photos.get(path);
    if (previous) URL.revokeObjectURL(previous);
    this.photos.set(path, URL.createObjectURL(blob));
  }

  async getPhotoUrl(path: string): Promise<string> {
    const url = this.photos.get(path);
    if (!url) throw new Error(`Photo introuvable : ${path}`);
    return url;
  }

  subscribe(_listener: (event: StoreEvent) => void): () => void {
    return () => {}; // tout est synchrone et local : rien à signaler
  }

  async retry(): Promise<void> {}

  async discardPending(): Promise<Dataset> {
    return this.load();
  }

  reset(): void {
    localStorage.removeItem(this.key);
  }
}
