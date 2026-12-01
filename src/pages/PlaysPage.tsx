import { useMemo } from 'react';
import { useData } from '../store/useData';
import { PageHeader } from '../components/PageHeader';
import { PlayRow } from '../components/PlayRow';
import { plural } from '../lib/format';

export function PlaysPage() {
  const plays = useData((s) => s.data.plays);
  const games = useData((s) => s.data.games);
  const players = useData((s) => s.data.players);

  const gamesById = useMemo(() => new Map(games.map((g) => [g.id, g])), [games]);
  const playersById = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const recent = useMemo(() => [...plays].reverse(), [plays]);

  return (
    <>
      <PageHeader title="Parties" subtitle={`${plural(plays.length, 'partie')} · calendrier en phase 5`} />
      <ul className="divide-y divide-stone-200 overflow-hidden rounded-2xl border border-stone-200 bg-white">
        {recent.map((play) => (
          <li key={play.id}>
            <PlayRow play={play} game={gamesById.get(play.gameId)} players={playersById} expansions={gamesById} />
          </li>
        ))}
      </ul>
    </>
  );
}
