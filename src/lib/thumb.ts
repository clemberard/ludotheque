/** Vignette générée pour un jeu sans image : initiales sur une couleur dérivée du nom. */

export function initials(name: string): string {
  const words = name
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) return words[0]!.slice(0, 2).toUpperCase();
  return (words[0]![0]! + words[1]![0]!).toUpperCase();
}

/** Hash stable (FNV-1a) → teinte 0–359. */
export function hueFromString(s: string): number {
  let h = 0x811c9dc5;
  for (const ch of s.toLowerCase()) {
    h ^= ch.codePointAt(0)!;
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0) % 360;
}

export function thumbColors(name: string): { background: string; color: string } {
  const hue = hueFromString(name);
  return { background: `hsl(${hue} 55% 42%)`, color: 'white' };
}
