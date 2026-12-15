// Builds the store screenshots and the Google Play feature graphic from the real app and real data.
// Run from the repo root:  node brand/scripts/screenshots.mjs
// Needs: npm install (for the @fontsource fonts) and Playwright with Chromium.
// Output: store/screenshots/ios/*.png (1320x2868), store/screenshots/android/*.png (1080x1920),
//         store/feature-graphic.png (1024x500)
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const ROOT = resolve('.');
const C = { tomato: '#ff5a36', tomatoDark: '#e2401d', lemon: '#ffe14d', ink: '#1b1320', white: '#ffffff' };
const font = f => readFile(join(ROOT, 'node_modules/@fontsource', f)).then(b => b.toString('base64'));
const FONTS = [
  ['Archivo', 500, 'archivo/files/archivo-latin-500-normal.woff2'], ['Archivo', 700, 'archivo/files/archivo-latin-700-normal.woff2'],
  ['Archivo', 800, 'archivo/files/archivo-latin-800-normal.woff2'], ['Inter', 400, 'inter/files/inter-latin-400-normal.woff2'],
  ['Inter', 500, 'inter/files/inter-latin-500-normal.woff2'], ['Inter', 600, 'inter/files/inter-latin-600-normal.woff2'],
  ['Inter', 700, 'inter/files/inter-latin-700-normal.woff2'],
];
const fontCss = (await Promise.all(FONTS.map(async ([fam, w, f]) =>
  `@font-face{font-family:'${fam}';font-weight:${w};font-style:normal;font-display:block;src:url(data:font/woff2;base64,${await font(f)}) format('woff2')}`))).join('\n');

// The five shots. Each sets the app's saved settings, then optionally does something on the page.
const EVENTS = JSON.parse(await readFile(join(ROOT, 'data/events.json'), 'utf8'));
// Only events still ahead, preferring ones on the coming weekend (Sat/Sun in New York).
const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
const ahead = EVENTS.filter(e => e.start.slice(0, 10) > today);
const wkend = e => [0, 6].includes(new Date(e.start.slice(0, 10) + 'T12:00Z').getUTCDay());
const pick = (test, fallback) => ahead.find(e => test(e) && wkend(e)) || ahead.find(test) || ahead.find(fallback) || ahead[0];
const detail = pick(e => /Van Cortlandt by Candlelight/.test(e.t), e => e.p > 0 && e.k > 0);
const saved = [pick(e => /Winter Lantern/.test(e.t), e => e.p > 0), pick(e => e.src === 'NYC Farmers Markets', e => e.c === 'Food & drink'), detail];
const detailId = detail.id, savedIds = [...new Set(saved.map(e => e.id))];
// Categories only exist once the data has loaded, so pick them by tapping, like a person would.
const chip = (p, c) => p.click(`.cat[data-c="${c}"]`);
const toResults = async p => { await p.evaluate(() => scrollTo(0, document.querySelector('main').getBoundingClientRect().top + scrollY - 8)); };

const SHOTS = [
  { name: '1-budget', title: 'What can you do<br>with $10?', sub: 'Real NYC events that fit your budget',
    state: { budget: 10, zip: '11211', radius: 5, when: 'week', party: 1 }, act: toResults },
  { name: '2-real-total', title: 'The real total,<br>before you go', sub: 'Tickets, fees, minimums and parking',
    state: { budget: 20, zip: '10463', radius: 10, when: 'week', party: 2, drive: true },
    act: async p => { await chip(p, detail.c); await p.click(`.card[data-id="${detailId}"]`); } },
  { name: '3-free', title: 'Free things,<br>all over NYC', sub: 'Parks, markets, tours and more',
    state: { budget: 0, zip: '10003', radius: 25, when: 'week', party: 1, }, act: async p => { await chip(p, 'Free'); await toResults(p); } },
  { name: '4-friends', title: 'Bring your<br>friends', sub: 'Prices add up for your whole group',
    state: { budget: 20, zip: '10463', radius: 2, when: 'week', party: 3, sort: 'cost' },
    act: async p => { await chip(p, detail.c); await toResults(p); } },
  { name: '5-saved', title: 'Save it for<br>the weekend', sub: 'Keep a list of plans you like',
    state: { budget: 20, zip: '10003', radius: 25, when: 'week', party: 1, saved: savedIds },
    act: async p => { await p.click('#savedBtn'); await toResults(p); } },
];

// Serve the repo so the app loads its real data.
const TYPES = { '.html': 'text/html', '.json': 'application/json', '.js': 'text/javascript', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = createServer(async (req, res) => {
  try {
    const path = join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/\/$/, '/index.html'));
    if (!path.startsWith(ROOT)) throw 0;
    res.writeHead(200, { 'content-type': TYPES[extname(path)] || 'application/octet-stream' }).end(await readFile(path));
  } catch { res.writeHead(404).end(); }
}).listen(0);
const BASE = `http://localhost:${server.address().port}/`;

