import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useData } from '../store/useData';
import { PageHeader } from '../components/PageHeader';
import { Section, Segmented, SelectField } from '../components/ui';
import { filterByMedium, hasVideoGames, mediumFromParam, mediumOptions, mediumToParam, type MediumFilter } from '../collection/medium';
import { StatTile } from '../components/charts/StatTile';
import { BarList } from '../components/charts/BarList';
import { MonthlyChart } from '../components/charts/MonthlyChart';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { GameThumb } from '../components/GameThumb';
import { yearReview } from '../stats/records';
import { playsByMonth } from '../stats/history';
import { percent } from '../stats/common';
import { formatDate, parseISODate, todayISO } from '../lib/dates';
import { formatDuration, formatPrice, plural } from '../lib/format';

const monthFormat = new Intl.DateTimeFormat('fr-FR', { month: 'long' });
const monthName = (month: string) => monthFormat.format(parseISODate(`${month}-01`));

function evolution(current: number, previous: number): string | undefined {
  if (previous === 0) return undefined;
  const diff = Math.round(((current - previous) / previous) * 100);
  if (diff === 0) return 'autant que l’année précédente';
  return `${diff > 0 ? '+' : '−'}${Math.abs(diff)} % par rapport à l’année précédente`;
}

export function YearReviewPage() {
  const allGames = useData((s) => s.data.games);
  const allPlays = useData((s) => s.data.plays);
  const players = useData((s) => s.data.players);
  const [params, setParams] = useSearchParams();
  const thisYear = todayISO().slice(0, 4);
  const year = /^\d{4}$/.test(params.get('annee') ?? '') ? params.get('annee')! : thisYear;

  const showMedium = hasVideoGames(allGames);
  const medium: MediumFilter = showMedium ? mediumFromParam(params.get('type')) : 'all';
  const { games, plays } = useMemo(() => filterByMedium(allGames, allPlays, medium), [allGames, allPlays, medium]);
  /** Année et support dans l'URL ; les valeurs par défaut n'y figurent pas. */
  const go = (y: string, m: MediumFilter) => {
    const next: Record<string, string> = {};
    if (y !== thisYear) next.annee = y;
    const t = mediumToParam(m);
    if (t) next.type = t;
    setParams(next, { replace: true });
  };

  const r = useMemo(() => yearReview(year, plays, games, players), [year, plays, games, players]);
  const months = useMemo(
    () => playsByMonth(plays.filter((p) => p.date.startsWith(year)), `${year}-01`, `${year}-12`),
    [plays, year],
  );
  const years = r.years.includes(year) ? r.years : [year, ...r.years].sort().reverse();

  return (
    <>
      <Link to={medium === 'all' ? '/stats' : `/stats?type=${mediumToParam(medium)}`} className="mb-3 inline-block text-sm text-stone-500 hover:text-stone-800">
        ← Statistiques
      </Link>
      <PageHeader
        title={`Bilan ${year}`}
        subtitle={year === thisYear ? 'Année en cours' : undefined}
        actions={
          <SelectField
            label="Année"
            value={year}
            onChange={(e) => go(e.target.value, medium)}
            className="w-32"
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </SelectField>
        }
      />

      {showMedium && (
        <div className="mb-4">
          <Segmented label="Support" value={medium} onChange={(m) => go(year, m)} options={mediumOptions} />
        </div>
      )}

      {r.plays === 0 ? (
        <div className="empty-state">
          Aucune partie en {year}.
          {r.purchases.count > 0 && ` ${plural(r.purchases.count, 'jeu acheté', 'jeux achetés')} quand même !`}
        </div>
      ) : (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatTile label="Parties" value={r.plays} detail={evolution(r.plays, r.previousPlays)} />
            <StatTile label="Jeux différents" value={r.distinctGames} detail={plural(r.discoveries.length, 'découverte')} />
            <StatTile label="Temps de jeu" value={r.minutes ? formatDuration(r.minutes) : '—'} />
            <StatTile
              label="Plus longue série"
              value={plural(r.longestStreak.weeks, 'semaine')}
              detail={r.longestStreak.from ? `à partir du ${formatDate(r.longestStreak.from)}` : undefined}
            />
          </div>

          <div className="grid gap-x-4 lg:grid-cols-2">
            <Section title="Jeux de l’année">
              <BarList unit="parties" items={r.topGames.map(({ game, count }) => ({ key: game.id, label: game.name, value: count, to: `/jeux/${game.id}` }))} />
            </Section>
            <Section title="Parties par mois">
              <MonthlyChart data={months} />
            </Section>
          </div>

          <Section title="Temps forts">
            <ul className="space-y-2 text-sm">
              {r.busiestMonth && (
                <li>
                  📅 Mois le plus joué : <strong>{monthName(r.busiestMonth.month)}</strong>, avec {plural(r.busiestMonth.count, 'partie')}.
                </li>
              )}
              {r.busiestDay && r.busiestDay.count > 1 && (
                <li>
                  🔥 Grosse journée : <strong>{plural(r.busiestDay.count, 'partie')}</strong> le {formatDate(r.busiestDay.date)}.
                </li>
              )}
              {r.champion && (
                <li>
                  🏆 Meilleur taux de victoire : <strong>{r.champion.player.name}</strong>, {percent(r.champion.winRate)} ({r.champion.wins} sur{' '}
                  {r.champion.played}).
                </li>
              )}
              {r.coop.played > 0 && (
                <li>
                  🤝 En coopératif : {plural(r.coop.wins, 'victoire')} sur {plural(r.coop.played, 'partie')} ({percent(r.coop.wins / r.coop.played)}).
                </li>
              )}
              {r.topLocation && (
                <li>
                  📍 Lieu favori : <strong>{r.topLocation.location}</strong> ({plural(r.topLocation.count, 'partie')}).
                </li>
              )}
              {r.purchases.count > 0 && (
                <li>
                  🛍️ {plural(r.purchases.count, 'jeu acheté', 'jeux achetés')}
                  {r.purchases.spent > 0 ? ` pour ${formatPrice(r.purchases.spent)}` : ''}.
                </li>
              )}
            </ul>
          </Section>

          <div className="grid gap-x-4 lg:grid-cols-2">
            <Section title="Compagnons de jeu" description="Les joueurs les plus souvent autour de la table.">
              {r.companions.length === 0 ? (
                <p className="text-sm text-stone-500">Aucun autre joueur cette année.</p>
              ) : (
                <ul className="divide-y divide-stone-100">
                  {r.companions.map(({ player, count }) => (
                    <li key={player.id}>
                      <Link to={`/joueurs/${player.id}`} className="flex items-center gap-3 py-2 text-sm hover:text-indigo-700">
                        <PlayerAvatar player={player} className="size-7 text-xs" />
                        <span className="min-w-0 flex-1 truncate font-medium">{player.name}</span>
                        <span className="shrink-0 tabular-nums text-stone-500">{plural(count, 'partie')}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Section>

            <Section title="Découvertes" description="Jeux joués pour la première fois cette année.">
              {r.discoveries.length === 0 ? (
                <p className="text-sm text-stone-500">Aucune nouveauté : que des valeurs sûres.</p>
              ) : (
                <ul className="divide-y divide-stone-100">
                  {r.discoveries.map((g) => (
                    <li key={g.id}>
                      <Link to={`/jeux/${g.id}`} className="flex items-center gap-3 py-2 text-sm hover:text-indigo-700">
                        <GameThumb game={g} className="size-8 shrink-0 rounded-lg text-xs" />
                        <span className="min-w-0 flex-1 truncate font-medium">{g.name}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Section>
          </div>
        </>
      )}
    </>
  );
}
