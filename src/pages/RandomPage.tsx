import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useData } from '../store/useData';
import { PageHeader } from '../components/PageHeader';
import { GameThumb } from '../components/GameThumb';
import { Button, Section } from '../components/ui';
import { ShuffleIcon } from '../components/Icons';
import { playSummaries } from '../collection/library';
import { criteriaFromParams, criteriaToParams, eligibleGames, pickReason, weightedPick, type PickCriteria } from '../collection/pick';
import { distinctValues, normalize } from '../lib/text';
import { formatDuration, formatPlayers, plural } from '../lib/format';
import { todayISO } from '../lib/dates';
import { useCanEdit } from '../hooks/useCanEdit';

const durationOptions = [15, 30, 45, 60, 90, 120, 180];
const missingLabel = { players: 'nombre de joueurs', duration: 'durée' } as const;

const chip = (active: boolean) =>
  `rounded-full border px-3 py-1.5 text-sm font-medium transition ${
    active ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-stone-300 bg-card text-stone-700 hover:bg-stone-50'
  }`;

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
  const tags = useMemo(
    () => distinctValues(games.filter((g) => g.kind === 'base' && g.status === 'owned').flatMap((g) => g.tags ?? [])),
    [games],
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
      <PageHeader title="On joue à quoi ?" subtitle="Un tirage parmi les jeux de ta collection, qui favorise ceux qui prennent la poussière." />

      <Section title="Ce soir">
        <div className="space-y-4">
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
                className="w-16 rounded-lg border border-stone-300 bg-card px-2 py-1.5 text-base sm:text-sm"
              />
              joueurs
            </label>
            <label className="flex items-center gap-2">
              Temps dispo
              <select
                value={criteria.maxDuration ?? ''}
                onChange={(e) => update({ maxDuration: Number(e.target.value) || undefined })}
                className="rounded-lg border border-stone-300 bg-card px-2 py-1.5"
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
        <div className="rounded-2xl border border-dashed border-stone-300 bg-card p-8 text-center text-sm text-stone-600">
          Aucun jeu de ta collection ne correspond à ces critères.
        </div>
      ) : picked ? (
        <div className="mb-4 overflow-hidden rounded-2xl border border-stone-200 bg-card sm:flex">
          <GameThumb game={picked.game} className="aspect-[4/3] w-full text-4xl sm:aspect-auto sm:w-56" />
          <div className="flex-1 p-5">
            <p className="text-xs font-semibold tracking-wide text-indigo-600 uppercase">{pickReason(summaries.get(picked.game.id), today)}</p>
            <h2 className="mt-1 text-2xl font-semibold tracking-tight">{picked.game.name}</h2>
            <p className="mt-1 text-sm text-stone-500">
              {formatPlayers(picked.game)}
              {picked.game.playTimeMin ? ` · ${formatDuration(picked.game.playTimeMin)}` : ''}
            </p>
            {picked.missing.length > 0 && (
              <p className="mt-2 text-xs text-amber-800">
                À vérifier : {picked.missing.map((m) => missingLabel[m]).join(' et ')} non renseigné{picked.missing.length > 1 ? 's' : ''}.
              </p>
            )}
            <div className="mt-4 flex flex-wrap gap-2">
              {canEdit && (
                <Link
                  to={`/parties/nouvelle?jeu=${picked.game.id}`}
                  className="inline-flex items-center rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-700 dark:hover:bg-indigo-500"
                >
                  Lancer la partie
                </Link>
              )}
              {candidates.length > 1 && (
                <Button onClick={draw}>
                  <ShuffleIcon className="size-4" /> Un autre
                </Button>
              )}
              <Link to={`/jeux/${picked.game.id}`} className="inline-flex items-center rounded-lg px-3.5 py-2 text-sm font-medium text-stone-600 hover:bg-stone-100">
                Voir la fiche
              </Link>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-stone-200 bg-card p-8 text-center">
          <p className="mb-4 text-sm text-stone-600">{plural(candidates.length, 'jeu possible', 'jeux possibles')}</p>
          <Button variant="primary" onClick={draw} className="px-6 py-3 text-base">
            <ShuffleIcon className="size-5" /> Tirer au sort
          </Button>
        </div>
      )}
    </>
  );
}
