import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useData } from '../store/useData';
import { PageHeader } from '../components/PageHeader';
import { Alert, Button, Field, Section, Segmented, TextAreaField } from '../components/ui';
import { GamePicker } from '../components/GamePicker';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { PhotoPicker, type NewPhoto } from '../components/PhotoPicker';
import { playSummaries } from '../collection/library';
import { expansionsOf } from '../collection/games';
import {
  buildPlay,
  findPlayerByName,
  hasDefaultParticipants,
  lastPlayOf,
  locations,
  newPlayer,
  newPlayForm,
  replayForm,
  suggestedParticipants,
  nextPhotoPaths,
  playToForm,
  recentPlayers,
  savePlayerOp,
  savePlayOp,
  teamNames,
  teamsOf,
  withAutoWinners,
  type ParticipantForm,
  type PlayFormErrors,
  type PlayFormValues,
} from '../plays/plays';
import type { Play, Player } from '../data/schema';
import type { Op } from '../data/ops';
import { formatDate, nowISO, todayISO } from '../lib/dates';
import { imageExtension } from '../lib/image';
import { useCanEdit } from '../hooks/useCanEdit';

const modeOptions: { value: Play['mode']; label: string }[] = [
  { value: 'competitive', label: 'Compétitif' },
  { value: 'coop', label: 'Coopératif' },
  { value: 'teams', label: 'Équipes' },
];

