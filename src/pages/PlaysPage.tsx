import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useData } from '../store/useData';
import { PageHeader } from '../components/PageHeader';
import { PlayRow } from '../components/PlayRow';
import { PlusIcon } from '../components/Icons';
import { plural } from '../lib/format';
import { normalize } from '../lib/text';
import { parseISODate } from '../lib/dates';
import { useCanEdit } from '../hooks/useCanEdit';
import type { Play } from '../data/schema';

const monthFormat = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' });
const monthLabel = (date: string) => {
  const s = monthFormat.format(parseISODate(date.slice(0, 7) + '-01'));
  return s.charAt(0).toUpperCase() + s.slice(1);
};

export function PlaysPage() {
  const plays = useData((s) => s.data.plays);
  const games = useData((s) => s.data.games);
  const players = useData((s) => s.data.players);
  const canEdit = useCanEdit();
  const [query, setQuery] = useState('');

  const gamesById = useMemo(() => new Map(games.map((g) => [g.id, g])), [games]);
  const playersById = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);

  /** Parties les plus récentes d'abord, groupées par mois. */
  const months = useMemo(() => {
    const q = normalize(query);
    const matches = (p: Play) => {
      if (!q) return true;
      const text = [
        gamesById.get(p.gameId)?.name,
        p.location,
        p.notes,
        ...p.participants.map((x) => playersById.get(x.playerId)?.name),
      ].join(' ');
      return normalize(text).includes(q);
    };
    const groups: { month: string; plays: Play[] }[] = [];
    for (const p of [...plays].reverse()) {
      if (!matches(p)) continue;
      const month = p.date.slice(0, 7);
      const last = groups.at(-1);
      if (last?.month === month) last.plays.push(p);
      else groups.push({ month, plays: [p] });
    }
    return groups;
  }, [plays, query, gamesById, playersById]);

  const shown = months.reduce((n, m) => n + m.plays.length, 0);

  return (
    <>
      <PageHeader
        title="Parties"
        subtitle={query ? `${plural(shown, 'partie')} sur ${plays.length}` : plural(plays.length, 'partie')}
        actions={
          canEdit && (
            <Link
              to="/parties/nouvelle"
              className="hidden items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-700 md:inline-flex"
            >
              <PlusIcon className="size-4" /> Nouvelle partie
            </Link>
          )
        }
      />
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Rechercher un jeu, un joueur, un lieu…"
        aria-label="Rechercher une partie"
        className="mb-4 block w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-base shadow-xs outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 sm:text-sm"
      />

      {plays.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-8 text-center text-sm text-stone-600">
          <p>Aucune partie enregistrée.</p>
          {canEdit && (
            <Link to="/parties/nouvelle" className="mt-2 inline-block font-medium text-indigo-700 hover:underline">
              Enregistrer une partie
            </Link>
          )}
        </div>
      ) : months.length === 0 ? (
        <p className="text-sm text-stone-500">Aucune partie ne correspond.</p>
      ) : (
        <div className="space-y-6">
          {months.map(({ month, plays: list }) => (
            <section key={month}>
              <h2 className="mb-2 text-sm font-semibold text-stone-500">
                {monthLabel(month)} <span className="font-normal">· {list.length}</span>
              </h2>
              <ul className="divide-y divide-stone-200 overflow-hidden rounded-2xl border border-stone-200 bg-white">
                {list.map((play) => (
                  <li key={play.id}>
                    <Link to={`/parties/${play.id}`} className="block hover:bg-stone-50">
                      <PlayRow play={play} game={gamesById.get(play.gameId)} players={playersById} expansions={gamesById} />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
