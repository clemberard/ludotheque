import { useData } from '../store/useData';
import { ComingSoon, PageHeader } from '../components/PageHeader';

export function PlayersPage() {
  const allPlayers = useData((s) => s.data.players);
  const players = allPlayers.filter((p) => !p.archived);

  return (
    <>
      <PageHeader title="Joueurs" />
      <ul className="mb-4 flex flex-wrap gap-2">
        {players.map((p) => (
          <li key={p.id} className="flex items-center gap-2 rounded-full border border-stone-200 bg-white py-1 pr-3 pl-1">
            <span
              className="flex size-7 items-center justify-center rounded-full text-xs font-semibold text-white"
              style={{ background: p.color ?? '#78716c' }}
            >
              {p.name.slice(0, 1).toUpperCase()}
            </span>
            <span className="text-sm">
              {p.name}
              {p.isMe && <span className="text-stone-400"> (moi)</span>}
            </span>
          </li>
        ))}
      </ul>
      <ComingSoon phase={4}>Gestion des joueurs et fiche joueur (stats en phase 5).</ComingSoon>
    </>
  );
}
