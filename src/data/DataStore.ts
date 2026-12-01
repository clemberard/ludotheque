import type { Dataset } from './schema';
import type { Op } from './ops';

/**
 * Interface de stockage. L'UI ne connaît que cette interface :
 * LocalStore (mode démo) aujourd'hui, GithubStore en phase 2,
 * éventuellement un autre backend plus tard.
 */
export interface DataStore {
  readonly kind: 'demo' | 'github';
  /** Lit, migre et valide les données. Lève DataValidationError si invalides. */
  load(): Promise<Dataset>;
  /** Applique et persiste des ops. `message` sert de message de commit. */
  apply(ops: Op[], message: string): Promise<void>;
  /** Enregistre une image (déjà compressée) au chemin donné, ex. photos/plays/<id>-1.webp. */
  uploadPhoto(path: string, blob: Blob): Promise<void>;
  /** URL affichable (blob: ou https:) pour un chemin de photo. */
  getPhotoUrl(path: string): Promise<string>;
}
