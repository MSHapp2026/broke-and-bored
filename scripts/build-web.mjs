// Builds www/, the folder the iPhone and Android apps load: the web app plus the native bridge.
import { rm, mkdir, cp, readFile, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';

const root = new URL('../', import.meta.url);
const www = new URL('www/', root);

await rm(www, { recursive: true, force: true });
await mkdir(www, { recursive: true });
for (const f of ['privacy.html', 'support.html']) await cp(new URL(f, root), new URL(f, www));
await cp(new URL('data/', root), new URL('data/', www), { recursive: true });
for (const d of ['brand/icon/', 'brand/fonts/']) await cp(new URL(d, root), new URL(d, www), { recursive: true });

// The native bridge loads before the app script so the app can see window.BBNative at start.
let html = await readFile(new URL('index.html', root), 'utf8');
if (!html.includes('<script>\n{')) throw new Error('index.html: app script marker not found');
html = html.replace('<script>\n{', '<script src="native.js"></script>\n<script>\n{');
await writeFile(new URL('index.html', www), html);

await build({ entryPoints: [new URL('src/native.js', root).pathname], bundle: true, format: 'iife', minify: true, target: ['safari15', 'chrome100'], outfile: new URL('native.js', www).pathname, logLevel: 'warning' });
console.log('Built www/');
