import { useMemo } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { useData } from '../store/useData';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { PlayRow } from '../components/PlayRow';
import { Section } from '../components/ui';
import { StatTile } from '../components/charts/StatTile';
import { BarList } from '../components/charts/BarList';
import { playerStats } from '../stats/players';
import { percent } from '../stats/common';
import { formatDate } from '../lib/dates';
import { plural } from '../lib/format';

export function PlayerPage() {
  const { id } = useParams();
  const players = useData((s) => s.data.players);
  const plays = useData((s) => s.data.plays);
  const games = useData((s) => s.data.games);
  const status = useData((s) => s.status);

  const player = players.find((p) => p.id === id);
  const stats = useMemo(() => (id ? playerStats(id, plays, games) : undefined), [id, plays, games]);
  const gamesById = useMemo(() => new Map(games.map((g) => [g.id, g])), [games]);
  const playersById = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const recent = useMemo(() => plays.filter((p) => p.participants.some((x) => x.playerId === id)).reverse().slice(0, 10), [plays, id]);

  if (!player || !stats) {
    return status === 'loading' ? <p className="text-sm text-stone-500">Chargement…</p> : <Navigate to="/joueurs" replace />;
  }

  return (
    <>
      <Link to="/joueurs" className="mb-3 inline-block text-sm text-stone-500 hover:text-stone-800">
        ← Joueurs
      </Link>
      <header className="mb-5 flex items-center gap-4">
        <PlayerAvatar player={player} className="size-16 text-2xl" />
        <div>
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
            {player.name}
            {player.isMe && <span className="text-base font-normal text-stone-400"> (moi)</span>}
          </h1>
          <p className="text-sm text-stone-500">
            {player.archived ? 'Archivé · ' : ''}
            {stats.lastPlayed ? `Dernière partie le ${formatDate(stats.lastPlayed)}` : 'Aucune partie'}
          </p>
        </div>
      </header>

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Parties" value={stats.plays} />
        <StatTile label="Victoires" value={stats.wins} detail={`sur ${plural(stats.versusPlayed, 'partie')} compétitive${stats.versusPlayed > 1 ? 's' : ''} ou en équipes`} />
        <StatTile label="Taux de victoire" value={percent(stats.winRate)} detail="hors coopératif" />
        <StatTile
          label="Coopératif"
          value={stats.coopPlayed ? percent(stats.coopRate) : '—'}
          detail={stats.coopPlayed ? `${stats.coopWins} réussite(s) sur ${stats.coopPlayed}` : 'aucune partie coop'}
        />
      </div>

      <div className="grid gap-x-4 lg:grid-cols-2">
        <Section title="Jeux préférés">
          {stats.favorites.length ? (
            <BarList
              unit="parties"
              items={stats.favorites.map((f) => ({
                key: f.game.id,
                label: f.game.name,
                value: f.count,
                display: `${f.count} · ${plural(f.wins, 'victoire')}`,
                to: `/jeux/${f.game.id}`,
              }))}
            />
          ) : (
            <p className="text-sm text-stone-500">Aucune partie.</p>
          )}
        </Section>

        <Section title="Meilleurs scores">
          {stats.bestScores.length ? (
            <ul className="divide-y divide-stone-100">
              {stats.bestScores.map((b) => (
                <li key={b.game.id}>
                  <Link to={`/parties/${b.playId}`} className="flex items-center justify-between gap-3 py-2 text-sm hover:text-indigo-700">
                    <span className="min-w-0 truncate font-medium">{b.game.name}</span>
                    <span className="shrink-0 text-right">
                      <span className="font-semibold tabular-nums">{b.score}</span>
                      <span className="block text-xs text-stone-500">{formatDate(b.date)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-stone-500">Aucun score enregistré.</p>
          )}
        </Section>
      </div>

      <Section title="Dernières parties">
        {recent.length ? (
          <ul className="-mx-3 -my-3 divide-y divide-stone-100">
            {recent.map((p) => (
              <li key={p.id}>
                <Link to={`/parties/${p.id}`} className="block hover:bg-stone-50">
                  <PlayRow play={p} game={gamesById.get(p.gameId)} players={playersById} expansions={gamesById} />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-stone-500">Aucune partie.</p>
        )}
      </Section>
    </>
  );
}
