import type { Dataset } from './schema';
import type { Op } from './ops';

export type SyncState =
  | 'idle' // tout est envoyé
  | 'syncing' // envoi en cours
  | 'offline' // pas de réseau : les modifications attendent
  | 'error'; // erreur qui demande une action (token, permissions…)

export interface SyncStatus {
  state: SyncState;
  /** Nombre de modifications pas encore envoyées. */
  pending: number;
  error?: string;
}

export type StoreEvent =
  | { type: 'sync'; status: SyncStatus }
  /** Les données ont changé côté serveur (ex. modification depuis un autre appareil). */
  | { type: 'data'; data: Dataset }
  /** Les données relues sont invalides : passer en lecture seule. */
  | { type: 'invalid'; error: unknown };

/**
 * Interface de stockage. L'UI ne connaît que cette interface :
 * LocalStore (mode démo) et GithubStore, éventuellement un autre backend plus tard.
 */
export interface DataStore {
  readonly kind: 'demo' | 'github';
  /** Lit, migre et valide les données. Lève DataValidationError si invalides. */
  load(): Promise<Dataset>;
  /** Applique et persiste des ops. `message` sert de message de commit. Ne lève pas en cas de réseau absent. */
  apply(ops: Op[], message: string): Promise<void>;
  /** Enregistre une image (déjà compressée) au chemin donné, ex. photos/plays/<id>-1.webp. */
  uploadPhoto(path: string, blob: Blob): Promise<void>;
  /** URL affichable (blob: ou https:) pour un chemin de photo. */
  getPhotoUrl(path: string): Promise<string>;
  /** S'abonne aux changements d'état. Renvoie la fonction de désabonnement. */
  subscribe(listener: (event: StoreEvent) => void): () => void;
  /** Relance l'envoi des modifications en attente. */
  retry(): Promise<void>;
  /** Abandonne les modifications en attente et recharge depuis le serveur. */
  discardPending(): Promise<Dataset>;
}
