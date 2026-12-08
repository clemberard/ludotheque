import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useData } from '../store/useData';
import { PageHeader } from '../components/PageHeader';
import { Section, Segmented } from '../components/ui';
import { StatTile } from '../components/charts/StatTile';
import { BarList } from '../components/charts/BarList';
import { MonthlyChart } from '../components/charts/MonthlyChart';
import { Heatmap } from '../components/charts/Heatmap';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { GameThumb } from '../components/GameThumb';
import { ClockIcon, DiceIcon, FlameIcon, TrophyIcon } from '../components/Icons';
import { filterByPeriod, percent, periodLabel, type Period } from '../stats/common';
import { costPerPlay, mostPlayed, shelfOfShame, winRates } from '../stats/games';
import { scoreRecords, tenByTen } from '../stats/records';
import { currentWeekStreak, longestWeekStreak, playsByMonth, shiftMonth, totalPlayTime } from '../stats/history';
import { formatDate, todayISO } from '../lib/dates';
import { formatDuration, formatPrice, plural } from '../lib/format';
import { filterByMedium, hasVideoGames, mediumFromParam, mediumOptions, mediumToParam, type MediumFilter } from '../collection/medium';

const periods: { value: Period; label: string }[] = (['12m', 'year', 'all'] as Period[]).map((p) => ({ value: p, label: periodLabel[p] }));

