import { useEffect, useRef } from 'react';
import { heatmapGrid } from '../../stats/history';
import { formatDate, parseISODate } from '../../lib/dates';
import { plural } from '../../lib/format';

import { useChartColors } from './chartColors';

const CELL = 11;
const GAP = 2;
const STEP = CELL + GAP;
const LEFT = 26;
const TOP = 16;
const DAY_LABELS = ['Lun', '', 'Mer', '', 'Ven', '', ''];
const monthShort = new Intl.DateTimeFormat('fr-FR', { month: 'short' });

interface Props {
  counts: Map<string, number>;
  end: string;
  selected?: string;
  onSelect?: (day: string) => void;
}

/** Heatmap type GitHub : une case par jour sur 53 semaines. */
export function Heatmap({ counts, end, selected, onSelect }: Props) {
  const grid = heatmapGrid(end, 53);
  const width = LEFT + grid.length * STEP;
  const height = TOP + 7 * STEP;
  const scroller = useRef<HTMLDivElement>(null);
  // Rampe séquentielle à une teinte ; 0 partie = gris neutre.
  const c = useChartColors();
  const colorFor = (n: number) => (n === 0 ? c.empty : c.ramp[Math.min(n, c.ramp.length) - 1]!);

  // Sur mobile, on montre d'abord les semaines les plus récentes.
  useEffect(() => {
    if (scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth;
  }, []);

  const total = [...counts].filter(([d]) => d <= end && d >= (grid[0]![0] ?? '')).reduce((n, [, c]) => n + c, 0);

  return (
    <div>
      <div ref={scroller} className="overflow-x-auto pb-1">
        <svg width={width} height={height} role="img" aria-label={`${plural(total, 'partie')} sur les 12 derniers mois`} className="block">
          {/* Mois au-dessus de la première semaine qui les contient */}
          {grid.map((week, w) => {
            const first = week.find((d) => d && d.endsWith('-01')) ?? (w === 0 ? week[0] : undefined);
            // Pas de libellé coupé au bord droit.
            if (!first || LEFT + w * STEP + 22 > width) return null;
            return (
              <text key={`m${w}`} x={LEFT + w * STEP} y={10} fontSize={10} fill={c.ink}>
                {monthShort.format(parseISODate(first)).replace('.', '')}
              </text>
            );
          })}
          {DAY_LABELS.map((label, d) =>
            label ? (
              <text key={label} x={0} y={TOP + d * STEP + CELL - 2} fontSize={10} fill={c.ink}>
                {label}
              </text>
            ) : null,
          )}
          {grid.map((week, w) =>
            week.map((day, d) => {
              if (!day) return null;
              const n = counts.get(day) ?? 0;
              const x = LEFT + w * STEP;
              const y = TOP + d * STEP;
              return (
                <rect
                  key={day}
                  x={x}
                  y={y}
                  width={CELL}
                  height={CELL}
                  rx={2}
                  fill={colorFor(n)}
                  stroke={day === selected ? c.selected : 'none'}
                  strokeWidth={day === selected ? 1.5 : 0}
                  className={onSelect ? 'cursor-pointer' : undefined}
                  onClick={() => onSelect?.(day)}
                >
                  <title>{`${formatDate(day)} : ${n ? plural(n, 'partie') : 'aucune partie'}`}</title>
                </rect>
              );
            }),
          )}
        </svg>
      </div>
      {/* Légende de l'échelle */}
      <div className="mt-2 flex items-center justify-end gap-1 text-xs text-stone-500" aria-hidden="true">
        <span className="mr-1">Moins</span>
        {[0, 1, 2, 3, 4].map((n) => (
          <span key={n} className="size-[11px] rounded-[2px]" style={{ background: colorFor(n) }} />
        ))}
        <span className="ml-1">Plus</span>
      </div>
    </div>
  );
}
