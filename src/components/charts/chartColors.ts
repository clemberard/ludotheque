import { useIsDark } from '../../lib/theme';

/**
 * Couleurs des graphiques, choisies pour chaque fond (validées : contraste ≥ 3:1
 * de la série, rampe monotone). En sombre, la rampe va du plus discret au plus
 * lumineux, et ne descend pas sous indigo-700 pour rester visible.
 */
const light = {
  series: '#4f46e5',
  seriesActive: '#4338ca',
  ramp: ['#9ba6fa', '#6366f1', '#4338ca', '#312e81'],
  empty: '#e7e5e4',
  ink: '#78716c',
  grid: '#e7e5e4',
  axis: '#d6d3d1',
  cursor: '#f5f5f4',
  selected: '#1c1917',
};

const dark: typeof light = {
  series: '#818cf8',
  seriesActive: '#a5b4fc',
  ramp: ['#4338ca', '#6366f1', '#818cf8', '#c7d2fe'],
  empty: '#2a2933',
  ink: '#a8a29e',
  grid: '#34333f',
  axis: '#52515e',
  cursor: '#2a2933',
  selected: '#fafaf9',
};

export function useChartColors() {
  return useIsDark() ? dark : light;
}
