// Source of truth for the Broke & Bored app icon. Builds every SVG/PNG size.
// Run from the repo root:  node brand/scripts/icon.mjs
import { writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright'); // run: npm i -D playwright, or use a global install

const C = { tomato: '#ff5a36', tomatoDark: '#e2401d', lemon: '#ffe14d', lemonEdge: '#e3b810', ring: '#f2c919', shine: '#fff6b8', ink: '#1b1320', white: '#ffffff' };

const confetti = `
<rect x="150" y="230" width="46" height="20" rx="6" fill="${C.lemon}" transform="rotate(-30 173 240)"/>
<rect x="330" y="118" width="38" height="17" rx="5" fill="${C.white}" transform="rotate(22 349 126)"/>
<rect x="836" y="470" width="42" height="18" rx="5" fill="${C.white}" transform="rotate(28 857 479)"/>
<circle cx="200" cy="770" r="15" fill="${C.white}"/>
<rect x="806" y="770" width="42" height="18" rx="5" fill="${C.lemon}" transform="rotate(-16 827 779)"/>`;

// Android only shows the middle 72 of 108 units, so its confetti sits inside that window.
const confettiAdaptive = `
<rect x="236" y="330" width="34" height="15" rx="5" fill="${C.lemon}" transform="rotate(-30 253 337)"/>
<rect x="752" y="318" width="30" height="13" rx="4" fill="${C.white}" transform="rotate(25 767 324)"/>
<circle cx="262" cy="664" r="11" fill="${C.white}"/>
<rect x="744" y="640" width="32" height="14" rx="4" fill="${C.lemon}" transform="rotate(-16 760 647)"/>`;

// Hat is drawn first so the coin covers its base.
const art = `
<clipPath id="hat"><path d="M440 300L628 62L700 350Z"/></clipPath>
<ellipse cx="530" cy="902" rx="262" ry="44" fill="${C.tomatoDark}"/>
<path d="M440 300L628 62L700 350Z" fill="${C.ink}"/>
<g clip-path="url(#hat)" stroke="${C.lemon}" stroke-width="30">
<path d="M467 215L711 262"/><path d="M537 149L675 175"/>
</g>
<circle cx="628" cy="62" r="44" fill="${C.lemon}"/>
<circle cx="512" cy="604" r="300" fill="${C.lemonEdge}"/>
<circle cx="512" cy="580" r="300" fill="${C.lemon}"/>
<circle cx="512" cy="580" r="240" fill="none" stroke="${C.ring}" stroke-width="16"/>
<path d="M253 511A268 268 0 0 1 399 337" fill="none" stroke="${C.shine}" stroke-width="22" stroke-linecap="round"/>
<path d="M340 540H460M564 540H684" stroke="${C.ink}" stroke-width="28" stroke-linecap="round"/>
<path d="M352 540a48 48 0 0 0 96 0zM576 540a48 48 0 0 0 96 0z" fill="${C.ink}"/>
<path d="M462 702L566 690" stroke="${C.ink}" stroke-width="28" stroke-linecap="round"/>`;

const svg = (body, bg = true) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">${bg ? `<rect width="1024" height="1024" fill="${C.tomato}"/>` : ''}${body}</svg>`;

// Full icon: art nudged down so the pompom clears the top edge.
const full = svg(`${confetti}<g transform="translate(0 28)">${art}</g>`);
// Android adaptive layers: art inside the 66% safe zone; confetti in the background layer.
const fg = svg(`<g transform="translate(512 512) scale(0.6) translate(-512 -484)">${art}</g>`, false);
const bgLayer = svg(confettiAdaptive);

const out = new URL('../icon/', import.meta.url);
await writeFile(new URL('icon.svg', out), full);
await writeFile(new URL('icon-foreground.svg', out), fg);
await writeFile(new URL('icon-background.svg', out), bgLayer);

const b = await chromium.launch();
const p = await b.newPage();
async function png(markup, size, name, transparent = false) {
  await p.setViewportSize({ width: size, height: size });
  await p.setContent(`<html><body style="margin:0;background:transparent">${markup.replace('width="1024" height="1024"', `width="${size}" height="${size}"`)}</body></html>`);
  await p.screenshot({ path: new URL(name, out).pathname, omitBackground: transparent, clip: { x: 0, y: 0, width: size, height: size } });
}
// Store and Capacitor sources
await png(full, 1024, 'icon-only.png');            // App Store 1024, Capacitor source
await png(full, 512, 'play-store-512.png');        // Google Play listing icon
await png(fg, 1024, 'icon-foreground.png', true);  // Android adaptive foreground
await png(bgLayer, 1024, 'icon-background.png');   // Android adaptive background
// Web
await png(full, 180, 'apple-touch-icon.png');
await png(full, 192, 'icon-192.png');
await png(full, 512, 'icon-512.png');
await png(full, 32, 'favicon-32.png');
// Launch screen: the coin, small and centered on tomato (2732 px covers every device).
const splash = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2732 2732" width="2732" height="2732"><rect width="2732" height="2732" fill="${C.tomato}"/><g transform="translate(1366 1366) scale(0.62) translate(-512 -484)">${art}</g></svg>`;
await p.setViewportSize({ width: 2732, height: 2732 });
await p.setContent(`<html><body style="margin:0">${splash}</body></html>`);
await p.screenshot({ path: new URL('splash.png', out).pathname, clip: { x: 0, y: 0, width: 2732, height: 2732 } });
await b.close();
console.log('Icons written to brand/icon/');
