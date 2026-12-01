import type { DataStore, StoreEvent, SyncStatus } from '../DataStore';
import { CURRENT_SCHEMA_VERSION, type CollectionName, type Dataset } from '../schema';
import { applyOps, serialize, touchedCollections, type Op } from '../ops';
import { DataValidationError, FILE_NAMES, parseCollection, parseDataset, parseJsonFile } from '../validate';
import type { RawDataset } from '../migrate';
import { blobToBase64, utf8ToBase64 } from '../../lib/base64';
import type { KeyValueStore } from '../../lib/kv';
import { GithubApi, isGithubError } from './api';
import { storageKey, type GithubConfig } from './config';

type FileKey = CollectionName | 'meta';

const FILE_KEYS: FileKey[] = ['games', 'plays', 'players', 'meta'];

export const DATA_PATHS: Record<FileKey, string> = {
  games: `data/${FILE_NAMES.games}`,
  plays: `data/${FILE_NAMES.plays}`,
  players: `data/${FILE_NAMES.players}`,
  meta: `data/${FILE_NAMES.meta}`,
};

/** Nombre de relectures + rejeux tentés sur un conflit de sha avant d'abandonner. */
const MAX_CONFLICT_RETRIES = 3;

/** État connu d'un fichier distant. `sha` absent = le fichier n'existe pas encore. */
interface FileState {
  sha?: string;
  text?: string;
}

/** Une modification en attente d'envoi (persistée dans IndexedDB). */
type QueueEntry =
  | { id: string; type: 'ops'; ops: Op[]; message: string }
  | { id: string; type: 'photo'; path: string; blob: Blob };

interface CacheRecord {
  data: Dataset;
  files: Record<FileKey, FileState>;
}

export interface GithubStoreOptions {
  kv: KeyValueStore;
  fetchFn?: typeof fetch;
  /** Token sans droit d'écriture : on lit, on n'écrit jamais. */
  readOnly?: boolean;
}

const newId = () => crypto.randomUUID();

/**
 * Stockage dans un repo GitHub via la Contents API.
 *
 * Principe : `remote` est la dernière version connue des fichiers sur GitHub ;
 * les modifications locales sont une file d'ops. L'affichage = remote + ops en
 * attente. Envoyer une entrée = appliquer ses ops sur remote, PUT avec le sha.
 * Sur un conflit (sha périmé), on relit le fichier et on rejoue les ops — elles
 * sont idempotentes, donc rejouer est sans risque.
 */
export class GithubStore implements DataStore {
  readonly kind = 'github' as const;

  private readonly api: GithubApi;
  private readonly kv: KeyValueStore;
  private readonly key: string;
  private readonly readOnly: boolean;

  private remote: Dataset = { games: [], plays: [], players: [], meta: { schemaVersion: CURRENT_SCHEMA_VERSION } };
  private files: Record<FileKey, FileState> = { games: {}, plays: {}, players: {}, meta: {} };
  private queue: QueueEntry[] = [];
  private status: SyncStatus = { state: 'idle', pending: 0 };
  /** Données invalides détectées pendant la synchro : plus aucune écriture. */
  private blocked = false;
  /** Sérialise les envois : une seule synchro à la fois. */
  private chain: Promise<void> = Promise.resolve();
  private loading?: Promise<Dataset>;
  private readonly listeners = new Set<(event: StoreEvent) => void>();
  private readonly photoUrls = new Map<string, string>();

  constructor(config: GithubConfig, options: GithubStoreOptions) {
    this.api = new GithubApi(config, options.fetchFn);
    this.kv = options.kv;
    this.key = storageKey(config);
    this.readOnly = options.readOnly ?? config.canWrite === false;
  }

  // ---------------------------------------------------------------- lecture

  /** Données du cache local (+ modifications en attente), pour un affichage instantané au démarrage. */
  async peekCache(): Promise<Dataset | undefined> {
    const cached = await this.kv.get<CacheRecord>(this.cacheKey);
    if (!cached) return undefined;
    const queue = (await this.kv.get<QueueEntry[]>(this.queueKey)) ?? [];
    return applyOps(cached.data, queue.flatMap((e) => (e.type === 'ops' ? e.ops : [])));
  }

  /** Les appels simultanés partagent le même chargement (StrictMode lance init deux fois). */
  load(): Promise<Dataset> {
    this.loading ??= this.doLoad().finally(() => {
      this.loading = undefined;
    });
    return this.loading;
  }

