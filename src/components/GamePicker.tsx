import { useMemo, useState } from 'react';
import type { Game, ID } from '../data/schema';
import { GameThumb } from './GameThumb';
import { normalize } from '../lib/text';
import type { GamePlaySummary } from '../collection/library';

interface Props {
  games: Game[];
  summaries: Map<ID, GamePlaySummary>;
  value: ID;
  onChange: (id: ID) => void;
  error?: string;
}

/** Choix du jeu : les plus récemment joués d'abord, recherche instantanée. */
export function GamePicker({ games, summaries, value, onChange, error }: Props) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(!value);
  const selected = games.find((g) => g.id === value);

  const candidates = useMemo(() => {
    const base = games.filter((g) => g.kind === 'base' && (g.status === 'owned' || g.id === value));
    const q = normalize(query);
    const matching = q ? base.filter((g) => normalize(`${g.name} ${g.publisher ?? ''}`).includes(q)) : base;
    const last = (g: Game) => summaries.get(g.id)?.lastPlayed ?? '';
    return [...matching].sort((a, b) => (last(a) === last(b) ? a.name.localeCompare(b.name, 'fr') : last(a) < last(b) ? 1 : -1)).slice(0, q ? 20 : 8);
  }, [games, summaries, query, value]);

  if (selected && !open) {
    return (
      <div className="flex items-center gap-3">
        <GameThumb game={selected} className="size-14 shrink-0 rounded-xl text-base" />
        <p className="min-w-0 flex-1 truncate text-lg font-semibold">{selected.name}</p>
        <button type="button" onClick={() => setOpen(true)} className="rounded-lg px-3 py-2 text-sm font-medium text-indigo-700 hover:bg-indigo-50">
          Changer
        </button>
      </div>
    );
  }

  return (
    <div>
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Rechercher un jeu…"
        aria-label="Rechercher un jeu"
        autoFocus={!value}
        className={`block w-full rounded-lg border bg-white px-3 py-2 text-base shadow-xs outline-none focus:ring-2 sm:text-sm ${
          error ? 'border-red-400 focus:ring-red-500/20' : 'border-stone-300 focus:border-indigo-500 focus:ring-indigo-500/20'
        }`}
      />
      {error && <p className="mt-1 text-xs text-red-700">{error}</p>}
      {!query && <p className="mt-3 mb-1 text-xs font-medium text-stone-500">Joués récemment</p>}
      <ul className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {candidates.map((g) => (
          <li key={g.id}>
            <button
              type="button"
              onClick={() => {
                onChange(g.id);
                setOpen(false);
                setQuery('');
              }}
              className={`flex w-full items-center gap-2 rounded-xl border p-2 text-left text-sm transition ${
                g.id === value ? 'border-indigo-500 bg-indigo-50' : 'border-stone-200 bg-white hover:bg-stone-50'
              }`}
            >
              <GameThumb game={g} className="size-9 shrink-0 rounded-lg text-xs" />
              <span className="line-clamp-2 font-medium">{g.name}</span>
            </button>
          </li>
        ))}
      </ul>
      {candidates.length === 0 && <p className="mt-3 text-sm text-stone-500">Aucun jeu trouvé.</p>}
    </div>
  );
}
