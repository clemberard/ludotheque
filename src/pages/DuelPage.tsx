import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useData } from '../store/useData';
import { PageHeader } from '../components/PageHeader';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { Section, SelectField } from '../components/ui';
import { defaultDuo, duel, type DuelOutcome } from '../stats/duel';
import type { HeadToHead } from '../stats/records';
import { percent } from '../stats/common';
import { formatDateShort, todayISO } from '../lib/dates';
import { plural } from '../lib/format';
import { compareText } from '../lib/text';
import type { Player } from '../data/schema';

/** Barre de score A – B. */
function Scoreboard({ a, b, h, big = false }: { a: Player; b: Player; h: HeadToHead; big?: boolean }) {
  const decided = h.aWins + h.bWins;
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <span className={`tabular-nums font-display font-bold ${big ? 'text-5xl' : 'text-2xl'}`} style={{ color: a.color }}>
          {h.aWins}
        </span>
        <span className="text-xs font-medium text-stone-500">
          {plural(h.versusPlayed, 'partie')}
          {h.others ? ` · ${h.others} sans vainqueur entre vous` : ''}
        </span>
        <span className={`tabular-nums font-display font-bold ${big ? 'text-5xl' : 'text-2xl'}`} style={{ color: b.color }}>
          {h.bWins}
        </span>
      </div>
      <div className="mt-2 flex h-2.5 overflow-hidden rounded-full bg-stone-100" aria-hidden="true">
        {decided > 0 && (
          <>
            <div style={{ width: `${(h.aWins / decided) * 100}%`, background: a.color ?? '#4f46e5' }} />
            <div className="flex-1" style={{ background: b.color ?? '#d97706' }} />
          </>
        )}
      </div>
    </div>
  );
}

const outcomeLabel = (o: DuelOutcome, a: Player, b: Player) =>
  o === 'a' ? a.name : o === 'b' ? b.name : o === 'both' ? 'Gagnés ensemble' : 'Autre gagnant';

const outcomeStyle = (o: DuelOutcome, a: Player, b: Player) =>
  o === 'both' || o === 'neither' ? { background: '#d6d3d1' } : { background: (o === 'a' ? a.color : b.color) ?? (o === 'a' ? '#4f46e5' : '#d97706') };

