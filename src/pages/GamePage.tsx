import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { useData } from '../store/useData';
import { GameThumb } from '../components/GameThumb';
import { PlayRow } from '../components/PlayRow';
import { Alert, Button, Field, Section } from '../components/ui';
import { GamepadIcon, PlusIcon } from '../components/Icons';
import { isLendable, mediumOf } from '../collection/medium';
import { deleteBlocker, expansionsOf, lendGame, rateGame, returnGame, saveGameOp, suggestions } from '../collection/games';
import { priorityLabel } from '../collection/wishlist';
import { StarRating } from '../components/StarRating';
import { isLent, playSummaries } from '../collection/library';
import type { Game } from '../data/schema';
import { formatDate, nowISO, todayISO } from '../lib/dates';
import { formatDuration, formatPlayers, formatPrice, plural, scoringLabel, statusLabel } from '../lib/format';
import { normalize } from '../lib/text';
import { useCanEdit } from '../hooks/useCanEdit';
import { StatTile } from '../components/charts/StatTile';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { gameStats } from '../stats/games';
import { percent } from '../stats/common';

function Info({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-stone-500">{label}</dt>
      <dd className="font-medium">{children}</dd>
    </div>
  );
}

const linkButton =
  'press inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold md:min-h-10';

// ------------------------------------------------------------------ Prêt