export function PlayFormPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const games = useData((s) => s.data.games);
  const plays = useData((s) => s.data.plays);
  const players = useData((s) => s.data.players);
  const status = useData((s) => s.status);
  const store = useData((s) => s.store);
  const login = useData((s) => s.config?.login);
  const apply = useData((s) => s.apply);
  const canEdit = useCanEdit();

  const existing = id ? plays.find((p) => p.id === id) : undefined;

  // « Rejouer » : /parties/nouvelle?depuis=<playId>
  const source = !id ? plays.find((p) => p.id === params.get('depuis')) : undefined;
  const [values, setValues] = useState<PlayFormValues>(() => {
    if (existing) return playToForm(existing);
    const date = /^\d{4}-\d{2}-\d{2}$/.test(params.get('date') ?? '') ? params.get('date')! : todayISO();
    if (source) return replayForm(source, players, date);
    return newPlayForm(plays, players, date, params.get('jeu') ?? '');
  });
  /** Jeu dont on a repris les joueurs de la dernière partie (pour l'indiquer). */
  const [playersFrom, setPlayersFrom] = useState<string | undefined>(() => {
    if (existing || source) return undefined;
    const gameId = params.get('jeu');
    return gameId && lastPlayOf(plays, gameId) ? gameId : undefined;
  });
  const loadedFor = useRef(existing?.id);
  useEffect(() => {
    if (existing && loadedFor.current !== existing.id) {
      loadedFor.current = existing.id;
      setValues(playToForm(existing));
      setKeptPhotos(existing.photoPaths ?? []);
    }
  }, [existing]);

  // Joueurs créés dans ce formulaire : enregistrés avec la partie.
  const [createdPlayers, setCreatedPlayers] = useState<Player[]>([]);
  const [newName, setNewName] = useState('');
  const [keptPhotos, setKeptPhotos] = useState<string[]>(existing?.photoPaths ?? []);
  const [newPhotos, setNewPhotos] = useState<NewPhoto[]>([]);
  const [errors, setErrors] = useState<PlayFormErrors>({});
  const [saveError, setSaveError] = useState<string>();
  const [saving, setSaving] = useState(false);

  const summaries = useMemo(() => playSummaries(plays), [plays]);
  const allPlayers = useMemo(() => [...players, ...createdPlayers], [players, createdPlayers]);
  const playersById = useMemo(() => new Map(allPlayers.map((p) => [p.id, p])), [allPlayers]);
  const recent = useMemo(() => [...recentPlayers(players, plays), ...createdPlayers], [players, plays, createdPlayers]);
  const knownLocations = useMemo(() => locations(plays), [plays]);
  const knownTeams = useMemo(() => teamNames(plays), [plays]);

  const game = games.find((g) => g.id === values.gameId);
  const scoring = game?.scoring;
  const showScores = values.mode !== 'coop' && scoring !== 'none';
  const ownedExpansions = game ? expansionsOf(games, game.id).filter((e) => e.status === 'owned' || values.expansionIds.includes(e.id)) : [];

  if (id && !existing) {
    return status === 'loading' ? <p className="text-sm text-stone-500">Chargement…</p> : <Navigate to="/parties" replace />;
  }

  /** Toute modification passe par ici : les gagnants automatiques sont recalculés. */
  const update = (patch: Partial<PlayFormValues>) => {
    setValues((v) => withAutoWinners({ ...v, ...patch }, games.find((g) => g.id === (patch.gameId ?? v.gameId))?.scoring));
    setErrors({});
  };
  const updateParticipant = (playerId: string, patch: Partial<ParticipantForm>) =>
    update({ participants: values.participants.map((p) => (p.playerId === playerId ? { ...p, ...patch } : p)) });

  const selectGame = (gameId: string) => {
    const patch: Partial<PlayFormValues> = { gameId, expansionIds: [] };
    if (!existing) {
      const last = lastPlayOf(plays, gameId);
      if (last) patch.mode = last.mode;
      // Joueurs pas encore choisis : on reprend ceux de la dernière partie de ce jeu.
      if (last && hasDefaultParticipants(values, players)) {
        patch.participants = suggestedParticipants(plays, players, gameId);
        setPlayersFrom(gameId);
      } else if (playersFrom) setPlayersFrom(undefined);
    }
    update(patch);
  };

  const togglePlayer = (playerId: string) => {
    setPlayersFrom(undefined);
    const has = values.participants.some((p) => p.playerId === playerId);
    update({
      participants: has
        ? values.participants.filter((p) => p.playerId !== playerId)
        : [...values.participants, { playerId, score: '', team: '', winner: false }],
    });
  };

  const addPlayer = () => {
    const name = newName.trim();
    if (!name) return;
    const known = findPlayerByName(allPlayers, name);
    const player = known ?? newPlayer(crypto.randomUUID(), name, allPlayers);
    if (!known) setCreatedPlayers((c) => [...c, player]);
    if (player.archived) {
      setSaveError(`${player.name} est archivé : réactive ce joueur dans l’écran Joueurs.`);
    } else if (!values.participants.some((p) => p.playerId === player.id)) {
      update({ participants: [...values.participants, { playerId: player.id, score: '', team: '', winner: false }] });
    }
    setNewName('');
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    setSaveError(undefined);
    const playId = existing?.id ?? crypto.randomUUID();
    const newPaths = nextPhotoPaths(playId, [...(existing?.photoPaths ?? []), ...keptPhotos], newPhotos.map((p) => imageExtension(p.blob)));
    const result = buildPlay(values, {
      id: playId,
      now: nowISO(),
      game,
      existing,
      createdBy: login,
      photoPaths: [...keptPhotos, ...newPaths],
    });
    if ('errors' in result) {
      setErrors(result.errors);
      return;
    }
    setSaving(true);
    try {
      // Les photos d'abord : la partie qui les référence ne part qu'après.
      for (const [i, photo] of newPhotos.entries()) await store.uploadPhoto(newPaths[i]!, photo.blob);
      const usedNewPlayers = createdPlayers.filter((p) => result.play.participants.some((x) => x.playerId === p.id));
      const ops: Op[] = [...usedNewPlayers.map(savePlayerOp), savePlayOp(result.play)];
      await apply(ops, `${existing ? 'Partie modifiée' : 'Partie ajoutée'} : ${game?.name ?? '?'} (${result.play.date})`);
      navigate(`/parties/${playId}`, { replace: true });
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : String(err));
      setSaving(false);
    }
  };

  const teams = teamsOf(values);
  const teamSuggestions = [...new Set([...teams, ...knownTeams])];

  return (
    <>
      <PageHeader title={existing ? 'Modifier la partie' : 'Nouvelle partie'} />
      {!canEdit && <div className="mb-4"><Alert tone="warning">Les données sont en lecture seule : modification impossible.</Alert></div>}
      {source && (
        <div className="mb-4">
          <Alert tone="info">
            Reprise de la partie du {formatDate(source.date)} : mêmes joueurs{source.location ? ', même lieu' : ''}, scores à saisir.
          </Alert>
        </div>
      )}

      <form onSubmit={(e) => void submit(e)} noValidate>
        <Section title="Jeu">
          <GamePicker games={games} summaries={summaries} value={values.gameId} onChange={selectGame} error={errors.gameId} />
          {ownedExpansions.length > 0 && (
            <fieldset className="mt-4">
              <legend className="text-sm font-medium">Extensions utilisées</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {ownedExpansions.map((ext) => {
                  const on = values.expansionIds.includes(ext.id);
                  return (
                    <button
                      key={ext.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => update({ expansionIds: on ? values.expansionIds.filter((x) => x !== ext.id) : [...values.expansionIds, ext.id] })}
                      className={`rounded-full border px-3 py-1.5 text-sm font-medium ${on ? 'border-violet-600 bg-violet-600 text-white' : 'border-stone-300 bg-card'}`}
                    >
                      {ext.name}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          )}
        </Section>

        <Section title="Partie">
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <Field label="Date" type="date" value={values.date} onChange={(e) => update({ date: e.target.value })} error={errors.date} />
              <Field
                label="Durée (min)"
                inputMode="numeric"
                value={values.durationMin}
                onChange={(e) => update({ durationMin: e.target.value })}
                error={errors.durationMin}
                placeholder={game?.playTimeMin ? String(game.playTimeMin) : ''}
              />
            </div>
            <Segmented label="Mode" value={values.mode} onChange={(mode) => update({ mode, winnersTouched: existing ? values.winnersTouched : false })} options={modeOptions} />
          </div>
        </Section>

        <Section title="Joueurs">
          {/* Sélection rapide : joueurs récents en premier */}
          <div className="flex flex-wrap gap-2">
            {recent.map((pl) => {
              const on = values.participants.some((p) => p.playerId === pl.id);
              return (
                <button
                  key={pl.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => togglePlayer(pl.id)}
                  className={`flex items-center gap-2 rounded-full border py-1 pr-3 pl-1 text-sm font-medium transition ${
                    on ? 'border-indigo-600 bg-indigo-50 text-indigo-900' : 'border-stone-300 bg-card text-stone-700'
                  }`}
                >
                  <PlayerAvatar player={pl} />
                  {pl.name}
                </button>
              );
            })}
          </div>
          <div className="mt-3 flex gap-2">
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addPlayer();
                }
              }}
              placeholder="Nouveau joueur…"
              aria-label="Nom du nouveau joueur"
              className="min-w-0 flex-1 rounded-lg border border-stone-300 bg-card px-3 py-2 text-base shadow-xs outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 sm:text-sm"
            />
            <Button onClick={addPlayer} disabled={!newName.trim()}>Ajouter</Button>
          </div>
          {playersFrom && playersFrom === values.gameId && (
            <p className="mt-2 text-xs text-stone-500">Joueurs repris de la dernière partie de {game?.name ?? 'ce jeu'}.</p>
          )}
          {errors.participants && <p className="mt-2 text-xs text-red-700">{errors.participants}</p>}

          {/* Une ligne par participant */}
          {values.participants.length > 0 && (
            <ul className="mt-4 divide-y divide-stone-100 rounded-xl border border-stone-200">
              {values.participants.map((p) => {
                const pl = playersById.get(p.playerId);
                return (
                  <li key={p.playerId} className="flex flex-wrap items-center gap-2 p-2.5">
                    {pl && <PlayerAvatar player={pl} className="size-8 text-sm" />}
                    <span className="min-w-20 flex-1 truncate font-medium">{pl?.name ?? '?'}</span>
                    {values.mode === 'teams' && (
                      <input
                        value={p.team}
                        onChange={(e) => updateParticipant(p.playerId, { team: e.target.value })}
                        list="teams"
                        placeholder="Équipe"
                        aria-label={`Équipe de ${pl?.name}`}
                        className="w-28 rounded-lg border border-stone-300 px-2 py-1.5 text-base sm:text-sm"
                      />
                    )}
                    {showScores && (
                      <input
                        value={p.score}
                        onChange={(e) => updateParticipant(p.playerId, { score: e.target.value })}
                        inputMode="decimal"
                        placeholder="Score"
                        aria-label={`Score de ${pl?.name}`}
                        className="w-20 rounded-lg border border-stone-300 px-2 py-1.5 text-right text-base tabular-nums sm:text-sm"
                      />
                    )}
                    {values.mode === 'competitive' && (
                      <button
                        type="button"
                        aria-pressed={p.winner}
                        aria-label={`${pl?.name} a gagné`}
                        onClick={() =>
                          setValues((v) => ({
                            ...v,
                            winnersTouched: true,
                            participants: v.participants.map((x) => (x.playerId === p.playerId ? { ...x, winner: !x.winner } : x)),
                          }))
                        }
                        className={`rounded-lg px-2.5 py-1.5 text-sm font-medium ${p.winner ? 'bg-amber-100 text-amber-900' : 'text-stone-400 hover:bg-stone-100'}`}
                      >
                        🏆
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          <datalist id="teams">
            {teamSuggestions.map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
          {errors.scores && <p className="mt-2 text-xs text-red-700">{errors.scores}</p>}
          {errors.teams && <p className="mt-2 text-xs text-red-700">{errors.teams}</p>}
          {values.mode === 'competitive' && values.participants.length > 0 && (
            <p className="mt-2 text-xs text-stone-500">
              {scoring === 'none'
                ? 'Jeu sans score : touche 🏆 pour désigner le ou les gagnants.'
                : values.winnersTouched
                  ? 'Gagnants choisis à la main.'
                  : `Gagnant désigné automatiquement (${scoring === 'low' ? 'score le plus bas' : 'score le plus haut'}) — touche 🏆 pour corriger.`}
            </p>
          )}

          {values.mode === 'coop' && (
            <div className="mt-4">
              <Segmented
                label="Résultat"
                value={values.coopResult}
                onChange={(coopResult) => update({ coopResult })}
                options={[
                  { value: 'win', label: '🎉 Victoire' },
                  { value: 'loss', label: '💀 Défaite' },
                ]}
              />
              {errors.coopResult && <p className="mt-1 text-xs text-red-700">{errors.coopResult}</p>}
            </div>
          )}
          {values.mode === 'teams' && teams.length >= 2 && (
            <div className="mt-4">
              <p className="mb-1 text-sm font-medium">Équipe gagnante</p>
              <Segmented
                label="Équipe gagnante"
                value={values.winningTeam}
                onChange={(winningTeam) => setValues((v) => ({ ...v, winningTeam, winnersTouched: true }))}
                options={[...teams.map((t) => ({ value: t, label: t })), { value: '', label: 'Match nul' }]}
              />
            </div>
          )}
        </Section>

        <Section title="Détails">
          <div className="space-y-4">
            <Field label="Lieu" list="locations" value={values.location} onChange={(e) => update({ location: e.target.value })} />
            <datalist id="locations">
              {knownLocations.map((l) => (
                <option key={l} value={l} />
              ))}
            </datalist>
            <TextAreaField label="Notes" value={values.notes} onChange={(e) => update({ notes: e.target.value })} />
            <div>
              <p className="mb-2 text-sm font-medium">Photos</p>
              <PhotoPicker existing={keptPhotos} onExistingChange={setKeptPhotos} added={newPhotos} onAddedChange={setNewPhotos} />
            </div>
          </div>
        </Section>

        {saveError && <div className="mb-4"><Alert tone="error">{saveError}</Alert></div>}

        <div className="sticky bottom-[calc(var(--mobile-nav-h)+0.75rem)] z-10 flex justify-end gap-2 rounded-2xl border border-stone-200 bg-card/95 p-3 shadow-lg backdrop-blur md:bottom-4">
          <Link
            to={existing ? `/parties/${existing.id}` : '/parties'}
            className="inline-flex items-center rounded-lg px-3.5 py-2 text-sm font-medium text-stone-600 hover:bg-stone-100"
          >
            Annuler
          </Link>
          <Button type="submit" variant="primary" disabled={!canEdit || saving}>
            {saving ? 'Enregistrement…' : 'Enregistrer la partie'}
          </Button>
        </div>
      </form>
    </>
  );
}