  private async doLoad(): Promise<Dataset> {
    this.queue = (await this.kv.get<QueueEntry[]>(this.queueKey)) ?? [];
    try {
      await this.fetchAll();
    } catch (e) {
      if (!isGithubError(e, 'network')) throw e;
      // Hors ligne : on repart du cache local s'il existe.
      const cached = await this.kv.get<CacheRecord>(this.cacheKey);
      if (!cached) throw e;
      this.remote = cached.data;
      this.files = cached.files;
      this.setStatus({ state: 'offline', error: e.message });
      return this.view();
    }
    this.setStatus({ state: 'idle', error: undefined });
    if (this.queue.length) void this.retry();
    return this.view();
  }

  /** Lit les 4 fichiers, crée ceux qui manquent, réécrit après une migration. */
  private async fetchAll(): Promise<void> {
    const results = await Promise.all(FILE_KEYS.map((k) => this.api.getFile(DATA_PATHS[k])));
    if (results.every((r) => r === null)) {
      // Aucun fichier : premier lancement… ou repo inaccessible (404 aussi). On vérifie.
      await this.api.getRepo();
    }

    const raw: RawDataset = { games: [], plays: [], players: [], meta: { schemaVersion: CURRENT_SCHEMA_VERSION } };
    const files: Record<FileKey, FileState> = { games: {}, plays: {}, players: {}, meta: {} };
    FILE_KEYS.forEach((k, i) => {
      const file = results[i];
      if (!file) return;
      raw[k] = parseJsonFile(file.text, FILE_NAMES[k]);
      files[k] = { sha: file.sha, text: file.text };
    });

    const data = parseDataset(raw); // lève DataValidationError → lecture seule
    const rawVersion = (raw.meta as { schemaVersion?: unknown }).schemaVersion;
    this.remote = data;
    this.files = files;

    if (!this.readOnly) {
      const migrated = rawVersion !== CURRENT_SCHEMA_VERSION;
      for (const k of FILE_KEYS) {
        if (!files[k].sha) await this.writeFile(k, this.contentOf(k), `Initialisation de ${FILE_NAMES[k]}`);
        else if (migrated) await this.writeFile(k, this.contentOf(k), `Migration vers le schéma v${CURRENT_SCHEMA_VERSION}`);
      }
    }
    await this.saveCache();
  }

  /** Relit un seul fichier (après un conflit) et prévient l'UI. */
  private async refetch(collection: CollectionName): Promise<void> {
    const file = await this.api.getFile(DATA_PATHS[collection]);
    const value = file ? parseCollection(collection, parseJsonFile(file.text, FILE_NAMES[collection])) : [];
    this.files[collection] = file ? { sha: file.sha, text: file.text } : {};
    this.setRemote(collection, value);
    this.emit({ type: 'data', data: this.view() });
  }

  // --------------------------------------------------------------- écriture

  async apply(ops: Op[], message: string): Promise<void> {
    this.assertWritable();
    if (ops.length === 0) return;
    this.queue.push({ id: newId(), type: 'ops', ops, message });
    await this.persistQueue();
    this.setStatus({});
    void this.retry();
  }

  async uploadPhoto(path: string, blob: Blob): Promise<void> {
    this.assertWritable();
    this.setPhotoUrl(path, URL.createObjectURL(blob)); // affichage immédiat, même hors ligne
    this.queue.push({ id: newId(), type: 'photo', path, blob });
    await this.persistQueue();
    this.setStatus({});
    void this.retry();
  }

  /** Lance (ou enchaîne) un envoi de la file. La promesse ne rejette jamais. */
  retry(): Promise<void> {
    this.chain = this.chain.then(() => this.flush());
    return this.chain;
  }

  async discardPending(): Promise<Dataset> {
    await this.chain;
    this.queue = [];
    this.blocked = false;
    await this.persistQueue();
    try {
      await this.fetchAll();
      this.setStatus({ state: 'idle', error: undefined });
    } catch (e) {
      if (!isGithubError(e, 'network')) throw e;
      this.setStatus({ state: 'offline', error: e.message });
    }
    return this.view();
  }

  private async flush(): Promise<void> {
    if (this.readOnly || this.blocked) return;
    while (this.queue.length > 0) {
      const entry = this.queue[0]!;
      this.setStatus({ state: 'syncing', error: undefined });
      try {
        if (entry.type === 'photo') await this.sendPhoto(entry.path, entry.blob);
        else await this.sendOps(entry.ops, entry.message);
      } catch (e) {
        if (e instanceof DataValidationError) {
          // Le fichier distant a été cassé (édition à la main ?) : on n'écrit plus rien.
          this.blocked = true;
          this.emit({ type: 'invalid', error: e });
          this.setStatus({ state: 'error', error: e.message });
        } else {
          const offline = isGithubError(e, 'network');
          this.setStatus({ state: offline ? 'offline' : 'error', error: e instanceof Error ? e.message : String(e) });
        }
        await this.saveCache().catch(() => {});
        return;
      }
      this.queue.shift();
      await this.persistQueue().catch(() => {});
    }
    await this.saveCache().catch(() => {});
    this.setStatus({ state: 'idle', error: undefined });
  }

