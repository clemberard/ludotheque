import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useData } from '../store/useData';
import { PageHeader } from '../components/PageHeader';
import { Alert, Button, Field, Section, Segmented } from '../components/ui';
import { TagInput } from '../components/TagInput';
import {
  buildBulkGames,
  bulkCommitMessage,
  bulkOps,
  defaultBulkOptions,
  parseGameList,
  selectedByDefault,
  type BulkOptions,
  type BulkRow,
} from '../collection/bulk';
import { suggestions } from '../collection/games';
import { formatDuration, formatPlayers, formatPrice, plural } from '../lib/format';
import { nowISO } from '../lib/dates';
import { useCanEdit } from '../hooks/useCanEdit';

const EXAMPLE = `Azul 2-4 45' (2017) #familial
7 Wonders Duel 2j 30'
Wingspan 1-5 1h10 #oiseaux
Codenames`;

function RowStatus({ row }: { row: BulkRow }) {
  if (row.error) return <span className="text-red-700">{row.error}</span>;
  if (row.duplicate === 'collection')
    return (
      <span className="text-amber-800">
        Déjà dans la collection (
        <Link to={`/jeux/${row.existing!.id}`} target="_blank" className="underline">
          voir
        </Link>
        )
      </span>
    );
  if (row.duplicate === 'batch') return <span className="text-amber-800">En double dans la liste</span>;
  return null;
}

export function BulkGamesPage() {
  const navigate = useNavigate();
  const games = useData((s) => s.data.games);
  const apply = useData((s) => s.apply);
  const canEdit = useCanEdit();

  const [text, setText] = useState('');
  const [options, setOptions] = useState<BulkOptions>(defaultBulkOptions);
  /** Cases changées à la main ; les autres suivent `selectedByDefault`. */
  const [overrides, setOverrides] = useState<Map<string, boolean>>(new Map());
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string>();

  const hints = useMemo(() => suggestions(games), [games]);
  const rows = useMemo(() => parseGameList(text, games), [text, games]);
  const isSelected = (row: BulkRow) => !row.error && (overrides.get(row.key) ?? selectedByDefault(row));
  const selected = rows.filter(isSelected);

  const setOption = <K extends keyof BulkOptions>(key: K, value: BulkOptions[K]) => setOptions((o) => ({ ...o, [key]: value }));
  const toggle = (row: BulkRow) => setOverrides((m) => new Map(m).set(row.key, !isSelected(row)));

  const save = async () => {
    if (!canEdit || selected.length === 0) return;
    setSaveError(undefined);
    const result = buildBulkGames(selected, options, { now: nowISO(), games, newId: () => crypto.randomUUID() });
    if (result.errors.length) {
      setSaveError(result.errors.map(({ row, message }) => `Ligne ${row.line} (${row.parsed.name || '?'}) : ${message}`).join('\n'));
      return;
    }
    setSaving(true);
    try {
      await apply(bulkOps(result.games), bulkCommitMessage(result.games));
      navigate('/?tri=added', { replace: true, state: { flash: `${plural(result.games.length, 'jeu ajouté', 'jeux ajoutés')}.` } });
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : String(err));
      setSaving(false);
    }
  };

  return (
    <>
      <PageHeader title="Ajouter plusieurs jeux" subtitle="Un jeu par ligne : seul le nom compte, le reste se complète plus tard." />
      {!canEdit && <div className="mb-4"><Alert tone="warning">Les données sont en lecture seule : ajout impossible.</Alert></div>}

      <Section
        title="Liste des jeux"
        description={
          <>
            Facultatif, en fin de ligne : joueurs <code>2-4</code> ou <code>2j</code>, durée <code>45'</code> ou <code>1h30</code>, année{' '}
            <code>(2017)</code>, prix <code>34,90 €</code>, tags <code>#famille</code>.
          </>
        }
      >
        <label className="block">
          <span className="sr-only">Liste des jeux, un par ligne</span>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={8}
            autoFocus
            spellCheck={false}
            placeholder={EXAMPLE}
            className="block w-full rounded-lg border border-stone-300 bg-card px-3 py-2 font-mono text-base shadow-xs outline-none placeholder:text-stone-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 sm:text-sm"
          />
        </label>
      </Section>

      <Section title="Pour tout le lot">
        <div className="space-y-4">
          <Segmented
            label="Statut"
            value={options.status}
            onChange={(s) => setOption('status', s)}
            options={[
              { value: 'owned', label: 'Dans ma collection' },
              { value: 'wishlist', label: 'Liste d’envies' },
            ]}
          />
          {options.status === 'owned' && (
            <div className="grid grid-cols-2 gap-4">
              <Field label="Date d’achat" type="date" value={options.purchaseDate} onChange={(e) => setOption('purchaseDate', e.target.value)} />
              <Field label="Lieu d’achat" list="bulk-places" value={options.purchasePlace} onChange={(e) => setOption('purchasePlace', e.target.value)} />
              <datalist id="bulk-places">
                {hints.places.map((p) => (
                  <option key={p} value={p} />
                ))}
              </datalist>
            </div>
          )}
          <TagInput label="Tags ajoutés à chaque jeu" value={options.tags} onChange={(t) => setOption('tags', t)} suggestions={hints.tags} />
        </div>
      </Section>

      {rows.length > 0 && (
        <Section title={`Aperçu · ${plural(selected.length, 'jeu', 'jeux')} à ajouter`}>
          <ul className="divide-y divide-stone-100 rounded-xl border border-stone-200">
            {rows.map((row) => {
              const p = row.parsed;
              const details = [
                p.minPlayers || p.maxPlayers ? formatPlayers(p) : '',
                p.playTimeMin ? formatDuration(p.playTimeMin) : '',
                p.year ? String(p.year) : '',
                p.price !== undefined ? formatPrice(p.price) : '',
                ...[...p.tags, ...options.tags].map((t) => `#${t}`),
              ].filter(Boolean);
              return (
                <li key={row.key}>
                  <label className={`flex items-start gap-3 p-2.5 ${row.error ? 'opacity-70' : 'cursor-pointer'}`}>
                    <input
                      type="checkbox"
                      checked={isSelected(row)}
                      disabled={!!row.error}
                      onChange={() => toggle(row)}
                      className="mt-1 size-4 shrink-0 accent-indigo-600"
                    />
                    <span className="min-w-0 flex-1 text-sm">
                      <span className="font-medium">{p.name || '—'}</span>
                      {details.length > 0 && <span className="text-stone-500"> · {details.join(' · ')}</span>}
                      <span className="block text-xs">
                        <span className="text-stone-400">Ligne {row.line}</span> <RowStatus row={row} />
                      </span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </Section>
      )}

      {saveError && (
        <div className="mb-4 whitespace-pre-line">
          <Alert tone="error">{saveError}</Alert>
        </div>
      )}

      <div className="sticky bottom-[calc(var(--mobile-nav-h)+0.75rem)] z-10 flex items-center justify-end gap-2 rounded-2xl border border-stone-200 bg-card/95 p-3 shadow-lg backdrop-blur md:bottom-4">
        <Link to="/" className="inline-flex items-center rounded-lg px-3.5 py-2 text-sm font-medium text-stone-600 hover:bg-stone-100">
          Annuler
        </Link>
        <Button variant="primary" onClick={() => void save()} disabled={!canEdit || saving || selected.length === 0}>
          {saving ? 'Enregistrement…' : selected.length ? `Ajouter ${plural(selected.length, 'jeu', 'jeux')}` : 'Ajouter'}
        </Button>
      </div>
    </>
  );
}