export function StatsPage() {
  const allGames = useData((s) => s.data.games);
  const everyPlay = useData((s) => s.data.plays);
  const players = useData((s) => s.data.players);
  const [period, setPeriod] = useState<Period>('12m');
  const today = todayISO();

  // Jeux de société / jeux vidéo : dans l'URL, partagé avec le bilan de l'année.
  const [params, setParams] = useSearchParams();
  const showMedium = hasVideoGames(allGames);
  const medium: MediumFilter = showMedium ? mediumFromParam(params.get('type')) : 'all';
  const setMedium = (m: MediumFilter) => {
    const v = mediumToParam(m);
    setParams(v ? { type: v } : {}, { replace: true });
  };
  const { games, plays: allPlays } = useMemo(() => filterByMedium(allGames, everyPlay, medium), [allGames, everyPlay, medium]);

  const plays = useMemo(() => filterByPeriod(allPlays, period, today), [allPlays, period, today]);

  const s = useMemo(() => {
    const months =
      period === 'year'
        ? playsByMonth(plays, `${today.slice(0, 4)}-01`, `${today.slice(0, 4)}-12`)
        : period === '12m'
          ? playsByMonth(plays, shiftMonth(today.slice(0, 7), -11), today.slice(0, 7))
          : playsByMonth(plays, allPlays[0]?.date.slice(0, 7) ?? today.slice(0, 7), today.slice(0, 7));
    const time = totalPlayTime(plays);
    return {
      top: mostPlayed(plays, games),
      months,
      time,
      distinctGames: new Set(plays.map((p) => p.gameId)).size,
      longest: longestWeekStreak(plays),
      current: currentWeekStreak(allPlays, today),
      players: winRates(plays, players),
      coop: plays.filter((p) => p.mode === 'coop'),
      tenByTen: tenByTen(plays, games),
      records: scoreRecords(plays, games),
    };
  }, [plays, allPlays, games, players, period, today]);

  // État de la collection : indépendant de la période.
  const shame = useMemo(() => shelfOfShame(games, allPlays), [games, allPlays]);
  const costs = useMemo(() => costPerPlay(games, allPlays), [games, allPlays]);
  const dayCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of allPlays) m.set(p.date, (m.get(p.date) ?? 0) + 1);
    return m;
  }, [allPlays]);

  const coopWins = s.coop.filter((p) => p.coopResult === 'win').length;

  if (everyPlay.length === 0) {
    return (
      <>
        <PageHeader title="Statistiques" />
        <div className="empty-state">
          Les statistiques apparaîtront après ta première partie.{' '}
          <Link to="/parties/nouvelle" className="font-medium text-indigo-700 hover:underline">Enregistrer une partie</Link>
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Statistiques"
        actions={
          <Link
            to={medium === 'all' ? '/stats/bilan' : `/stats/bilan?type=${mediumToParam(medium)}`}
            className="press inline-flex min-h-10 items-center rounded-xl bg-card px-4 py-2 text-sm font-semibold shadow-card ring-1 ring-stone-900/8 hover:bg-stone-50 dark:ring-white/10"
          >
            Bilan de l’année
          </Link>
        }
      />
      {/* Un seul filtre, au-dessus de tout ce qu'il pilote */}
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <Segmented label="Période" value={period} onChange={setPeriod} options={periods} />
        {showMedium && <Segmented label="Support" value={medium} onChange={setMedium} options={mediumOptions} />}
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile tone="indigo" icon={<DiceIcon />} label="Parties" value={plays.length} detail={plural(s.distinctGames, 'jeu différent', 'jeux différents')} />
        <StatTile
          tone="emerald"
          icon={<ClockIcon />}
          label="Temps de jeu"
          value={s.time.minutes ? formatDuration(s.time.minutes) : '—'}
          detail={s.time.withoutDuration ? `${plural(s.time.withoutDuration, 'partie')} sans durée` : undefined}
        />
        <StatTile
          tone="amber"
          icon={<TrophyIcon />}
          label="Plus longue série"
          value={plural(s.longest.weeks, 'semaine')}
          detail={s.longest.from ? `à partir du ${formatDate(s.longest.from)}` : undefined}
        />
        <StatTile tone="rose" icon={<FlameIcon />} label="Série en cours" value={plural(s.current, 'semaine')} detail="avec au moins une partie" />
      </div>

      <div className="grid gap-x-4 lg:grid-cols-2">
        <Section title="Jeux les plus joués">
          {s.top.length ? (
            <BarList unit="parties" items={s.top.map(({ game, count }) => ({ key: game.id, label: game.name, value: count, to: `/jeux/${game.id}` }))} />
          ) : (
            <p className="text-sm text-stone-500">Aucune partie sur cette période.</p>
          )}
        </Section>

        <Section title="Parties par mois">
          <MonthlyChart data={s.months} />
        </Section>
      </div>

      <Section title="Calendrier" description="Les 12 derniers mois, une case par jour.">
        <Heatmap counts={dayCounts} end={today} />
      </Section>

      <Section title="Joueurs" description="Taux de victoire en compétitif et en équipes. Le coopératif est compté à part.">
        {s.players.length === 0 ? (
          <p className="text-sm text-stone-500">Aucune partie compétitive sur cette période.</p>
        ) : (
          <div className="-mx-1 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-stone-500">
                  <th className="px-1 py-1.5 font-medium">Joueur</th>
                  <th className="px-1 py-1.5 text-right font-medium">Parties</th>
                  <th className="px-1 py-1.5 text-right font-medium">Victoires</th>
                  <th className="px-1 py-1.5 text-right font-medium">Taux</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {s.players.map((r) => (
                  <tr key={r.player.id}>
                    <td className="px-1 py-2">
                      <Link to={`/joueurs/${r.player.id}`} className="flex items-center gap-2 font-medium hover:text-indigo-700">
                        <PlayerAvatar player={r.player} className="size-6 text-[11px]" />
                        {r.player.name}
                      </Link>
                    </td>
                    <td className="px-1 py-2 text-right tabular-nums">{r.played}</td>
                    <td className="px-1 py-2 text-right tabular-nums">{r.wins}</td>
                    <td className="px-1 py-2 text-right font-semibold tabular-nums">{percent(r.winRate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {s.coop.length > 0 && (
          <p className="mt-3 text-sm text-stone-600">
            Coopératif : {plural(coopWins, 'victoire')} sur {plural(s.coop.length, 'partie')} ({percent(coopWins / s.coop.length)} de réussite).
          </p>
        )}
      </Section>

      <div className="grid gap-x-4 lg:grid-cols-2">
        <Section
          title="Défi 10×10"
          description="Jouer 10 jeux différents 10 fois chacun sur la période. Les extensions comptent pour leur jeu de base."
        >
          <div className="mb-3 flex items-baseline justify-between gap-3 text-sm">
            <span>
              <strong className="text-lg tabular-nums">{s.tenByTen.completed}</strong> / 10 jeux terminés
            </span>
            <span className="text-stone-500 tabular-nums">
              {s.tenByTen.progress} / {s.tenByTen.goal} parties
            </span>
          </div>
          <div
            role="progressbar"
            aria-label="Progression du défi 10×10"
            aria-valuemin={0}
            aria-valuemax={s.tenByTen.goal}
            aria-valuenow={s.tenByTen.progress}
            className="mb-4 h-2 overflow-hidden rounded-full bg-stone-100"
          >
            <div className="h-full rounded-full bg-linear-to-r from-indigo-500 to-violet-500" style={{ width: `${(s.tenByTen.progress / s.tenByTen.goal) * 100}%` }} />
          </div>
          {s.tenByTen.games.length === 0 ? (
            <p className="text-sm text-stone-500">Aucune partie sur cette période.</p>
          ) : (
            <ol className="space-y-2">
              {s.tenByTen.games.map(({ game, count, done }) => (
                <li key={game.id}>
                  <Link to={`/jeux/${game.id}`} className="flex items-center gap-3 text-sm hover:text-indigo-700">
                    <span className="w-32 min-w-0 truncate font-medium sm:w-40">{game.name}</span>
                    <span className="flex flex-1 gap-0.5" aria-hidden="true">
                      {Array.from({ length: 10 }, (_, i) => (
                        <span key={i} className={`h-2.5 flex-1 rounded-sm ${i < count ? (done ? 'bg-emerald-500' : 'bg-indigo-500') : 'bg-stone-100'}`} />
                      ))}
                    </span>
                    <span className="w-8 shrink-0 text-right tabular-nums">{done ? '✓' : `${count}`}</span>
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </Section>

        <Section title="Records de score" description="Meilleur score, moyenne et moyenne des gagnants, par jeu, sur la période.">
          {s.records.length === 0 ? (
            <p className="text-sm text-stone-500">Aucun score enregistré sur cette période.</p>
          ) : (
            <div className="-mx-1 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-stone-500">
                    <th className="px-1 py-1.5 font-medium">Jeu</th>
                    <th className="px-1 py-1.5 text-right font-medium">Record</th>
                    <th className="px-1 py-1.5 text-right font-medium">Moyenne</th>
                    <th className="px-1 py-1.5 text-right font-medium">Gagnants</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {s.records.map((r) => {
                    const holder = players.find((p) => p.id === r.best.playerId);
                    return (
                      <tr key={r.game.id}>
                        <td className="max-w-40 truncate px-1 py-2">
                          <Link to={`/jeux/${r.game.id}`} className="font-medium hover:text-indigo-700">
                            {r.game.name}
                          </Link>
                        </td>
                        <td className="px-1 py-2 text-right">
                          <Link to={`/parties/${r.best.playId}`} className="hover:text-indigo-700">
                            <span className="font-semibold tabular-nums">{r.best.score}</span>
                            <span className="block text-xs text-stone-500">{holder?.name ?? '?'}</span>
                          </Link>
                        </td>
                        <td className="px-1 py-2 text-right tabular-nums">{r.average}</td>
                        <td className="px-1 py-2 text-right tabular-nums">{r.averageWinning ?? '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Section>
      </div>

      <div className="grid gap-x-4 lg:grid-cols-2">
        <Section title="Coût par partie" description="Prix du jeu et de ses extensions, divisé par le nombre de parties (depuis le début).">
          <ol className="divide-y divide-stone-100">
            {costs.map((c) => (
              <li key={c.game.id}>
                <Link to={`/jeux/${c.game.id}`} className="flex items-center justify-between gap-3 py-2.5 text-sm hover:text-indigo-700">
                  <span className="min-w-0 truncate font-medium">{c.game.name}</span>
                  <span className="shrink-0 text-right">
                    <span className="font-semibold tabular-nums">{c.cost === undefined ? '—' : formatPrice(c.cost)}</span>
                    <span className="block text-xs text-stone-500">
                      {formatPrice(c.totalPrice)} · {plural(c.plays, 'partie')}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </Section>

        <Section title="La honte de l’étagère" description="Jeux possédés jamais joués, les plus anciens achats d’abord.">
          {shame.length === 0 ? (
            <p className="text-sm text-stone-500">Aucun : tous tes jeux ont été joués. Bravo !</p>
          ) : (
            <ul className="divide-y divide-stone-100">
              {shame.map((g) => (
                <li key={g.id}>
                  <Link to={`/jeux/${g.id}`} className="flex items-center gap-3 py-2.5 text-sm hover:text-indigo-700">
                    <GameThumb game={g} className="size-10 shrink-0 rounded-xl text-xs shadow-sm" />
                    <span className="min-w-0 flex-1 truncate font-medium">{g.name}</span>
                    <span className="shrink-0 text-xs text-stone-500">{g.purchase?.date ? `acheté le ${formatDate(g.purchase.date)}` : 'date d’achat inconnue'}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </>
  );
}
