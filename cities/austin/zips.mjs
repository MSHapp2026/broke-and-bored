// One-time: builds data/zips.json (the center point of every Austin-area zip code, same shape as NYC's)
// and data/areas.json (zip -> town name, e.g. 78613 -> Cedar Park), from the City of Austin's open data
// portal ("Boundaries: US Zip Codes", 24mx-z6v2), for a box about 35 miles around downtown.
import { writeFile } from 'node:fs/promises';
import { DATA } from './city.mjs';

const box = 'POLYGON((-98.10 30.62, -97.40 30.62, -97.40 29.98, -98.10 29.98, -98.10 30.62))';
const q = new URLSearchParams({ $select: 'zipcode,city,the_geom', $where: `intersects(the_geom, '${box}')`, $limit: '500' });
const res = await fetch(`https://data.austintexas.gov/resource/24mx-z6v2.json?${q}`);
if (!res.ok) throw new Error(`Zip codes: HTTP ${res.status}`);
const rows = await res.json();

// Area-weighted centroid of the largest polygon ring (same method as NYC's zips.mjs).
export function centroid(geom) {
  const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
  let best = null, bestA = 0;
  for (const poly of polys) {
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

const zips = {}, areas = {};
for (const r of rows) {
  if (!/^\d{5}$/.test(r.zipcode || '') || !r.the_geom) continue;
  zips[r.zipcode] = centroid(r.the_geom);
  areas[r.zipcode] = r.city || 'Austin';
}
const sorted = o => Object.fromEntries(Object.entries(o).sort());
await writeFile(new URL('zips.json', DATA), JSON.stringify(sorted(zips)));
await writeFile(new URL('areas.json', DATA), JSON.stringify(sorted(areas)));
console.log(`Wrote ${Object.keys(zips).length} Austin-area zip codes.`);
