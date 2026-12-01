import { Link } from 'react-router-dom';
import { useData } from '../store/useData';

/** Pastille d'état de synchronisation (mode GitHub uniquement). */
export function SyncBadge({ compact = false }: { compact?: boolean }) {
  const kind = useData((s) => s.store.kind);
  const sync = useData((s) => s.sync);
  const status = useData((s) => s.status);

  if (kind !== 'github' || status === 'loading') return null;
  // En version compacte (mobile), on ne montre que ce qui demande l'attention.
  if (compact && sync.state === 'idle' && sync.pending === 0) return null;

  const { label, className } = (() => {
    switch (sync.state) {
      case 'syncing':
        return { label: 'Synchronisation…', className: 'bg-indigo-50 text-indigo-700' };
      case 'offline':
        return { label: `Hors ligne · ${sync.pending} en attente`, className: 'bg-amber-50 text-amber-800' };
      case 'error':
        return { label: `Non synchronisé (${sync.pending})`, className: 'bg-red-50 text-red-700' };
      default:
        return sync.pending > 0
          ? { label: `Non synchronisé (${sync.pending})`, className: 'bg-amber-50 text-amber-800' }
          : { label: 'Synchronisé', className: 'bg-emerald-50 text-emerald-700' };
    }
  })();

  return (
    <Link
      to="/parametres"
      title={sync.error}
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${className}`}
    >
      <span
        className={`size-1.5 rounded-full bg-current ${sync.state === 'syncing' ? 'animate-pulse' : ''}`}
        aria-hidden="true"
      />
      {label}
    </Link>
  );
}
