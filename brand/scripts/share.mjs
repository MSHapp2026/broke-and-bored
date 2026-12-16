// Link-preview images: what people see when brokeandbored.app is shared in a chat or post,
// and the GitHub repository's social preview. Run from the repo root:  node brand/scripts/share.mjs
// Needs: npm install (for the @fontsource fonts) and Playwright with Chromium.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const ROOT = resolve('.');
const C = { tomato: '#ff5a36', lemon: '#ffe14d', ink: '#1b1320', white: '#ffffff' };
const font = async (fam, w, f) => `@font-face{font-family:'${fam}';font-weight:${w};src:url(data:font/woff2;base64,${(await readFile(join(ROOT, 'node_modules/@fontsource', f))).toString('base64')}) format('woff2')}`;
const css = (await Promise.all([
  font('Archivo', 800, 'archivo/files/archivo-latin-800-normal.woff2'),
  font('Inter', 600, 'inter/files/inter-latin-600-normal.woff2'),
  font('Inter', 700, 'inter/files/inter-latin-700-normal.woff2'),
])).join('');
const icon = (await readFile(join(ROOT, 'brand/icon/icon-only.png'))).toString('base64');

// One layout, drawn at each size. Everything important stays in the middle, since some apps crop the edges.
const card = (W, H) => `<!doctype html><html><head><style>${css}
*{margin:0;box-sizing:border-box}
body{width:${W}px;height:${H}px;background:${C.tomato};overflow:hidden;position:relative;font-family:Inter;display:flex;align-items:center;justify-content:center;gap:${W * 0.045}px}
img{width:${H * 0.56}px;height:${H * 0.56}px;border-radius:${H * 0.125}px;box-shadow:0 ${H * 0.03}px ${H * 0.07}px rgba(80,15,0,.3)}
h1{font:800 ${H * 0.2}px/0.95 Archivo;letter-spacing:-${H * 0.004}px;color:${C.white}}
p{margin-top:${H * 0.05}px;font:600 ${H * 0.062}px/1.25 Inter;color:${C.lemon}}
span{display:inline-block;margin-top:${H * 0.05}px;background:${C.ink};color:${C.white};font:700 ${H * 0.042}px Inter;padding:${H * 0.02}px ${H * 0.04}px;border-radius:999px}
</style></head><body><img src="data:image/png;base64,${icon}">
<div><h1>Broke &amp;<br>Bored</h1><p>NYC events that fit your budget</p><span>Free · $5 · $10 · $20 · brokeandbored.app</span></div></body></html>`;

const OUT = [
  ['brand/share/share-card.png', 1200, 630],    // Open Graph / link previews (iMessage, WhatsApp, Instagram DMs, Discord, X…)
  ['brand/share/github-social.png', 1280, 640], // GitHub: Settings > General > Social preview
];
await mkdir(join(ROOT, 'brand/share'), { recursive: true });
const b = await chromium.launch(), p = await b.newPage();
for (const [file, W, H] of OUT) {
  await p.setViewportSize({ width: W, height: H });
  await p.setContent(card(W, H), { waitUntil: 'load' });
  await p.evaluate(() => document.fonts.ready);
  await writeFile(join(ROOT, file), await p.screenshot({ type: 'png' }));
}
await b.close();
console.log('Wrote', OUT.map(o => o[0]).join(', '));
