import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useData } from '../store/useData';
import { PageHeader } from '../components/PageHeader';
import { GameThumb } from '../components/GameThumb';
import { Button, Section, Segmented, buttonClass, chipClass as chip } from '../components/ui';
import { GamepadIcon, ShuffleIcon } from '../components/Icons';
import { hasVideoGames, isVideo, mediumOptions } from '../collection/medium';
import { StarRating } from '../components/StarRating';
import { playSummaries } from '../collection/library';
import { criteriaFromParams, criteriaToParams, eligibleGames, pickReason, weightedPick, type PickCriteria } from '../collection/pick';
import { distinctValues, normalize } from '../lib/text';
import { formatDuration, formatPlayers, plural } from '../lib/format';
import { todayISO } from '../lib/dates';
import { useCanEdit } from '../hooks/useCanEdit';

const durationOptions = [15, 30, 45, 60, 90, 120, 180];
const missingLabel = { players: 'nombre de joueurs', duration: 'durée' } as const;

export function RandomPage() {
  const games = useData((s) => s.data.games);
  const plays = useData((s) => s.data.plays);
  const canEdit = useCanEdit();

  const [params, setParams] = useSearchParams();
  const criteria = useMemo(() => criteriaFromParams(params), [params]);
  const [pickedId, setPickedId] = useState<string>();
  const update = (patch: Partial<PickCriteria>) => {
    setParams(criteriaToParams({ ...criteria, ...patch }), { replace: true });
    setPickedId(undefined);
  };

  const summaries = useMemo(() => playSummaries(plays), [plays]);
  const candidates = useMemo(() => eligibleGames(games, criteria), [games, criteria]);
  const showMedium = useMemo(() => hasVideoGames(games.filter((g) => g.kind === 'base' && g.status === 'owned')), [games]);
  // Les tags proposés suivent le support choisi.
  const tags = useMemo(
    () =>
      distinctValues(
        games
          .filter((g) => g.kind === 'base' && g.status === 'owned' && (criteria.medium === 'all' || (g.medium ?? 'board') === criteria.medium))
          .flatMap((g) => g.tags ?? []),
      ),
    [games, criteria.medium],
  );
  const picked = candidates.find((c) => c.game.id === pickedId);
  const today = todayISO();

  const draw = () => setPickedId(weightedPick(candidates, summaries, { today, pure: criteria.pure, previousId: pickedId })?.game.id);
  const toggleTag = (tag: string) => {
    const on = criteria.tags.some((t) => normalize(t) === normalize(tag));
    update({ tags: on ? criteria.tags.filter((t) => normalize(t) !== normalize(tag)) : [...criteria.tags, tag] });
  };

  return (
    <>
      <PageHeader
        title="On joue à quoi ?"
        subtitle={`Un tirage parmi les jeux de ta collection${showMedium ? ', sur la table ou sur l’écran' : ''}, qui favorise ceux qui prennent la poussière.`}
      />

      <Section title="Ce soir">
        <div className="space-y-4">
          {showMedium && (
            <Segmented
              label="Support"
              value={criteria.medium}
              onChange={(medium) => update({ medium, tags: [] })}
              options={mediumOptions.map((o) => (o.value === 'all' ? { ...o, label: 'Les deux' } : o))}
            />
          )}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3 text-sm">
            <label className="flex items-center gap-2">
              On est
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={20}
                value={criteria.players ?? ''}
                onChange={(e) => update({ players: Number(e.target.value) || undefined })}
                className="w-16 input px-2.5 py-2 md:text-sm"
              />
              joueurs
            </label>
            <label className="flex items-center gap-2">
              Temps dispo
              <select
                value={criteria.maxDuration ?? ''}
                onChange={(e) => update({ maxDuration: Number(e.target.value) || undefined })}
                className="input px-2.5 py-2 md:text-sm"
              >
                <option value="">Peu importe</option>
                {durationOptions.map((d) => (
                  <option key={d} value={d}>
                    {formatDuration(d)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {tags.length > 0 && (
            <div className="flex flex-wrap gap-2" role="group" aria-label="Tags">
              {tags.map((t) => (
                <button key={t} type="button" className={chip(criteria.tags.some((x) => normalize(x) === normalize(t)))} onClick={() => toggleTag(t)}>
                  {t}
                </button>
              ))}
            </div>
          )}
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={criteria.includeLent} onChange={(e) => update({ includeLent: e.target.checked })} className="size-4 accent-indigo-600" />
              Inclure les jeux prêtés
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={criteria.pure} onChange={(e) => update({ pure: e.target.checked })} className="size-4 accent-indigo-600" />
              Tirage purement aléatoire
            </label>
          </div>
        </div>
      </Section>

      {candidates.length === 0 ? (
        <div className="empty-state">
          Aucun jeu de ta collection ne correspond à ces critères.
        </div>
      ) : picked ? (
        <div key={picked.game.id} className="card mb-4 animate-pop overflow-hidden sm:flex">
          <div className="relative">
            <GameThumb game={picked.game} className="aspect-[4/3] w-full font-display text-5xl sm:aspect-auto sm:h-full sm:w-60" />
            <div className="absolute inset-x-0 bottom-0 h-16 bg-linear-to-t from-black/30 to-transparent sm:hidden" />
          </div>
          <div className="flex-1 p-5">
            <p className="inline-flex rounded-full bg-indigo-50 px-2.5 py-1 text-[11px] font-bold tracking-wide text-indigo-700 uppercase">
              {pickReason(summaries.get(picked.game.id), today)}
            </p>
            <h2 className="mt-2 text-3xl leading-tight font-bold">{picked.game.name}</h2>
            {picked.game.rating && (
              <div className="mt-1">
                <StarRating value={picked.game.rating} size="sm" />
              </div>
            )}
            <p className="mt-1 text-sm text-stone-500">
              {isVideo(picked.game) && (
                <span className="mr-1 inline-flex items-center gap-1 font-semibold text-stone-700 dark:text-stone-300">
                  <GamepadIcon className="size-4" strokeWidth={2.2} />
                  {picked.game.platform ?? 'Jeu vidéo'} ·
                </span>
              )}
              {formatPlayers(picked.game)}
              {picked.game.playTimeMin ? ` · ${formatDuration(picked.game.playTimeMin)}` : ''}
            </p>
            {picked.missing.length > 0 && (
              <p className="mt-2 text-xs text-amber-800">
                À vérifier : {picked.missing.map((m) => missingLabel[m]).join(' et ')} non renseigné{picked.missing.length > 1 ? 's' : ''}.
              </p>
            )}
            <div className="mt-5 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
              {canEdit && (
                <Link to={`/parties/nouvelle?jeu=${picked.game.id}`} className={buttonClass('primary', 'col-span-2')}>
                  Lancer la partie
                </Link>
              )}
              {candidates.length > 1 && (
                <Button onClick={draw}>
                  <ShuffleIcon className="size-4" /> Un autre
                </Button>
              )}
              <Link to={`/jeux/${picked.game.id}`} className={buttonClass('ghost')}>
                Voir la fiche
              </Link>
            </div>
          </div>
        </div>
      ) : (
        <div className="card relative overflow-hidden p-8 text-center">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_80%_at_50%_0%,rgb(139_92_246/0.14),transparent_70%)]" />
          <div className="relative">
            <div className="mx-auto mb-4 flex size-16 rotate-6 items-center justify-center rounded-2xl btn-brand">
              <ShuffleIcon className="size-8" strokeWidth={2} />
            </div>
            <p className="font-display text-xl font-bold">{plural(candidates.length, 'jeu possible', 'jeux possibles')}</p>
            <p className="mt-1 mb-5 text-sm text-stone-500">Laisse le hasard décider.</p>
            <Button variant="primary" onClick={draw} className="w-full px-6 py-3 text-base sm:w-auto">
              <ShuffleIcon className="size-5" /> Tirer au sort
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
