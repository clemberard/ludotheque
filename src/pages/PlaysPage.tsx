import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Section, Segmented } from '../components/ui';
import { Heatmap } from '../components/charts/Heatmap';
import { MonthCalendar } from '../components/charts/MonthCalendar';
import { playsByDay } from '../stats/history';
import { formatDate, parseISODate, todayISO } from '../lib/dates';
import { useData } from '../store/useData';
import { PageHeader } from '../components/PageHeader';
import { PlayRow } from '../components/PlayRow';
import { PlusIcon, ReplayIcon } from '../components/Icons';
import { plural } from '../lib/format';
import { normalize } from '../lib/text';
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

  // Vue calendrier (gardée dans l'URL pour le retour arrière).
  const [params, setParams] = useSearchParams();
  const view = params.get('vue') === 'calendrier' ? 'calendar' : 'list';
  const today = todayISO();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [selectedDay, setSelectedDay] = useState<string>();
  const byDay = useMemo(() => playsByDay(plays), [plays]);
  const dayCounts = useMemo(() => new Map([...byDay].map(([d, l]) => [d, l.length])), [byDay]);
  const selectDay = (day: string) => {
    setSelectedDay(day);
    setMonth(day.slice(0, 7));
  };
  const viewToggle = (
    <div className="mb-4">
      <Segmented
        label="Affichage"
        value={view}
        onChange={(v) => setParams(v === 'calendar' ? { vue: 'calendrier' } : {}, { replace: true })}
        options={[
          { value: 'list', label: 'Liste' },
          { value: 'calendar', label: 'Calendrier' },
        ]}
      />
    </div>
  );

  if (view === 'calendar') {
    const dayPlays = selectedDay ? (byDay.get(selectedDay) ?? []) : [];
    return (
      <>
        <PageHeader title="Parties" subtitle={plural(plays.length, 'partie')} />
        {viewToggle}
        <Section title="12 derniers mois">
          <Heatmap counts={dayCounts} end={today} selected={selectedDay} onSelect={selectDay} />
        </Section>
        <Section title="Mois">
          <MonthCalendar
            month={month}
            onMonthChange={setMonth}
            byDay={byDay}
            gamesById={gamesById}
            today={today}
            selected={selectedDay}
            onSelect={setSelectedDay}
          />
        </Section>
        {selectedDay && (
          <Section title={formatDate(selectedDay)}>
            {dayPlays.length === 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-stone-500">
                Aucune partie ce jour-là.
                {canEdit && selectedDay <= today && (
                  <Link to={`/parties/nouvelle?date=${selectedDay}`} className="font-medium text-indigo-700 hover:underline">
                    Ajouter une partie à cette date
                  </Link>
                )}
              </div>
            ) : (
              <ul className="-mx-3 -my-3 divide-y divide-stone-100">
                {dayPlays.map((play) => (
                  <li key={play.id} className="flex items-center">
                    <Link to={`/parties/${play.id}`} className="block min-w-0 flex-1 hover:bg-stone-50">
                      <PlayRow play={play} game={gamesById.get(play.gameId)} players={playersById} expansions={gamesById} />
                    </Link>
                    {canEdit && gamesById.has(play.gameId) && (
                      <Link
                        to={`/parties/nouvelle?depuis=${play.id}`}
                        title="Rejouer (mêmes joueurs, aujourd’hui)"
                        aria-label={`Rejouer à ${gamesById.get(play.gameId)!.name} avec les mêmes joueurs`}
                        className="mr-2 shrink-0 rounded-lg p-2 text-stone-400 hover:bg-stone-100 hover:text-indigo-700"
                      >
                        <ReplayIcon className="size-5" />
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Section>
        )}
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Parties"
        subtitle={query ? `${plural(shown, 'partie')} sur ${plays.length}` : plural(plays.length, 'partie')}
        actions={
          canEdit && (
            <Link
              to="/parties/nouvelle"
              className="hidden items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-700 dark:hover:bg-indigo-500 md:inline-flex"
            >
              <PlusIcon className="size-4" /> Nouvelle partie
            </Link>
          )
        }
      />
      {viewToggle}
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Rechercher un jeu, un joueur, un lieu…"
        aria-label="Rechercher une partie"
        className="mb-4 block w-full rounded-lg border border-stone-300 bg-card px-3 py-2 text-base shadow-xs outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 sm:text-sm"
      />

      {plays.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-300 bg-card p-8 text-center text-sm text-stone-600">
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
              <ul className="divide-y divide-stone-200 overflow-hidden rounded-2xl border border-stone-200 bg-card">
                {list.map((play) => (
                  <li key={play.id} className="flex items-center">
                    <Link to={`/parties/${play.id}`} className="block min-w-0 flex-1 hover:bg-stone-50">
                      <PlayRow play={play} game={gamesById.get(play.gameId)} players={playersById} expansions={gamesById} />
                    </Link>
                    {canEdit && gamesById.has(play.gameId) && (
                      <Link
                        to={`/parties/nouvelle?depuis=${play.id}`}
                        title="Rejouer (mêmes joueurs, aujourd’hui)"
                        aria-label={`Rejouer à ${gamesById.get(play.gameId)!.name} avec les mêmes joueurs`}
                        className="mr-2 shrink-0 rounded-lg p-2 text-stone-400 hover:bg-stone-100 hover:text-indigo-700"
                      >
                        <ReplayIcon className="size-5" />
                      </Link>
                    )}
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