const browser = await chromium.launch();
const shots = {};
for (const s of SHOTS) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  await ctx.route('https://fonts.googleapis.com/**', r => r.fulfill({ contentType: 'text/css', body: fontCss }));
  await ctx.route('https://fonts.gstatic.com/**', r => r.abort());
  await ctx.addInitScript(st => localStorage.setItem('oft', JSON.stringify(st)), { drive: false, mins: true, cat: 'All', sort: 'cost', saved: [], ...s.state });
  const p = await ctx.newPage();
  await p.goto(BASE, { waitUntil: 'networkidle' });
  await p.waitForSelector('.card', { timeout: 15000 });
  await p.evaluate(() => document.fonts.ready);
  if (s.act) await s.act(p);
  await p.mouse.move(1, 1);                 // no hover outline on a card
  await p.waitForTimeout(600);
  shots[s.name] = (await p.screenshot()).toString('base64');
  await ctx.close();
}

// Lay a screenshot inside a phone frame on the brand background, with a caption on top.
const page = await browser.newPage();
const frame = (s, W, H) => {
  const u = W / 1320;                      // design unit: everything is drawn for 1320 wide, then scaled
  const capH = H * 0.05 + 370 * u;         // caption block height
  const phoneW = W * 0.80;                 // the phone runs off the bottom edge on purpose
  const bezel = 22 * u, radius = 120 * u;
  return `<!doctype html><html><head><style>${fontCss}
  *{margin:0;box-sizing:border-box}
  body{width:${W}px;height:${H}px;background:${C.tomato};overflow:hidden;position:relative;font-family:Inter}
  .cap{position:absolute;left:0;right:0;top:${H * 0.05}px;text-align:center;color:${C.white}}
  h1{font:800 ${116 * u}px/1.0 Archivo;letter-spacing:-${2.5 * u}px}
  p{margin-top:${32 * u}px;font:600 ${46 * u}px/1.25 Inter;color:${C.lemon}}
  .phone{position:absolute;left:${(W - phoneW) / 2}px;top:${capH + 20 * u}px;width:${phoneW}px;
    background:${C.ink};border-radius:${radius}px;padding:${bezel}px;box-shadow:0 ${40 * u}px ${90 * u}px rgba(80,15,0,.35)}
  .phone img{display:block;width:100%;border-radius:${radius - bezel}px}
  .dot{position:absolute;border-radius:${8 * u}px}
  </style></head><body>
  <div class="dot" style="left:${90 * u}px;top:${H * 0.21}px;width:${54 * u}px;height:${22 * u}px;background:${C.lemon};transform:rotate(-30deg)"></div>
  <div class="dot" style="right:${100 * u}px;top:${H * 0.035}px;width:${46 * u}px;height:${20 * u}px;background:${C.white};transform:rotate(22deg)"></div>
  <div class="cap"><h1>${s.title}</h1><p>${s.sub}</p></div>
  <div class="phone"><img src="data:image/png;base64,${shots[s.name]}"></div></body></html>`;
};

const SIZES = { ios: [1320, 2868], android: [1080, 1920] };
for (const [dir, [W, H]] of Object.entries(SIZES)) {
  await mkdir(join(ROOT, 'store/screenshots', dir), { recursive: true });
  await page.setViewportSize({ width: W, height: H });
  for (const s of SHOTS) {
    await page.setContent(frame(s, W, H), { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    await writeFile(join(ROOT, 'store/screenshots', dir, s.name + '.png'), await page.screenshot());
  }
}

// Google Play feature graphic, 1024x500. Google covers the middle with a play button
// on some layouts, so nothing important sits dead centre.
const icon = (await readFile(join(ROOT, 'brand/icon/icon-only.png'))).toString('base64');
await page.setViewportSize({ width: 1024, height: 500 });
await page.setContent(`<!doctype html><html><head><style>${fontCss}
*{margin:0;box-sizing:border-box}
body{width:1024px;height:500px;background:${C.tomato};overflow:hidden;position:relative;font-family:Inter}
.icon{position:absolute;left:64px;top:90px;width:320px;height:320px;border-radius:72px;box-shadow:0 18px 40px rgba(80,15,0,.3)}
.t{position:absolute;left:430px;top:118px;right:40px;color:${C.white}}
h1{font:800 92px/0.95 Archivo;letter-spacing:-2px}
p{margin-top:26px;font:600 32px/1.25 Inter;color:${C.lemon}}
.chip{display:inline-block;margin-top:26px;background:${C.ink};color:${C.white};font:700 22px Inter;padding:10px 20px;border-radius:999px}
</style></head><body>
<img class="icon" src="data:image/png;base64,${icon}">
<div class="t"><h1>Broke &amp;<br>Bored</h1><p>NYC events that fit your budget</p><span class="chip">Free · $5 · $10 · $20</span></div>
</body></html>`, { waitUntil: 'load' });
await page.evaluate(() => document.fonts.ready);
await writeFile(join(ROOT, 'store/feature-graphic.png'), await page.screenshot());

await browser.close();
server.close();
console.log('Wrote', SHOTS.length * 2, 'screenshots and the feature graphic. Detail shot:', detailId, 'Saved:', savedIds.join(', '));
