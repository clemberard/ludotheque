// Génère les icônes PNG de la PWA à partir de public/favicon.svg.
// Usage : node scripts/make-icons.mjs   (nécessite Playwright + Chromium : `npx playwright install chromium`)
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const { chromium } = createRequire(import.meta.url)('playwright');

const svg = readFileSync(new URL('../public/favicon.svg', import.meta.url), 'utf8');

/**
 * `maskable` : fond plein bord à bord (pas de coins arrondis) et motif réduit
 * dans la zone sûre (80 %) — Android et iOS découpent eux-mêmes la forme.
 */
function variant(maskable) {
  if (!maskable) return svg;
  return svg
    .replace('rx="14" fill="url(#bg)"', 'fill="url(#bg)"')
    .replace('<g id="motif">', '<g id="motif" transform="translate(6.4 6.4) scale(0.8)">');
}

const out = new URL('../public/icons/', import.meta.url);
mkdirSync(out, { recursive: true });
const icons = [
  ['icon-192.png', 192, false],
  ['icon-512.png', 512, false],
  ['icon-maskable-512.png', 512, true],
  // iOS arrondit lui-même les coins : fond plein.
  ['apple-touch-icon.png', 180, true],
];

const browser = await chromium.launch();
try {
  for (const [name, size, maskable] of icons) {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    const src = `data:image/svg+xml;base64,${Buffer.from(variant(maskable)).toString('base64')}`;
    await page.setContent(
      `<body style="margin:0;background:transparent"><img src="${src}" width="${size}" height="${size}" style="display:block"></body>`,
    );
    await page.locator('img').evaluate((img) => img.decode());
    writeFileSync(new URL(name, out), await page.screenshot({ omitBackground: true }));
    await page.close();
    console.log(`public/icons/${name}`);
  }
} finally {
  await browser.close();
}
