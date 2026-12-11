// Draws the app icon at every size needed (web, iPhone, Android) from one SVG.
// Run: node scripts/make-icons.mjs   (uses the Playwright Chromium already installed)
import { chromium } from 'playwright';
import { mkdir, writeFile, access } from 'node:fs/promises';
import { dirname } from 'node:path';

const CORAL = '#c8402a';
const CREAM = '#fbf7f1';
// The falling-figure picture from the "I had a fall" tile (48×48 grid).
const FIGURE = `<g fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><circle cx="30" cy="9" r="5"/><path d="M28 16 18 28l10 4 6 12M18 28 6 34M24 22l12 2"/><path d="M4 44h40"/></g>`;

/** size: px; figure: share of the width the figure takes; bg: colour or null; shape: square|circle */
function svg({ size, figure = 0.6, bg = CORAL, shape = 'square' }) {
  const s = (size * figure) / 48;
  const off = (size - 48 * s) / 2;
  const back = !bg ? '' : shape === 'circle' ? `<circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="${bg}"/>` : `<rect width="${size}" height="${size}" fill="${bg}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${back}<g transform="translate(${off} ${off - s}) scale(${s})">${FIGURE}</g></svg>`;
}

function splash(w, h) {
  const size = Math.min(w, h) * 0.32;
  const x = (w - size) / 2, y = (h - size) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="${CREAM}"/><rect x="${x}" y="${y}" width="${size}" height="${size}" rx="${size * 0.22}" fill="${CORAL}"/><g transform="translate(${x + size * 0.2} ${y + size * 0.18}) scale(${(size * 0.6) / 48})">${FIGURE}</g></svg>`;
}

const out = [
  // Web app / iPhone
  ['public/icons/icon-192.png', svg({ size: 192 })],
  ['public/icons/icon-512.png', svg({ size: 512 })],
  ['public/icons/icon-maskable-512.png', svg({ size: 512, figure: 0.5 })],
  ['public/icons/apple-touch-icon.png', svg({ size: 180, figure: 0.62 })],
  ['public/icons/favicon-32.png', svg({ size: 32, figure: 0.8 })],
];

// Android launcher icons (only once the Capacitor android/ project exists)
const res = 'android/app/src/main/res';
const hasAndroid = await access(res).then(() => true, () => false);
if (hasAndroid) {
  const dens = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
  for (const [d, k] of Object.entries(dens)) {
    out.push([`${res}/mipmap-${d}/ic_launcher.png`, svg({ size: 48 * k, figure: 0.62 })]);
    out.push([`${res}/mipmap-${d}/ic_launcher_round.png`, svg({ size: 48 * k, figure: 0.56, shape: 'circle' })]);
    out.push([`${res}/mipmap-${d}/ic_launcher_foreground.png`, svg({ size: 108 * k, figure: 0.4, bg: null })]);
  }
  const splashes = {
    'drawable/splash.png': [480, 320],
    'drawable-port-mdpi/splash.png': [320, 480], 'drawable-port-hdpi/splash.png': [480, 800], 'drawable-port-xhdpi/splash.png': [720, 1280],
    'drawable-port-xxhdpi/splash.png': [960, 1600], 'drawable-port-xxxhdpi/splash.png': [1280, 1920],
    'drawable-land-mdpi/splash.png': [480, 320], 'drawable-land-hdpi/splash.png': [800, 480], 'drawable-land-xhdpi/splash.png': [1280, 720],
    'drawable-land-xxhdpi/splash.png': [1600, 960], 'drawable-land-xxxhdpi/splash.png': [1920, 1280],
  };
  for (const [p, [w, h]] of Object.entries(splashes)) out.push([`${res}/${p}`, splash(w, h)]);
}

// iOS app icon and splash (only once the Capacitor ios/ project exists)
const xc = 'ios/App/App/Assets.xcassets';
if (await access(xc).then(() => true, () => false)) {
  out.push([`${xc}/AppIcon.appiconset/AppIcon-512@2x.png`, svg({ size: 1024, figure: 0.62 })]);
  for (const f of ['splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png']) out.push([`${xc}/Splash.imageset/${f}`, splash(2732, 2732)]);
}

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [path, markup] of out) {
  const [, w, h] = markup.match(/width="([\d.]+)" height="([\d.]+)"/);
  await page.setViewportSize({ width: Math.round(+w), height: Math.round(+h) });
  await page.setContent(`<html><body style="margin:0;background:transparent">${markup}</body></html>`);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, await page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: Math.round(+w), height: Math.round(+h) } }));
}
await browser.close();
console.log(`Made ${out.length} images${hasAndroid ? ' (including Android)' : ''}.`);
