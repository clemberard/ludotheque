import { useEffect, useRef } from 'react';
import { heatmapGrid } from '../../stats/history';
import { formatDate, parseISODate } from '../../lib/dates';
import { plural } from '../../lib/format';

/**
 * Rampe séquentielle (une teinte, clair → foncé), validée : luminosité
 * monotone, écarts visibles, premier pas ≥ 2:1 sur le fond blanc.
 * 0 partie = gris neutre.
 */
const EMPTY = '#e7e5e4';
const RAMP = ['#9ba6fa', '#6366f1', '#4338ca', '#312e81'];
const colorFor = (n: number) => (n === 0 ? EMPTY : RAMP[Math.min(n, RAMP.length) - 1]!);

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
            if (!first) return null;
            return (
              <text key={`m${w}`} x={LEFT + w * STEP} y={10} fontSize={10} fill="#78716c">
                {monthShort.format(parseISODate(first)).replace('.', '')}
              </text>
            );
          })}
          {DAY_LABELS.map((label, d) =>
            label ? (
              <text key={label} x={0} y={TOP + d * STEP + CELL - 2} fontSize={10} fill="#78716c">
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
                  stroke={day === selected ? '#1c1917' : 'none'}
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
