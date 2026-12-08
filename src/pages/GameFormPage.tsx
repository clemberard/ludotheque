import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useData } from '../store/useData';
import { PageHeader } from '../components/PageHeader';
import { Alert, Button, CollapsibleSection, Field, Section, Segmented, SelectField, TextAreaField } from '../components/ui';
import { TagInput } from '../components/TagInput';
import { GameThumb } from '../components/GameThumb';
import {
  buildGame,
  emptyGameForm,
  findDuplicate,
  gameToForm,
  nextGameForm,
  saveGameOp,
  suggestions,
  type GameFormErrors,
  type GameFormValues,
} from '../collection/games';
import type { Game } from '../data/schema';
import { formatDateShort, nowISO } from '../lib/dates';
import { compressImage, imageExtension } from '../lib/image';
import { compareText } from '../lib/text';
import { useCanEdit } from '../hooks/useCanEdit';
import { formatPrice, statusLabel } from '../lib/format';
import { platformSuggestions } from '../collection/medium';
import { priorityLabel } from '../collection/wishlist';
import { StarRating } from '../components/StarRating';

export function GameFormPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const games = useData((s) => s.data.games);
  const status = useData((s) => s.status);
  const store = useData((s) => s.store);
  const apply = useData((s) => s.apply);
  const canEdit = useCanEdit();

  const existing = id ? games.find((g) => g.id === id) : undefined;
  const isNew = !id;
  const [values, setValues] = useState<GameFormValues>(() =>
    existing
      ? gameToForm(existing)
      : { ...emptyGameForm(params.get('base') ?? undefined), ...(params.get('statut') === 'envie' ? { status: 'wishlist' as const } : {}) },
  );
  // Les données arrivent parfois après le premier rendu (chargement GitHub).
  const loadedFor = useRef(existing?.id);
  useEffect(() => {
    if (existing && loadedFor.current !== existing.id) {
      loadedFor.current = existing.id;
      setValues(gameToForm(existing));
    }
  }, [existing]);

  const [errors, setErrors] = useState<GameFormErrors>({});
  const [saveError, setSaveError] = useState<string>();
  const [saving, setSaving] = useState(false);
  /** Saisie en série : le dernier jeu ajouté sans quitter le formulaire. */
  const [lastAdded, setLastAdded] = useState<Game>();
  const nameInput = useRef<HTMLInputElement>(null);

  // Photo : compressée dès la sélection (aperçu + erreurs immédiates), envoyée à l'enregistrement.
  const [photo, setPhoto] = useState<{ blob: Blob; preview: string }>();
  const [removePhoto, setRemovePhoto] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  useEffect(() => () => photo && URL.revokeObjectURL(photo.preview), [photo]);

  const hints = useMemo(() => suggestions(games), [games]);
  const baseGames = useMemo(
    () => games.filter((g) => g.kind === 'base' && g.id !== id).sort((a, b) => compareText(a.name, b.name)),
    [games, id],
  );
  const duplicate = findDuplicate(games, values.name, existing?.id);
  const platforms = useMemo(() => platformSuggestions(games), [games]);
  // Une extension suit le support de son jeu de base.
  const isVideoForm =
    values.kind === 'expansion' ? games.find((g) => g.id === values.baseGameId)?.medium === 'video' : values.medium === 'video';

  if (id && !existing) {
    return status === 'loading' ? <p className="text-sm text-stone-500">Chargement…</p> : <Navigate to="/" replace />;
  }

  const set = <K extends keyof GameFormValues>(key: K, value: GameFormValues[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  };
  const input = (key: keyof GameFormValues) => ({
    value: values[key] as string,
    onChange: (e: { target: { value: string } }) => set(key, e.target.value as never),
    error: errors[key],
  });

  const pickPhoto = async (file: File | undefined) => {
    if (!file) return;
    setPhotoBusy(true);
    setSaveError(undefined);
    try {
      const blob = await compressImage(file);
      setPhoto({ blob, preview: URL.createObjectURL(blob) });
      setRemovePhoto(false);
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : String(e));
    } finally {
      setPhotoBusy(false);
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  /** `again` : on reste sur le formulaire pour saisir le jeu suivant. */
  const save = async (again: boolean) => {
    if (!canEdit) return;
    setSaveError(undefined);
    const gameId = existing?.id ?? crypto.randomUUID();
    const photoPath = photo
      ? `photos/games/${gameId}.${imageExtension(photo.blob)}`
      : removePhoto
        ? undefined
        : existing?.photoPath;

    const result = buildGame(values, { id: gameId, now: nowISO(), existing, games, photoPath });
    if ('errors' in result) {
      setErrors(result.errors);
      return;
    }
    setSaving(true);
    try {
      if (photo && photoPath) await store.uploadPhoto(photoPath, photo.blob); // avant le jeu qui la référence
      await apply([saveGameOp(result.game)], `${isNew ? 'Jeu ajouté' : 'Jeu modifié'} : ${result.game.name}`);
      if (!again) {
        navigate(`/jeux/${gameId}`, { replace: true });
        return;
      }
      setLastAdded(result.game);
      setValues(nextGameForm(values));
      setErrors({});
      setPhoto(undefined);
      setRemovePhoto(false);
      setSaving(false);
      window.scrollTo({ top: 0 });
      nameInput.current?.focus();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : String(err));
      setSaving(false);
    }
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void save(false);
  };

  const previewGame: Pick<Game, 'name' | 'imageUrl' | 'photoPath'> = {
    name: values.name || '?',
    imageUrl: values.imageUrl || undefined,
    photoPath: removePhoto ? undefined : existing?.photoPath,
  };
  const backTo = existing ? `/jeux/${existing.id}` : lastAdded ? '/?tri=added' : '/';

  // Résumés des sections repliées.
  const priceValue = Number(values.purchasePrice.trim().replace(',', '.'));
  const price = values.purchasePrice.trim() && Number.isFinite(priceValue) ? formatPrice(priceValue) : '';
  const purchaseSummary = [values.purchaseDate && formatDateShort(values.purchaseDate), price, values.purchasePlace.trim()].filter(Boolean).join(', ');
  const hasImage = !!(photo || (existing?.photoPath && !removePhoto) || values.imageUrl.trim());
  const notesSummary = values.notes.trim().split('\n')[0] ?? '';

  return (
    <>
      <PageHeader title={isNew ? (values.kind === 'expansion' ? 'Nouvelle extension' : 'Nouveau jeu') : `Modifier « ${existing?.name} »`} />
      {!canEdit && <div className="mb-4"><Alert tone="warning">Les données sont en lecture seule : modification impossible.</Alert></div>}
      {lastAdded && (
        <div className="mb-4">
          <Alert tone="success">
            « {lastAdded.name} » ajouté.{' '}
            <Link to={`/jeux/${lastAdded.id}`} className="font-medium underline">
              Voir la fiche
            </Link>
          </Alert>
        </div>
      )}
      {isNew && !lastAdded && values.kind === 'base' && (
        <p className="-mt-3 mb-4 text-sm text-stone-500">
          Beaucoup de jeux à saisir ?{' '}
          <Link to="/jeux/lot" className="font-medium text-indigo-700 hover:underline">
            Colle une liste
          </Link>
          .
        </p>
      )}

      <form onSubmit={submit} noValidate>
        <Section title="L’essentiel">
          <div className="space-y-4">
            <div>
              <Field label="Nom *" ref={nameInput} autoFocus={isNew} enterKeyHint="done" {...input('name')} />
              {duplicate && (
                <p className="mt-1 text-xs text-amber-800">
                  Un jeu nommé « {duplicate.name} » existe déjà (
                  <Link to={`/jeux/${duplicate.id}`} className="underline">
                    voir
                  </Link>
                  ).
                </p>
              )}
            </div>

            <div>
              <Segmented
                label="Type"
                value={values.kind}
                onChange={(k) => set('kind', k)}
                options={[
                  { value: 'base', label: 'Jeu de base' },
                  { value: 'expansion', label: isVideoForm ? 'DLC / extension de…' : 'Extension de…' },
                ]}
              />
              {errors.kind && <p className="mt-1 text-xs text-red-700">{errors.kind}</p>}
            </div>
            {values.kind === 'expansion' && (
              <SelectField label="Jeu de base" {...input('baseGameId')}>
                <option value="">Choisir…</option>
                {baseGames.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </SelectField>
            )}

            {values.kind === 'base' && (
              <Segmented
                label="Support"
                value={values.medium}
                onChange={(m) => set('medium', m)}
                options={[
                  { value: 'board', label: 'Jeu de société' },
                  { value: 'video', label: 'Jeu vidéo' },
                ]}
              />
            )}
            {isVideoForm && (
              <div className="grid gap-4 sm:grid-cols-2">
                {values.kind === 'base' && (
                  <div>
                    <Field label="Plateforme" list="platforms" placeholder="Switch, PS5, PC…" {...input('platform')} />
                    <datalist id="platforms">
                      {platforms.map((p) => (
                        <option key={p} value={p} />
                      ))}
                    </datalist>
                  </div>
                )}
                <Segmented
                  label="Format"
                  value={values.format || 'physical'}
                  onChange={(f) => set('format', f)}
                  options={[
                    { value: 'physical', label: 'Physique' },
                    { value: 'digital', label: 'Dématérialisé' },
                  ]}
                />
              </div>
            )}

            <SelectField label="Statut" value={values.status} onChange={(e) => set('status', e.target.value as Game['status'])}>
              {(Object.keys(statusLabel) as Game['status'][]).map((s) => (
                <option key={s} value={s}>
                  {statusLabel[s]}
                </option>
              ))}
            </SelectField>
          </div>
        </Section>

        {values.status === 'wishlist' && (
          <Section title="Envie" description="Pour la liste à partager avec la famille.">
            <div className="space-y-4">
              <Segmented
                label="Priorité"
                value={values.wishPriority || 'medium'}
                onChange={(p) => set('wishPriority', p)}
                options={(['high', 'medium', 'low'] as const).map((p) => ({ value: p, label: priorityLabel[p] }))}
              />
              <div className="grid gap-4 sm:grid-cols-[10rem_1fr]">
                <Field label="Prix repéré (€)" inputMode="decimal" placeholder="49,90" {...input('wishPrice')} />
                <Field label="Lien vers une boutique" placeholder="https://…" inputMode="url" {...input('wishUrl')} />
              </div>
            </div>
          </Section>
        )}

        <Section title="Caractéristiques">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Field label="Éditeur" list="publishers" className="col-span-2" {...input('publisher')} />
            <Field label="Année" inputMode="numeric" {...input('year')} />
            <Field label="Âge min." inputMode="numeric" {...input('minAge')} />
            <Field label={isVideoForm ? 'Joueurs min. (local)' : 'Joueurs min.'} inputMode="numeric" {...input('minPlayers')} />
            <Field label={isVideoForm ? 'Joueurs max. (local)' : 'Joueurs max.'} inputMode="numeric" {...input('maxPlayers')} />
            <Field
              label={isVideoForm ? 'Durée d’une session (min)' : 'Durée (min)'}
              inputMode="numeric"
              className="col-span-2"
              {...input('playTimeMin')}
            />
            <SelectField
              label="Score"
              className="col-span-2 sm:col-span-4"
              value={values.scoring}
              onChange={(e) => set('scoring', e.target.value as GameFormValues['scoring'])}
              hint="Sert à désigner automatiquement le gagnant d’une partie."
            >
              <option value="">Non précisé (le plus haut gagne)</option>
              <option value="high">Le score le plus haut gagne</option>
              <option value="low">Le score le plus bas gagne</option>
              <option value="none">Pas de score</option>
            </SelectField>
          </div>
          <datalist id="publishers">
            {hints.publishers.map((p) => (
              <option key={p} value={p} />
            ))}
          </datalist>
          {values.kind === 'base' && (
            <div className="mt-4">
              <span className="text-sm font-medium">Ma note</span>
              <div className="mt-1">
                <StarRating value={values.rating || undefined} onChange={(r) => set('rating', r ?? 0)} showLabel />
              </div>
            </div>
          )}
          <div className="mt-4">
            <TagInput label="Tags" value={values.tags} onChange={(t) => set('tags', t)} suggestions={hints.tags} />
          </div>
        </Section>

        <CollapsibleSection title={isVideoForm ? 'Image du jeu' : 'Image de la boîte'} summary={hasImage ? 'renseignée' : undefined} defaultOpen={!isNew && hasImage} forceOpen={!!errors.imageUrl}>
          <div className="flex items-start gap-4">
            {photo ? (
              <img src={photo.preview} alt="" className="size-24 shrink-0 rounded-xl object-cover" />
            ) : (
              <GameThumb game={previewGame} className="size-24 shrink-0 rounded-xl text-2xl" />
            )}
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => fileInput.current?.click()} disabled={photoBusy}>
                  {photoBusy ? 'Compression…' : existing?.photoPath || photo ? 'Changer la photo' : 'Prendre / choisir une photo'}
                </Button>
                {(photo || (existing?.photoPath && !removePhoto)) && (
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setPhoto(undefined);
                      setRemovePhoto(true);
                    }}
                  >
                    Retirer la photo
                  </Button>
                )}
              </div>
              <input
                ref={fileInput}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => void pickPhoto(e.target.files?.[0])}
              />
              <Field label="…ou adresse d’une image" placeholder="https://…" inputMode="url" {...input('imageUrl')} hint="Utilisée si aucune photo n’est enregistrée." />
            </div>
          </div>
        </CollapsibleSection>

        <CollapsibleSection
          title="Achat"
          summary={purchaseSummary || undefined}
          defaultOpen={!isNew && !!purchaseSummary}
          forceOpen={!!(errors.purchasePrice || errors.purchaseDate)}
        >
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <Field label="Date" type="date" {...input('purchaseDate')} />
            <Field label="Prix (€)" inputMode="decimal" placeholder="34,90" {...input('purchasePrice')} />
            <Field label="Lieu" list="places" className="col-span-2 sm:col-span-1" {...input('purchasePlace')} />
          </div>
          <datalist id="places">
            {hints.places.map((p) => (
              <option key={p} value={p} />
            ))}
          </datalist>
        </CollapsibleSection>

        <CollapsibleSection title="Notes" summary={notesSummary || undefined} defaultOpen={!isNew && !!notesSummary}>
          <TextAreaField label="Notes" {...input('notes')} />
        </CollapsibleSection>

        {saveError && <div className="mb-4"><Alert tone="error">{saveError}</Alert></div>}
        {Object.values(errors).some(Boolean) && (
          <div className="mb-4"><Alert tone="error">Certains champs sont à corriger.</Alert></div>
        )}

        {/* Barre d'actions collée en bas, au-dessus des onglets sur mobile */}
        <div className="sticky bottom-[calc(var(--mobile-nav-h)+0.75rem)] z-10 flex flex-wrap items-center justify-end gap-2 rounded-3xl bg-card/90 p-3 shadow-lift ring-1 ring-stone-900/5 backdrop-blur-xl md:bottom-4">
          {isNew && (
            <button
              type="button"
              onClick={() => {
                setValues(emptyGameForm());
                setErrors({});
                setPhoto(undefined);
                nameInput.current?.focus();
              }}
              className="mr-auto px-1 text-sm text-stone-500 hover:text-stone-800"
            >
              Tout effacer
            </button>
          )}
          <Link to={backTo} className="inline-flex items-center rounded-lg px-3.5 py-2 text-sm font-medium text-stone-600 hover:bg-stone-100">
            {lastAdded ? 'Terminer' : 'Annuler'}
          </Link>
          {isNew && (
            <Button onClick={() => void save(true)} disabled={!canEdit || saving || photoBusy}>
              <span className="sm:hidden">+ un autre</span>
              <span className="hidden sm:inline">Enregistrer et ajouter un autre</span>
            </Button>
          )}
          <Button type="submit" variant="primary" disabled={!canEdit || saving || photoBusy}>
            {saving ? 'Enregistrement…' : 'Enregistrer'}
          </Button>
        </div>
      </form>
    </>
  );
}
