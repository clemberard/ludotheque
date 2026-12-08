import type { WishGroup } from '../collection/wishlist';
import { priorityLabel, wishDetails } from '../collection/wishlist';
import { formatPrice } from './format';

/**
 * Image de la liste d'envies (PNG), à envoyer dans une conversation de famille.
 * Dessinée à la main sur un canvas : pas de dépendance, et rien ne quitte le téléphone.
 */
export async function wishlistImage(groups: WishGroup[], title: string): Promise<Blob> {
  await document.fonts?.ready;
  const W = 1080;
  const PAD = 72;
  const display = "'Bricolage Grotesque Variable', 'Inter Variable', system-ui, sans-serif";
  const sans = "'Inter Variable', system-ui, sans-serif";
  const tones: Record<string, string> = { high: '#7c3aed', medium: '#4f46e5', low: '#64748b' };

  // Hauteur : en-tête + par groupe un titre + des lignes de 2 niveaux.
  const rows = groups.reduce((n, g) => n + g.items.length, 0);
  const H = 300 + groups.length * 110 + rows * 112 + 90;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#eef2ff');
  bg.addColorStop(1, '#fdf2f8');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = '#1c1917';
  ctx.font = `800 76px ${display}`;
  ctx.fillText('🎁', PAD, 150);
  ctx.fillText(title, PAD + 104, 150, W - PAD * 2 - 104);
  ctx.fillStyle = '#57534e';
  ctx.font = `500 34px ${sans}`;
  ctx.fillText('Des idées de cadeaux, par ordre d’envie', PAD, 214);

  const fit = (text: string, max: number) => {
    if (ctx.measureText(text).width <= max) return text;
    let t = text;
    while (t.length > 1 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1);
    return `${t}…`;
  };

  let y = 300;
  for (const g of groups) {
    ctx.fillStyle = tones[g.priority]!;
    ctx.font = `800 40px ${display}`;
    ctx.fillText(`${g.priority === 'high' ? '★★★' : g.priority === 'medium' ? '★★' : '★'}  ${priorityLabel[g.priority]}`, PAD, y + 40);
    y += 110;
    for (const item of g.items) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.roundRect(PAD - 24, y - 26, W - PAD * 2 + 48, 96, 28);
      ctx.fill();
      const price = item.game.wish?.price;
      const priceText = price === undefined ? '' : formatPrice(price);
      ctx.font = `700 34px ${sans}`;
      const priceW = priceText ? ctx.measureText(priceText).width + 24 : 0;
      const details = wishDetails(item);
      ctx.fillStyle = '#1c1917';
      ctx.font = `600 36px ${sans}`;
      // Sans précisions, le nom est centré verticalement dans sa carte.
      ctx.fillText(fit(item.game.name, W - PAD * 2 - priceW), PAD, details ? y + 16 : y + 34);
      if (details) {
        ctx.fillStyle = '#78716c';
        ctx.font = `500 26px ${sans}`;
        ctx.fillText(fit(details, W - PAD * 2 - priceW), PAD, y + 54);
      }
      if (priceText) {
        ctx.fillStyle = tones[g.priority]!;
        ctx.font = `700 34px ${sans}`;
        ctx.textAlign = 'right';
        ctx.fillText(priceText, W - PAD, y + 30);
        ctx.textAlign = 'left';
      }
      y += 112;
    }
  }

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Image impossible à créer.'))), 'image/png'));
}
