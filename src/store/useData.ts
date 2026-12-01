import { create } from 'zustand';
import type { DataStore } from '../data/DataStore';
import type { Dataset } from '../data/schema';
import { applyOps, type Op } from '../data/ops';
import { DataValidationError } from '../data/validate';
import { LocalStore } from '../data/localStore';
import { demoDataset } from '../data/demoData';
import { CURRENT_SCHEMA_VERSION } from '../data/schema';

export type DataStatus = 'loading' | 'ready' | 'readonly' | 'error';

interface DataState {
  store: DataStore;
  status: DataStatus;
  data: Dataset;
  /** Message d'erreur lisible (validation, réseau…). */
  error?: string;
  /** Détails d'une erreur de validation : fichier et problèmes. */
  validation?: { file: string; issues: string[] };
  init: () => Promise<void>;
  apply: (ops: Op[], message: string) => Promise<void>;
}

const emptyDataset: Dataset = { games: [], plays: [], players: [], meta: { schemaVersion: CURRENT_SCHEMA_VERSION } };

export const demoStore = new LocalStore('ludotheque:demo', demoDataset);

export const useData = create<DataState>((set, get) => ({
  store: demoStore,
  status: 'loading',
  data: emptyDataset,

  async init() {
    set({ status: 'loading', error: undefined, validation: undefined });
    try {
      const data = await get().store.load();
      set({ data, status: 'ready' });
    } catch (e) {
      if (e instanceof DataValidationError) {
        // Lecture seule : on n'écrira jamais par-dessus des données qu'on ne comprend pas.
        set({ status: 'readonly', error: e.message, validation: { file: e.file, issues: e.issues } });
      } else {
        set({ status: 'error', error: e instanceof Error ? e.message : String(e) });
      }
    }
  },

  async apply(ops, message) {
    const { status, store, data } = get();
    if (status !== 'ready') throw new Error('Les données sont en lecture seule : modification impossible.');
    // Mise à jour optimiste de l'affichage, puis persistance.
    set({ data: applyOps(data, ops) });
    await store.apply(ops, message);
  },
}));
