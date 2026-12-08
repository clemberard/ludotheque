import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useData } from '../store/useData';
import { PageHeader } from '../components/PageHeader';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { Alert, Button, Section } from '../components/ui';
import { findPlayerByName, newPlayer, playerPlayCount, savePlayerOp } from '../plays/plays';
import { useCanEdit } from '../hooks/useCanEdit';
import { plural } from '../lib/format';
import type { Player } from '../data/schema';

const COLORS = ['#4f46e5', '#db2777', '#059669', '#d97706', '#0891b2', '#7c3aed', '#dc2626', '#65a30d', '#c026d3', '#0d9488', '#78716c'];

function PlayerEditor({ player, onDone }: { player: Player; onDone: () => void }) {
  const players = useData((s) => s.data.players);
  const apply = useData((s) => s.apply);
  const [name, setName] = useState(player.name);
  const [color, setColor] = useState(player.color ?? COLORS[0]!);
  const [isMe, setIsMe] = useState(!!player.isMe);
  const [error, setError] = useState<string>();

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return setError('Le nom est obligatoire.');
    const dup = findPlayerByName(players, trimmed);
    if (dup && dup.id !== player.id) return setError(`Un joueur s’appelle déjà « ${dup.name} ».`);
    const updated: Player = { ...player, name: trimmed, color };
    if (isMe) updated.isMe = true;
    else delete updated.isMe;
    // Un seul « moi » : on le retire aux autres.
    const others = isMe ? players.filter((p) => p.isMe && p.id !== player.id).map(({ isMe: _x, ...rest }) => rest) : [];
    try {
      await apply([savePlayerOp(updated), ...others.map(savePlayerOp)], `Joueur modifié : ${trimmed}`);
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <form onSubmit={(e) => void save(e)} className="space-y-3 p-3">
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        aria-label="Nom"
        autoFocus
        className="block w-full rounded-lg border border-stone-300 px-3 py-2 text-base sm:text-sm"
      />
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Couleur">
        {COLORS.map((c) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={color === c}
            aria-label={c}
            onClick={() => setColor(c)}
            className={`size-8 rounded-full ${color === c ? 'ring-2 ring-stone-900 ring-offset-2' : ''}`}
            style={{ background: c }}
          />
        ))}
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={isMe} onChange={(e) => setIsMe(e.target.checked)} className="size-4 accent-indigo-600" />
        C’est moi (présélectionné dans les nouvelles parties)
      </label>
      {error && <Alert tone="error">{error}</Alert>}
      <div className="flex gap-2">
        <Button type="submit" variant="primary">Enregistrer</Button>
        <Button variant="ghost" onClick={onDone}>Annuler</Button>
      </div>
    </form>
  );
}

export function PlayersPage() {
  const players = useData((s) => s.data.players);
  const plays = useData((s) => s.data.plays);
  const apply = useData((s) => s.apply);
  const canEdit = useCanEdit();
  const [newName, setNewName] = useState('');
  const [editing, setEditing] = useState<string>();
  const [showArchived, setShowArchived] = useState(false);
  const [error, setError] = useState<string>();

  const counts = useMemo(() => new Map(players.map((p) => [p.id, playerPlayCount(p.id, plays)])), [players, plays]);
  const active = players.filter((p) => !p.archived);
  const archived = players.filter((p) => p.archived);

  const add = async (e: FormEvent) => {
    e.preventDefault();
    setError(undefined);
    const name = newName.trim();
    if (!name) return;
    const dup = findPlayerByName(players, name);
    if (dup) return setError(`« ${dup.name} » existe déjà${dup.archived ? ' (archivé)' : ''}.`);
    try {
      const player = newPlayer(crypto.randomUUID(), name, players);
      if (players.length === 0) player.isMe = true; // le premier joueur créé, c'est sûrement toi
      await apply([savePlayerOp(player)], `Joueur ajouté : ${name}`);
      setNewName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const setArchived = async (player: Player, value: boolean) => {
    setError(undefined);
    const updated = { ...player };
    if (value) updated.archived = true;
    else delete updated.archived;
    try {
      await apply([savePlayerOp(updated)], `Joueur ${value ? 'archivé' : 'réactivé'} : ${player.name}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const remove = async (player: Player) => {
    try {
      await apply([{ kind: 'delete', collection: 'players', id: player.id }], `Joueur supprimé : ${player.name}`, {
        undoLabel: `${player.name} supprimé.`,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const row = (p: Player) => {
    const count = counts.get(p.id) ?? 0;
    if (editing === p.id) {
      return (
        <li key={p.id}>
          <PlayerEditor player={p} onDone={() => setEditing(undefined)} />
        </li>
      );
    }
    return (
      <li key={p.id} className="flex items-center gap-3 p-3">
        <PlayerAvatar player={p} className="size-9 text-sm" />
        <Link to={`/joueurs/${p.id}`} className="min-w-0 flex-1 hover:text-indigo-700">
          <p className="truncate font-medium">
            {p.name}
            {p.isMe && <span className="font-normal text-stone-400"> (moi)</span>}
          </p>
          <p className="text-xs text-stone-500">{plural(count, 'partie')}</p>
        </Link>
        {canEdit && (
          <div className="flex shrink-0 gap-1">
            {!p.archived && <Button variant="ghost" onClick={() => setEditing(p.id)}>Modifier</Button>}
            {p.archived ? (
              <Button variant="ghost" onClick={() => void setArchived(p, false)}>Réactiver</Button>
            ) : count > 0 ? (
              // Présent dans des parties : on archive au lieu de supprimer, pour garder l'historique.
              <Button variant="ghost" onClick={() => void setArchived(p, true)}>Archiver</Button>
            ) : (
              <Button variant="ghost" className="text-red-700" onClick={() => void remove(p)}>Supprimer</Button>
            )}
          </div>
        )}
      </li>
    );
  };

  return (
    <>
      <PageHeader title="Joueurs" subtitle={plural(active.length, 'joueur')} />
      {canEdit && (
        <form onSubmit={(e) => void add(e)} className="mb-4 flex gap-2">
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Nom du nouveau joueur"
            aria-label="Nom du nouveau joueur"
            className="min-w-0 flex-1 rounded-lg border border-stone-300 bg-card px-3 py-2 text-base shadow-xs outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 sm:text-sm"
          />
          <Button type="submit" variant="primary" disabled={!newName.trim()}>Ajouter</Button>
        </form>
      )}
      {error && <div className="mb-4"><Alert tone="error">{error}</Alert></div>}

      {active.length === 0 ? (
        <p className="text-sm text-stone-500">Aucun joueur pour l’instant. Commence par toi !</p>
      ) : (
        <ul className="divide-y divide-stone-200 overflow-hidden rounded-2xl border border-stone-200 bg-card">{active.map(row)}</ul>
      )}

      {archived.length > 0 && (
        <div className="mt-6">
          <button type="button" onClick={() => setShowArchived((v) => !v)} className="text-sm font-medium text-stone-600 hover:text-stone-900">
            {showArchived ? '▾' : '▸'} Joueurs archivés ({archived.length})
          </button>
          {showArchived && (
            <Section title="Archivés" description="Ils n’apparaissent plus dans les nouvelles parties, mais leur historique est conservé.">
              <ul className="-m-3 divide-y divide-stone-100">{archived.map(row)}</ul>
            </Section>
          )}
        </div>
      )}
    </>
  );
}
