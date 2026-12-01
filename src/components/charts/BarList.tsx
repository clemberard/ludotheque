import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

export interface BarListItem {
  key: string;
  label: ReactNode;
  value: number;
  /** Texte affiché à droite (par défaut : la valeur). */
  display?: string;
  to?: string;
}

/**
 * Classement en barres horizontales, une seule série : libellés et valeurs
 * écrits en clair (pas de légende ni d'info portée par la couleur seule).
 */
export function BarList({ items, unit }: { items: BarListItem[]; unit: string }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <ol className="space-y-1.5">
      {items.map((item, i) => {
        const content = (
          <div className="group grid grid-cols-[1.25rem_minmax(0,1fr)_auto] items-center gap-x-2 rounded-lg px-1 py-1 hover:bg-stone-50">
            <span className="text-right text-xs text-stone-400 tabular-nums">{i + 1}</span>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{item.label}</p>
              <div className="mt-1 h-2 rounded-full bg-stone-100" aria-hidden="true">
                {/* Barre fine, extrémité arrondie, ancrée à gauche (la base). */}
                <div className="h-2 rounded-r-[4px] bg-indigo-600 group-hover:bg-indigo-700 dark:bg-indigo-400 dark:group-hover:bg-indigo-500" style={{ width: `${(item.value / max) * 100}%` }} />
              </div>
            </div>
            <span className="text-sm font-semibold text-stone-700 tabular-nums" title={`${item.value} ${unit}`}>
              {item.display ?? item.value}
            </span>
          </div>
        );
        return <li key={item.key}>{item.to ? <Link to={item.to}>{content}</Link> : content}</li>;
      })}
    </ol>
  );
}