/** Duel entre deux joueurs : le classement du couple (ou de la fratrie…). */
export function DuelPage() {
  const plays = useData((s) => s.data.plays);
  const games = useData((s) => s.data.games);
  const allPlayers = useData((s) => s.data.players);
  const [params, setParams] = useSearchParams();
  const year = todayISO().slice(0, 4);

  const players = useMemo(() => allPlayers.filter((p) => !p.archived).sort((x, y) => compareText(x.name, y.name)), [allPlayers]);
  const fallback = useMemo(() => defaultDuo(plays, allPlayers), [plays, allPlayers]);
  const a = allPlayers.find((p) => p.id === params.get('a')) ?? allPlayers.find((p) => p.id === fallback?.[0]);
  const bCandidate = allPlayers.find((p) => p.id === params.get('b')) ?? allPlayers.find((p) => p.id === fallback?.[1]);
  const b = bCandidate && bCandidate.id !== a?.id ? bCandidate : players.find((p) => p.id !== a?.id);
  const d = useMemo(() => (a && b ? duel(a.id, b.id, plays, games, year) : undefined), [a, b, plays, games, year]);

  const choose = (side: 'a' | 'b', id: string) => {
    const next = { a: a?.id ?? '', b: b?.id ?? '', [side]: id };
    // Choisir le même joueur des deux côtés : on échange.
    if (next.a === next.b) next[side === 'a' ? 'b' : 'a'] = (side === 'a' ? a : b)?.id ?? '';
    setParams(next, { replace: true });
  };

  if (!a || !b || !d) {
    return (
      <>
        <PageHeader title="Duel" />
        <div className="empty-state">Il faut au moins deux joueurs pour un duel.</div>
      </>
    );
  }

  const leader = d.all.aWins === d.all.bWins ? undefined : d.all.aWins > d.all.bWins ? a : b;
  const picker = (side: 'a' | 'b', value: Player) => (
    <SelectField label={side === 'a' ? 'Joueur 1' : 'Joueur 2'} value={value.id} onChange={(e) => choose(side, e.target.value)}>
      {players.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name}
        </option>
      ))}
    </SelectField>
  );

  return (
    <>
      <PageHeader title="Duel" subtitle="Le classement à deux, pour pimenter les soirées." />

      <div className="card mb-4 overflow-hidden p-4">
        <div className="mb-4 grid grid-cols-2 gap-3">
          {picker('a', a)}
          {picker('b', b)}
        </div>
        <div className="mb-3 flex items-center justify-between">
          <Link to={`/joueurs/${a.id}`} className="flex items-center gap-2 font-semibold">
            <PlayerAvatar player={a} className="size-9 text-sm" />
            {a.name}
          </Link>
          <span className="text-xs font-bold tracking-widest text-stone-400">VS</span>
          <Link to={`/joueurs/${b.id}`} className="flex items-center gap-2 font-semibold">
            {b.name}
            <PlayerAvatar player={b} className="size-9 text-sm" />
          </Link>
        </div>
        {d.all.versusPlayed > 0 ? (
          <>
            <Scoreboard a={a} b={b} h={d.all} big />
            <p className="mt-3 text-center text-sm font-medium">
              {leader ? `${leader.name} mène depuis le début` : 'Égalité parfaite depuis le début'}
            </p>
          </>
        ) : (
          <p className="text-sm text-stone-500">Aucune partie compétitive ensemble pour l’instant.</p>
        )}
      </div>

      {d.all.versusPlayed > 0 && (
        <>
          <div className="grid gap-x-4 lg:grid-cols-2">
            <Section title={`Saison ${year}`}>
              {d.year.versusPlayed > 0 ? (
                <Scoreboard a={a} b={b} h={d.year} />
              ) : (
                <p className="text-sm text-stone-500">Pas encore de duel cette année.</p>
              )}
            </Section>

            <Section title="Séries">
              <ul className="space-y-2 text-sm">
                <li>
                  🔥 En cours :{' '}
                  {d.streak ? (
                    <strong>
                      {(d.streak.winner === 'a' ? a : b).name}, {plural(d.streak.count, 'victoire')} d’affilée
                    </strong>
                  ) : (
                    'aucune (dernière partie sans vainqueur entre vous)'
                  )}
                </li>
                <li>
                  🏅 Record : {a.name} {plural(d.longest.a, 'victoire')}, {b.name} {plural(d.longest.b, 'victoire')}
                </li>
              </ul>
            </Section>
          </div>

          <Section title="Derniers duels" description="Du plus récent au plus ancien.">
            <div className="mb-3 flex gap-1.5" aria-hidden="true">
              {d.recent.map((r) => (
                <span key={r.play.id} className="h-3 flex-1 rounded-full" style={outcomeStyle(r.outcome, a, b)} />
              ))}
            </div>
            <ul className="divide-y divide-stone-100 text-sm">
              {d.recent.slice(0, 5).map((r) => (
                <li key={r.play.id}>
                  <Link to={`/parties/${r.play.id}`} className="flex items-center gap-3 py-2 hover:text-indigo-700">
                    <span className="size-2.5 shrink-0 rounded-full" style={outcomeStyle(r.outcome, a, b)} />
                    <span className="min-w-0 flex-1 truncate">
                      <span className="font-medium">{r.game?.name ?? '?'}</span>
                      <span className="text-stone-500"> · {formatDateShort(r.play.date)}</span>
                    </span>
                    <span className={`shrink-0 ${r.outcome === 'a' || r.outcome === 'b' ? 'font-semibold' : 'text-stone-500'}`}>{outcomeLabel(r.outcome, a, b)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Section>

          <div className="grid gap-x-4 lg:grid-cols-2">
            <Section title="Jeux fétiches" description="Le jeu où chacun bat l’autre le plus souvent.">
              <ul className="space-y-3 text-sm">
                {[
                  { p: a, f: d.favorite.a },
                  { p: b, f: d.favorite.b },
                ].map(({ p, f }) => (
                  <li key={p.id} className="flex items-center gap-3">
                    <PlayerAvatar player={p} className="size-7 text-xs" />
                    {f ? (
                      <span>
                        <Link to={`/jeux/${f.game.id}`} className="font-semibold hover:text-indigo-700">
                          {f.game.name}
                        </Link>{' '}
                        <span className="text-stone-500">({plural(f.wins, 'victoire')})</span>
                      </span>
                    ) : (
                      <span className="text-stone-500">{p.name} cherche encore son jeu.</span>
                    )}
                  </li>
                ))}
              </ul>
            </Section>

            <Section title="Jeu par jeu">
              <ul className="divide-y divide-stone-100 text-sm">
                {d.all.byGame.filter((g) => g.aWins + g.bWins > 0).map((g) => (
                  <li key={g.game.id}>
                    <Link to={`/jeux/${g.game.id}`} className="flex items-center justify-between gap-3 py-1.5 hover:text-indigo-700">
                      <span className="min-w-0 truncate">{g.game.name}</span>
                      <span className="shrink-0 tabular-nums">
                        <strong>{g.aWins}</strong> – <strong>{g.bWins}</strong>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Section>
          </div>
        </>
      )}

      {d.all.coopPlayed > 0 && (
        <Section title="Dans la même équipe" description="Les parties coopératives jouées ensemble.">
          <p className="text-sm">
            🤝 {plural(d.all.coopWins, 'victoire')} sur {plural(d.all.coopPlayed, 'partie')}, soit <strong>{percent(d.all.coopRate)}</strong> de
            réussite ensemble.
          </p>
        </Section>
      )}
    </>
  );
}