function LoanSection({ game }: { game: Game }) {
  const apply = useData((s) => s.apply);
  const players = useData((s) => s.data.players);
  const games = useData((s) => s.data.games);
  const canEdit = useCanEdit();
  const [open, setOpen] = useState(false);
  const [to, setTo] = useState('');
  const [since, setSince] = useState(todayISO());
  const [error, setError] = useState<string>();

  const names = useMemo(() => {
    const all = [...players.filter((p) => !p.archived && !p.isMe).map((p) => p.name), ...suggestions(games).borrowers];
    return [...new Set(all)];
  }, [players, games]);

  const run = async (next: Game, message: string) => {
    setError(undefined);
    try {
      await apply([saveGameOp(next)], message);
      setOpen(false);
      setTo('');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const lend = (e: FormEvent) => {
    e.preventDefault();
    if (!to.trim()) return setError('Indique à qui tu prêtes le jeu.');
    const player = players.find((p) => normalize(p.name) === normalize(to));
    void run(lendGame(game, to, since, nowISO(), player?.id), `${game.name} prêté à ${to.trim()}`);
  };

  const current = isLent(game) ? game.loan : undefined;

  return (
    <Section title="Prêt">
      {current ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm">
            Prêté à <strong>{current.to}</strong> depuis le {formatDate(current.since)}.
          </p>
          {canEdit && (
            <Button variant="primary" onClick={() => void run(returnGame(game, todayISO(), nowISO()), `${game.name} rendu par ${current.to}`)}>
              Marquer comme rendu
            </Button>
          )}
        </div>
      ) : open ? (
        <form onSubmit={lend} className="grid gap-3 sm:grid-cols-[1fr_auto_auto] sm:items-end">
          <Field label="Prêté à" list="borrowers" value={to} onChange={(e) => setTo(e.target.value)} autoFocus />
          <datalist id="borrowers">
            {names.map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>
          <Field label="Depuis le" type="date" value={since} onChange={(e) => setSince(e.target.value || todayISO())} />
          <div className="flex gap-2">
            <Button type="submit" variant="primary">Prêter</Button>
            <Button variant="ghost" onClick={() => setOpen(false)}>Annuler</Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-stone-600">
            {game.loan?.returnedAt
              ? `Dernier prêt : ${game.loan.to}, rendu le ${formatDate(game.loan.returnedAt)}.`
              : 'Jamais prêté.'}
          </p>
          {canEdit && <Button onClick={() => setOpen(true)}>Prêter</Button>}
        </div>
      )}
      {error && <div className="mt-3"><Alert tone="error">{error}</Alert></div>}
    </Section>
  );
}

// ---------------------------------------------------------- Suppression

function DeleteSection({ game }: { game: Game }) {
  const data = useData((s) => s.data);
  const apply = useData((s) => s.apply);
  const navigate = useNavigate();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string>();
  const blocker = deleteBlocker(game, data);

  const remove = async () => {
    try {
      await apply([{ kind: 'delete', collection: 'games', id: game.id }], `Jeu supprimé : ${game.name}`, {
        undoLabel: `« ${game.name} » supprimé.`,
      });
      navigate(game.baseGameId ? `/jeux/${game.baseGameId}` : '/', { replace: true });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="mt-8 border-t border-stone-200 pt-4 text-sm">
      {blocker ? (
        <p className="text-stone-500">Suppression impossible. {blocker}</p>
      ) : confirming ? (
        <div className="flex flex-wrap items-center gap-2">
          <span>Supprimer définitivement « {game.name} » ?</span>
          <Button variant="danger" onClick={() => void remove()}>Supprimer</Button>
          <Button variant="ghost" onClick={() => setConfirming(false)}>Annuler</Button>
        </div>
      ) : (
        <button type="button" onClick={() => setConfirming(true)} className="font-medium text-red-700 hover:underline">
          Supprimer ce jeu
        </button>
      )}
      {error && <div className="mt-3"><Alert tone="error">{error}</Alert></div>}
    </div>
  );
}

// ----------------------------------------------------------------- Page

/** Note : un geste suffit, sans passer par le formulaire. */
function QuickRating({ game }: { game: Game }) {
  const apply = useData((s) => s.apply);
  const canEdit = useCanEdit();
  const [error, setError] = useState<string>();
  const rate = async (rating: number | undefined) => {
    setError(undefined);
    try {
      await apply([saveGameOp(rateGame(game, rating, nowISO()))], rating ? `${game.name} noté ${rating}/5` : `Note retirée : ${game.name}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  if (!canEdit && !game.rating) return null;
  return (
    <div className="mt-2">
      <StarRating value={game.rating} onChange={canEdit ? (r) => void rate(r) : undefined} showLabel size={canEdit ? 'md' : 'sm'} />
      {error && <p className="mt-1 text-xs text-red-700">{error}</p>}
    </div>
  );
}

export function GamePage() {
  const { id } = useParams();
  const games = useData((s) => s.data.games);
  const plays = useData((s) => s.data.plays);
  const players = useData((s) => s.data.players);
  const status = useData((s) => s.status);
  const canEdit = useCanEdit();

  const gamesById = useMemo(() => new Map(games.map((g) => [g.id, g])), [games]);
  const playersById = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const summaries = useMemo(() => playSummaries(plays), [plays]);

  const game = id ? gamesById.get(id) : undefined;
  if (!game) {
    return status === 'loading' ? <p className="text-sm text-stone-500">Chargement…</p> : <Navigate to="/" replace />;
  }

  const base = game.baseGameId ? gamesById.get(game.baseGameId) : undefined;
  const expansions = expansionsOf(games, game.id);
  const gamePlays = plays.filter((p) => p.gameId === game.id || p.expansionIds?.includes(game.id)).reverse();
  const summary = summaries.get(game.id);
  const playGameId = base?.id ?? game.id;
  const stats = gameStats(game, games, plays, players);
  const video = mediumOf(game, gamesById) === 'video';
  const platform = game.platform ?? base?.platform;

  return (
    <>
      <Link to={base ? `/jeux/${base.id}` : '/'} className="press mb-4 inline-flex max-w-full items-center gap-1 truncate rounded-full bg-card px-3.5 py-1.5 text-sm font-semibold text-stone-600 shadow-card ring-1 ring-stone-900/5 dark:ring-white/10">
        ← {base ? base.name : 'Ludothèque'}
      </Link>

      {/* En-tête */}
      <header className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-start">
        <GameThumb game={game} className="aspect-[4/3] w-full shrink-0 rounded-3xl font-display text-6xl shadow-lift sm:w-60" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            {video && (
              <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2 py-0.5 text-xs font-medium text-sky-900">
                <GamepadIcon className="size-3.5" strokeWidth={2.2} />
                Jeu vidéo{platform ? ` · ${platform}` : ''}
              </span>
            )}
            {game.format === 'digital' && <span className="rounded-full bg-stone-200 px-2 py-0.5 text-xs font-medium text-stone-700">Dématérialisé</span>}
            {game.kind === 'expansion' && (
              <span className="rounded-full bg-violet-100 px-2 py-0.5 text-xs font-medium text-violet-800">{video ? 'DLC' : 'Extension'}</span>
            )}
            {game.status !== 'owned' && <span className="rounded-full bg-stone-200 px-2 py-0.5 text-xs font-medium text-stone-700">{statusLabel[game.status]}</span>}
            {isLent(game) && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">Prêté</span>}
          </div>
          <h1 className="mt-1.5 text-[2rem] leading-[1.1] font-bold md:text-4xl">{game.name}</h1>
          <p className="mt-1 text-sm text-stone-500">
            {[game.publisher, game.year].filter(Boolean).join(' · ') || (base ? `Extension de ${base.name}` : '')}
          </p>
          {game.kind === 'base' && game.status !== 'wishlist' && <QuickRating game={game} />}
          <p className="mt-2 text-sm">
            {summary ? `${plural(summary.playCount, 'partie')} · dernière le ${formatDate(summary.lastPlayed!)}` : 'Jamais joué'}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {canEdit && game.status === 'owned' && (
              <Link to={`/parties/nouvelle?jeu=${playGameId}`} className={`${linkButton} btn-brand`}>
                <PlusIcon className="size-4" /> Nouvelle partie
              </Link>
            )}
            {canEdit && (
              <Link to={`/jeux/${game.id}/modifier`} className={`${linkButton} bg-card shadow-card ring-1 ring-stone-900/8 hover:bg-stone-50 dark:ring-white/10`}>
                Modifier
              </Link>
            )}
          </div>
        </div>
      </header>

      {game.status === 'wishlist' && (
        <Section title="Envie">
          <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-3">
            <Info label="Priorité">{priorityLabel[game.wish?.priority ?? 'medium']}</Info>
            <Info label="Prix repéré">{formatPrice(game.wish?.price)}</Info>
            {game.wish?.url && (
              <Info label="Boutique">
                <a href={game.wish.url} target="_blank" rel="noopener noreferrer" className="text-indigo-700 hover:underline">
                  Voir le lien ↗
                </a>
              </Info>
            )}
          </dl>
          <Link to="/envies" className="mt-4 inline-block text-sm font-medium text-indigo-700 hover:underline">
            Partager ma liste d’envies
          </Link>
        </Section>
      )}

      <Section title="Infos">
        <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
          <Info label={video ? 'Joueurs en local' : 'Joueurs'}>{formatPlayers(game)}</Info>
          <Info label={video ? 'Durée d’une session' : 'Durée'}>{formatDuration(game.playTimeMin)}</Info>
          <Info label="Âge">{game.minAge ? `${game.minAge} ans et +` : '—'}</Info>
          <Info label="Score">{game.scoring ? scoringLabel[game.scoring] : '—'}</Info>
        </dl>
        {game.tags && game.tags.length > 0 && (
          <ul className="mt-4 flex flex-wrap gap-1.5">
            {game.tags.map((t) => (
              <li key={t}>
                <Link to={`/?q=${encodeURIComponent(t)}&statut=all`} className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-sm text-indigo-800 hover:bg-indigo-100">
                  {t}
                </Link>
              </li>
            ))}
          </ul>
        )}
        {game.notes && <p className="mt-4 text-sm whitespace-pre-line text-stone-700">{game.notes}</p>}
      </Section>

      {game.kind === 'base' && (
        <Section title={`${video ? 'DLC et extensions' : 'Extensions'}${expansions.length ? ` (${expansions.length})` : ''}`}>
          {expansions.length > 0 && (
            <ul className="mb-3 divide-y divide-stone-100">
              {expansions.map((ext) => (
                <li key={ext.id}>
                  <Link to={`/jeux/${ext.id}`} className="flex items-center justify-between gap-3 py-2 hover:text-indigo-700">
                    <span className="font-medium">{ext.name}</span>
                    <span className="text-xs text-stone-500">
                      {ext.status !== 'owned' ? `${statusLabel[ext.status]} · ` : ''}
                      {plural(summaries.get(ext.id)?.playCount ?? 0, 'partie')}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {canEdit ? (
            <Link to={`/jeux/nouveau?base=${game.id}`} className="text-sm font-medium text-indigo-700 hover:underline">
              {video ? '+ Ajouter un DLC' : '+ Ajouter une extension'}
            </Link>
          ) : (
            expansions.length === 0 && <p className="text-sm text-stone-500">Aucune extension.</p>
          )}
        </Section>
      )}

      <Section title="Achat">
        <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-3">
          <Info label="Date">{game.purchase?.date ? formatDate(game.purchase.date) : '—'}</Info>
          <Info label="Prix">{formatPrice(game.purchase?.price)}</Info>
          <Info label="Lieu">{game.purchase?.place ?? '—'}</Info>
        </dl>
      </Section>

      {game.status === 'owned' && isLendable(game) && <LoanSection game={game} />}

      {stats.plays > 0 && (
        <Section title="Statistiques">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatTile label="Parties" value={stats.plays} detail={stats.totalMinutes ? `${formatDuration(stats.totalMinutes)} de jeu` : undefined} />
            {game.kind === 'base' && (
              <StatTile
                label="Coût par partie"
                value={stats.cost === undefined ? '—' : formatPrice(stats.cost)}
                detail={stats.totalPrice !== undefined ? `${formatPrice(stats.totalPrice)} avec les extensions` : 'prix inconnu'}
              />
            )}
            {stats.best && (
              <StatTile
                label="Meilleur score"
                value={stats.best.score}
                detail={`${playersById.get(stats.best.playerId)?.name ?? '?'} · ${formatDate(stats.best.date)}`}
              />
            )}
            {stats.coop && (
              <StatTile label="Réussite en coop" value={percent(stats.coop.rate)} detail={`${stats.coop.wins} sur ${stats.coop.played}`} />
            )}
          </div>
          {stats.winRates.length > 0 && (
            <div className="mt-4">
              <p className="mb-2 text-sm font-medium">Taux de victoire par joueur</p>
              <ul className="divide-y divide-stone-100 text-sm">
                {stats.winRates.map((r) => (
                  <li key={r.player.id} className="flex items-center gap-2 py-1.5">
                    <PlayerAvatar player={r.player} className="size-6 text-[11px]" />
                    <Link to={`/joueurs/${r.player.id}`} className="min-w-0 flex-1 truncate hover:text-indigo-700">
                      {r.player.name}
                    </Link>
                    <span className="text-xs text-stone-500 tabular-nums">
                      {r.wins} / {r.played}
                    </span>
                    <span className="w-12 text-right font-semibold tabular-nums">{percent(r.winRate)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Section>
      )}

      <Section title={`Historique des parties${gamePlays.length ? ` (${gamePlays.length})` : ''}`}>
        {gamePlays.length === 0 ? (
          <p className="text-sm text-stone-500">Aucune partie pour l’instant.</p>
        ) : (
          <ul className="-mx-3 -my-3 divide-y divide-stone-100">
            {gamePlays.map((p) => (
              <li key={p.id}>
                <PlayRow play={p} players={playersById} hideGame expansions={gamesById} />
              </li>
            ))}
          </ul>
        )}
      </Section>

      {canEdit && <DeleteSection game={game} />}
    </>
  );
}