  private async sendOps(ops: Op[], message: string): Promise<void> {
    for (const collection of touchedCollections(ops)) {
      for (let attempt = 0; ; attempt++) {
        const next = applyOps(this.remote, ops)[collection];
        try {
          await this.writeFile(collection, next, message);
          this.setRemote(collection, next);
          break;
        } catch (e) {
          if (isGithubError(e, 'conflict') && attempt < MAX_CONFLICT_RETRIES) {
            await this.refetch(collection);
            continue;
          }
          throw e;
        }
      }
    }
  }

  private async sendPhoto(path: string, blob: Blob): Promise<void> {
    const content = await blobToBase64(blob);
    const message = `Photo : ${path}`;
    try {
      await this.api.putFile(path, content, message);
    } catch (e) {
      if (!isGithubError(e, 'conflict')) throw e;
      // La photo existe déjà (envoi précédent interrompu, ou remplacement) : on la remplace.
      await this.api.putFile(path, content, message, await this.api.getSha(path));
    }
  }

  /** PUT d'un fichier JSON, sauf si son contenu n'a pas changé (rejeu après coupure). */
  private async writeFile(k: FileKey, value: unknown, message: string): Promise<void> {
    const text = serialize(value);
    if (text === this.files[k].text) return;
    const sha = await this.api.putFile(DATA_PATHS[k], utf8ToBase64(text), message, this.files[k].sha);
    this.files[k] = { sha, text };
  }

  // ----------------------------------------------------------------- photos

  async getPhotoUrl(path: string): Promise<string> {
    const known = this.photoUrls.get(path);
    if (known) return known;
    const pending = this.queue.find((e): e is Extract<QueueEntry, { type: 'photo' }> => e.type === 'photo' && e.path === path);
    const blob = pending ? pending.blob : await this.api.getBlob(path);
    const url = URL.createObjectURL(blob);
    this.setPhotoUrl(path, url);
    return url;
  }

  private setPhotoUrl(path: string, url: string): void {
    const previous = this.photoUrls.get(path);
    if (previous) URL.revokeObjectURL(previous);
    this.photoUrls.set(path, url);
  }

  // ------------------------------------------------------------ événements

  subscribe(listener: (event: StoreEvent) => void): () => void {
    this.listeners.add(listener);
    listener({ type: 'sync', status: this.status });
    return () => this.listeners.delete(listener);
  }

  getStatus(): SyncStatus {
    return this.status;
  }

  private emit(event: StoreEvent): void {
    for (const listener of this.listeners) listener(event);
  }

  private setStatus(partial: Partial<SyncStatus>): void {
    this.status = { ...this.status, ...partial, pending: this.queue.length };
    this.emit({ type: 'sync', status: this.status });
  }

  // ------------------------------------------------------------- utilitaires

  /** Ce que voit l'UI : la version distante + les modifications pas encore envoyées. */
  private view(): Dataset {
    const pendingOps = this.queue.flatMap((e) => (e.type === 'ops' ? e.ops : []));
    return applyOps(this.remote, pendingOps);
  }

  private contentOf(k: FileKey): unknown {
    return k === 'meta' ? { schemaVersion: CURRENT_SCHEMA_VERSION } : this.remote[k];
  }

  private setRemote(collection: CollectionName, value: Dataset[CollectionName]): void {
    this.remote = { ...this.remote, [collection]: value } as Dataset;
  }

  private assertWritable(): void {
    if (this.readOnly) throw new Error('Le token GitHub n’a que le droit de lecture : modification impossible.');
    if (this.blocked) throw new Error('Les données distantes sont invalides : modification impossible.');
  }

  private get queueKey(): string {
    return `queue:${this.key}`;
  }
  private get cacheKey(): string {
    return `cache:${this.key}`;
  }

  private persistQueue(): Promise<void> {
    return this.kv.set(this.queueKey, this.queue);
  }

  private saveCache(): Promise<void> {
    const record: CacheRecord = { data: this.remote, files: this.files };
    return this.kv.set(this.cacheKey, record);
  }
}
