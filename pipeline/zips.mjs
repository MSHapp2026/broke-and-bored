// One-time: builds data/zips.json, the center point of every NYC zip code, from NYC Open Data (MODZCTA, pri4-ifjk).
import { writeFile } from 'node:fs/promises';

const res = await fetch('https://data.cityofnewyork.us/resource/pri4-ifjk.json?$limit=500');
if (!res.ok) throw new Error(`MODZCTA: HTTP ${res.status}`);
const rows = await res.json();

// Area-weighted centroid of the largest polygon ring.
function centroid(geom) {
  let best = null, bestA = 0;
  for (const poly of geom.coordinates) {
    const ring = poly[0];
    let a = 0, x = 0, y = 0;
    for (let i = 0; i < ring.length - 1; i++) {
      const [x0, y0] = ring[i], [x1, y1] = ring[i + 1], cr = x0 * y1 - x1 * y0;
      a += cr; x += (x0 + x1) * cr; y += (y0 + y1) * cr;
    }
    if (Math.abs(a) > bestA) { bestA = Math.abs(a); best = [y / (3 * a), x / (3 * a)]; }
  }
  return best.map(n => +n.toFixed(5));
}

const zips = {};
for (const r of rows) {
  if (!r.the_geom || r.modzcta === '99999') continue;
  const c = centroid(r.the_geom);
  for (const z of new Set([r.modzcta, ...String(r.zcta || '').split(/,\s*/), ...String(r.label || '').split(/,\s*/)])) if (/^\d{5}$/.test(z)) zips[z] = c;
}
await writeFile(new URL('../data/zips.json', import.meta.url), JSON.stringify(zips));
console.log(`Wrote ${Object.keys(zips).length} NYC zip codes to data/zips.json`);
