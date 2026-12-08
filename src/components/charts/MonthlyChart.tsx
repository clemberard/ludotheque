import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { parseISODate } from '../../lib/dates';
import { formatDuration, plural } from '../../lib/format';
import { useChartColors } from './chartColors';

interface Datum {
  month: string;
  count: number;
  minutes: number;
}

const short = new Intl.DateTimeFormat('fr-FR', { month: 'short' });
const long = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' });
const monthDate = (m: string) => parseISODate(`${m}-01`);

function ChartTooltip({ active, payload }: { active?: boolean; payload?: readonly { payload?: unknown }[] }) {
  const d = active ? (payload?.[0]?.payload as Datum | undefined) : undefined;
  if (!d) return null;
  return (
    <div className="rounded-xl bg-card px-3 py-2 text-xs shadow-lift ring-1 ring-stone-900/5">
      <p className="font-semibold capitalize">{long.format(monthDate(d.month))}</p>
      <p className="mt-0.5 text-stone-700">{plural(d.count, 'partie')}</p>
      {d.minutes > 0 && <p className="text-stone-500">{formatDuration(d.minutes)} de jeu</p>}
    </div>
  );
}

/** Parties par mois : une seule série, une seule échelle, survol pour le détail. */
export function MonthlyChart({ data }: { data: Datum[] }) {
  const sparseLabels = data.length > 14;
  const c = useChartColors();
  const reducedMotion = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return (
    <div className="h-56" role="img" aria-label={`Parties par mois : ${data.map((d) => `${long.format(monthDate(d.month))} ${d.count}`).join(', ')}`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: -24 }} barCategoryGap={2}>
          <CartesianGrid vertical={false} stroke={c.grid} />
          <XAxis
            dataKey="month"
            tickFormatter={(m: string) => short.format(monthDate(m)).replace('.', '')}
            tick={{ fontSize: 11, fill: c.ink }}
            tickLine={false}
            axisLine={{ stroke: c.axis }}
            interval={sparseLabels ? 'preserveStartEnd' : 0}
            minTickGap={4}
          />
          <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: c.ink }} tickLine={false} axisLine={false} width={48} />
          <Tooltip content={ChartTooltip} cursor={{ fill: c.cursor }} />
          <Bar dataKey="count" isAnimationActive={!reducedMotion} fill={c.series} radius={[4, 4, 0, 0]} maxBarSize={28} activeBar={{ fill: c.seriesActive }} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
