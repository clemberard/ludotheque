import { create } from 'zustand';
import type { DataStore, SyncStatus } from '../data/DataStore';
import type { Dataset } from '../data/schema';
import { CURRENT_SCHEMA_VERSION } from '../data/schema';
import { applyOps, type Op } from '../data/ops';
import { DataValidationError } from '../data/validate';
import { LocalStore } from '../data/localStore';
import { demoDataset } from '../data/demoData';
import { GithubStore } from '../data/github/githubStore';
import { clearConfig, loadConfig, saveConfig, type GithubConfig } from '../data/github/config';
import { IndexedDbKV } from '../lib/kv';

export type DataStatus = 'loading' | 'ready' | 'readonly' | 'error';

interface DataState {
  store: DataStore;
  /** Connexion GitHub active (undefined = mode démo). */
  config?: GithubConfig;
  status: DataStatus;
  data: Dataset;
  /** Message d'erreur lisible (validation, réseau, token…). */
  error?: string;
  /** Détails d'une erreur de validation : fichier et problèmes. */
  validation?: { file: string; issues: string[] };
  sync: SyncStatus;
  init: () => Promise<void>;
  connect: (config: GithubConfig) => Promise<void>;
  disconnect: () => Promise<void>;
  apply: (ops: Op[], message: string) => Promise<void>;
  retrySync: () => Promise<void>;
  discardPending: () => Promise<void>;
}

const emptyDataset: Dataset = { games: [], plays: [], players: [], meta: { schemaVersion: CURRENT_SCHEMA_VERSION } };

export const demoStore = new LocalStore('ludotheque:demo', demoDataset);
const kv = new IndexedDbKV();

function createStore(config: GithubConfig | undefined): DataStore {
  return config ? new GithubStore(config, { kv }) : demoStore;
}

function validationState(e: DataValidationError) {
  return { status: 'readonly' as const, error: e.message, validation: { file: e.file, issues: e.issues } };
}

let unsubscribe: (() => void) | undefined;
const initialConfig = loadConfig();

export const useData = create<DataState>((set, get) => ({
  store: createStore(initialConfig),
  config: initialConfig,
  status: 'loading',
  data: emptyDataset,
  sync: { state: 'idle', pending: 0 },

  async init() {
    const { store, config } = get();
    unsubscribe?.();
    unsubscribe = store.subscribe((event) => {
      if (get().store !== store) return;
      if (event.type === 'sync') set({ sync: event.status });
      else if (event.type === 'data') set({ data: event.data });
      else if (event.error instanceof DataValidationError) set(validationState(event.error));
    });

    set({ status: 'loading', error: undefined, validation: undefined });

    // Affichage instantané depuis le cache, en attendant GitHub.
    if (store instanceof GithubStore) {
      const cached = await store.peekCache().catch(() => undefined);
      if (cached && get().store === store) set({ data: cached });
    }

    try {
      const data = await store.load();
      if (get().store !== store) return; // l'utilisateur a changé de connexion entre-temps
      if (config && config.canWrite === false) {
        set({ data, status: 'readonly', error: 'Le token GitHub n’a que le droit de lecture : les modifications sont désactivées.' });
      } else {
        set({ data, status: 'ready' });
      }
    } catch (e) {
      if (get().store !== store) return;
      if (e instanceof DataValidationError) {
        // Lecture seule : on n'écrira jamais par-dessus des données qu'on ne comprend pas.
        set(validationState(e));
      } else {
        set({ status: 'error', error: e instanceof Error ? e.message : String(e) });
      }
    }
  },

  async connect(config) {
    saveConfig(config);
    set({ config, store: createStore(config), data: emptyDataset, sync: { state: 'idle', pending: 0 } });
    await get().init();
  },

  async disconnect() {
    clearConfig();
    set({ config: undefined, store: demoStore, data: emptyDataset, sync: { state: 'idle', pending: 0 } });
    await get().init();
  },

  async apply(ops, message) {
    const { status, store, data } = get();
    if (status !== 'ready') throw new Error('Les données sont en lecture seule : modification impossible.');
    // Mise à jour optimiste de l'affichage, puis persistance (ou mise en file d'attente).
    set({ data: applyOps(data, ops) });
    await store.apply(ops, message);
  },

  async retrySync() {
    await get().store.retry();
  },

  async discardPending() {
    const data = await get().store.discardPending();
    set({ data });
  },
}));

// Renvoyer les modifications en attente dès que le réseau revient, ou que l'app redevient visible.
if (typeof window !== 'undefined') {
  const retryIfPending = () => {
    const { sync, store } = useData.getState();
    if (sync.pending > 0 && sync.state !== 'syncing') void store.retry();
  };
  window.addEventListener('online', retryIfPending);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') retryIfPending();
  });
  setInterval(() => {
    if (useData.getState().sync.state === 'offline') retryIfPending();
  }, 60_000);
}
