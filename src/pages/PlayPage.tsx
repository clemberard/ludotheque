import { useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { eveningOf, eveningPath } from '../plays/evenings';
import { useData } from '../store/useData';
import { GameThumb } from '../components/GameThumb';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { Alert, Button, Section } from '../components/ui';
import { modeLabel, resultLabel } from '../components/PlayRow';
import { usePhotoUrl } from '../hooks/usePhotoUrl';
import { useCanEdit } from '../hooks/useCanEdit';
import { formatDate } from '../lib/dates';
import { formatDuration } from '../lib/format';
import { ReplayIcon } from '../components/Icons';
import type { Participant } from '../data/schema';

function Photo({ path }: { path: string }) {
  const { url, failed } = usePhotoUrl(path);
  if (!url) {
    return <div className="flex aspect-square items-center justify-center rounded-xl bg-stone-100 text-xs text-stone-500">{failed ? 'Photo introuvable' : 'Chargement…'}</div>;
  }
  return (
    <a href={url} target="_blank" rel="noreferrer">
      <img src={url} alt="" className="aspect-square w-full rounded-xl object-cover" />
    </a>
  );
}

const linkButton = 'press inline-flex min-h-11 items-center justify-center rounded-xl px-4 py-2 text-sm font-semibold md:min-h-10';

export function PlayPage() {
  const { id } = useParams();
  const plays = useData((s) => s.data.plays);
  const games = useData((s) => s.data.games);
  const players = useData((s) => s.data.players);
  const status = useData((s) => s.status);
  const apply = useData((s) => s.apply);
  const canEdit = useCanEdit();
  const navigate = useNavigate();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string>();

  const playersById = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const play = plays.find((p) => p.id === id);
  if (!play) {
    return status === 'loading' ? <p className="text-sm text-stone-500">Chargement…</p> : <Navigate to="/parties" replace />;
  }
  const game = games.find((g) => g.id === play.gameId);
  const expansions = (play.expansionIds ?? []).map((x) => games.find((g) => g.id === x)).filter((g) => g !== undefined);

  // Ordre d'affichage : par rang, puis par équipe, puis dans l'ordre de saisie.
  const ordered = [...play.participants].sort(
    (a, b) => (a.rank ?? 99) - (b.rank ?? 99) || (a.team ?? '').localeCompare(b.team ?? '', 'fr'),
  );
  const won = (p: Participant) => (play.mode === 'teams' ? !!play.winningTeam && p.team === play.winningTeam : !!p.winner);
  const result = resultLabel(play, playersById);
  const eveningSize = eveningOf(plays, play.date, play.location)?.plays.length ?? 0;

  const remove = async () => {
    try {
      await apply([{ kind: 'delete', collection: 'plays', id: play.id }], `Partie supprimée : ${game?.name ?? '?'} (${play.date})`, {
        undoLabel: `Partie de ${game?.name ?? '?'} supprimée.`,
      });
      navigate('/parties', { replace: true });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <>
      <Link to="/parties" className="press mb-4 inline-flex max-w-full items-center gap-1 truncate rounded-full bg-card px-3.5 py-1.5 text-sm font-semibold text-stone-600 shadow-card ring-1 ring-stone-900/5 dark:ring-white/10">
        ← Parties
      </Link>
      <header className="mb-5 flex items-center gap-4">
        <GameThumb game={game ?? { name: '?' }} className="size-20 shrink-0 rounded-2xl text-xl" />
        <div className="min-w-0 flex-1">
          {game ? (
            <Link to={`/jeux/${game.id}`} className="font-display text-[2rem] leading-[1.1] font-bold hover:text-indigo-700">
              {game.name}
            </Link>
          ) : (
            <p className="font-display text-[2rem] leading-[1.1] font-bold">Jeu supprimé</p>
          )}
          {expansions.length > 0 && <p className="text-sm text-violet-700">+ {expansions.map((e) => e.name).join(', ')}</p>}
          <p className="mt-1 text-sm text-stone-500">
            {formatDate(play.date)} · {modeLabel[play.mode]}
            {play.durationMin ? ` · ${formatDuration(play.durationMin)}` : ''}
            {play.location ? ` · ${play.location}` : ''}
          </p>
          {eveningSize > 1 && (
            <Link to={eveningPath(play)} className="mt-1.5 inline-block text-sm font-medium text-violet-700 hover:underline dark:text-violet-300">
              🌙 Soirée de {eveningSize} parties →
            </Link>
          )}
        </div>
      </header>

      <Section title={result || 'Résultat'}>
        <ul className="divide-y divide-stone-100">
          {ordered.map((p) => {
            const pl = playersById.get(p.playerId);
            return (
              <li key={p.playerId} className="flex items-center gap-3 py-2">
                {p.rank && <span className="w-5 text-right text-sm text-stone-400 tabular-nums">{p.rank}</span>}
                {pl && <PlayerAvatar player={pl} />}
                <Link to={`/joueurs/${p.playerId}`} className="min-w-0 flex-1 truncate font-medium hover:text-indigo-700">
                  {pl?.name ?? 'Joueur inconnu'}
                </Link>
                {p.team && <span className="rounded-full bg-stone-100 px-2 py-0.5 text-xs">{p.team}</span>}
                {p.score !== undefined && <span className="w-14 text-right font-semibold tabular-nums">{p.score}</span>}
                {play.mode !== 'coop' && <span className="w-6 text-center">{won(p) ? '🏆' : ''}</span>}
              </li>
            );
          })}
        </ul>
      </Section>

      {play.notes && (
        <Section title="Notes">
          <p className="text-sm whitespace-pre-line">{play.notes}</p>
        </Section>
      )}

      {play.photoPaths && play.photoPaths.length > 0 && (
        <Section title="Photos">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {play.photoPaths.map((path) => (
              <Photo key={path} path={path} />
            ))}
          </div>
        </Section>
      )}

      {play.createdBy && <p className="mb-4 text-xs text-stone-400">Saisie par {play.createdBy}</p>}

      {canEdit && (
        <div className="flex flex-wrap items-center gap-2">
          {game && (
            <Link to={`/parties/nouvelle?depuis=${play.id}`} className={`${linkButton} gap-1.5 btn-brand`}>
              <ReplayIcon className="size-4" /> Rejouer
            </Link>
          )}
          <Link to={`/parties/${play.id}/modifier`} className={`${linkButton} bg-card shadow-card ring-1 ring-stone-900/8 hover:bg-stone-50 dark:ring-white/10`}>
            Modifier
          </Link>
          {confirming ? (
            <>
              <span className="text-sm">Supprimer cette partie ?</span>
              <Button variant="danger" onClick={() => void remove()}>Supprimer</Button>
              <Button variant="ghost" onClick={() => setConfirming(false)}>Annuler</Button>
            </>
          ) : (
            <Button variant="ghost" className="text-red-700" onClick={() => setConfirming(true)}>
              Supprimer
            </Button>
          )}
        </div>
      )}
      {error && <div className="mt-3"><Alert tone="error">{error}</Alert></div>}
    </>
  );
}
