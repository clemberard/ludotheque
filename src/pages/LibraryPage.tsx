import { useMemo } from 'react';
import { useData } from '../store/useData';
import { GameThumb } from '../components/GameThumb';
import { PageHeader } from '../components/PageHeader';

export function LibraryPage() {
  const games = useData((s) => s.data.games);
  const plays = useData((s) => s.data.plays);
  const status = useData((s) => s.status);

  const playCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of plays) counts.set(p.gameId, (counts.get(p.gameId) ?? 0) + 1);
    return counts;
  }, [plays]);

  const owned = games.filter((g) => g.kind === 'base' && g.status === 'owned');

  return (
    <>
      <PageHeader
        title="Ludothèque"
        subtitle={status === 'loading' ? 'Chargement…' : `${owned.length} jeux · filtres et fiches en phase 3`}
      />
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {owned.map((game) => {
          const count = playCounts.get(game.id) ?? 0;
          return (
            <li key={game.id} className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xs">
              <GameThumb game={game} className="aspect-[4/3] w-full text-3xl" />
              <div className="p-3">
                <p className="truncate font-medium">{game.name}</p>
                <p className="mt-0.5 text-xs text-stone-500">
                  {count === 0 ? 'Jamais joué' : `${count} partie${count > 1 ? 's' : ''}`}
                  {game.loan && !game.loan.returnedAt && ` · prêté à ${game.loan.to}`}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
