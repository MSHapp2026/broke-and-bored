// Zip codes for any city, from the US Census Bureau's official 2020 files (the same files for every city):
//  - the ZCTA gazetteer: one "internal point" per zip code area, always inside the area;
//  - the ZCTA-to-place relationship file: which town or city each zip code area lies in.
// Writes the city's data/zips.json ({ zip: [lat, lng] }, the same shape as NYC's) and data/areas.json
// ({ zip: town name }), for every zip code whose point is within the city's zipRadius of its center.
//
// Run from a city's folder:  node ../lib/zips.mjs
// (Census "ZCTAs" are close to, but not exactly, USPS zip codes; PO-box-only zips have none.)
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { inflateRawSync } from 'node:zlib';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { milesBetween } from './geo.mjs';

const GAZETTEER = 'https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2020_Gazetteer/2020_Gaz_zcta_national.zip';
const PLACES = 'https://www2.census.gov/geo/docs/maps-data/data/rel2020/zcta520/tab20_zcta520_place20_natl.txt';
const CACHE = new URL(`file://${tmpdir()}/broke-and-bored-census/`);

async function download(url) {
  const file = new URL(url.split('/').pop(), CACHE);
  try { return await readFile(file); } catch {}
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Census ${url}: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  await mkdir(CACHE, { recursive: true });
  await writeFile(file, buf);
  return buf;
}

// The first file in a zip archive (the gazetteer zip holds one text file).
export function firstFileInZip(buf) {
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const dir = buf.readUInt32LE(end + 16);                       // central directory offset
  const method = buf.readUInt16LE(dir + 10), size = buf.readUInt32LE(dir + 20), local = buf.readUInt32LE(dir + 42);
  const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
  const data = buf.subarray(start, start + size);
  return (method === 8 ? inflateRawSync(data) : data).toString('utf8');
}

// "Cedar Park city" -> "Cedar Park", "East Los Angeles CDP" -> "East Los Angeles".
export const placeName = s => String(s || '').replace(/\s+(city|town|village|borough|CDP|municipality)$/i, '').trim();

// Gazetteer text -> { zip: [lat, lng] } for points within `radius` miles of `center`.
export function zipsNear(gazetteer, center, radius) {
  const out = {};
  for (const line of gazetteer.split('\n').slice(1)) {
    const f = line.split('\t').map(x => x.trim());
    const lat = +f[5], lng = +f[6];
    if (f[0] && lat && milesBetween(center, [lat, lng]) <= radius) out[f[0]] = [+lat.toFixed(5), +lng.toFixed(5)];
  }
  return out;
}

// Relationship text -> { zip: town } for the given zips: the place covering the most of each zip's land.
export function townsFor(relationship, zips) {
  const best = {};
  for (const line of relationship.split('\n')) {
    const f = line.split('|');
    const zip = f[1], name = placeName(f[10]), land = +f[16];
    if (!(zip in zips) || !name) continue;
    if (!best[zip] || land > best[zip].land) best[zip] = { name, land };
  }
  return Object.fromEntries(Object.entries(best).map(([z, b]) => [z, b.name]));
}

export async function buildZips(city, dataDir) {
  const zips = zipsNear(firstFileInZip(await download(GAZETTEER)), city.center, city.zipRadius ?? city.radius);
  const areas = townsFor((await download(PLACES)).toString('utf8'), zips);
  const sorted = o => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));
  await writeFile(new URL('zips.json', dataDir), JSON.stringify(sorted(zips)) + '\n');
  await writeFile(new URL('areas.json', dataDir), JSON.stringify(sorted(areas), null, 0) + '\n');
  return { zips: Object.keys(zips).length, named: Object.keys(areas).length };
}

// Run as a script from a city's folder.
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { CITY, DATA } = await import(pathToFileURL(process.cwd() + '/city.mjs').href);
  const r = await buildZips(CITY, DATA);
  console.log(`${CITY.name}: ${r.zips} zip codes within ${CITY.zipRadius ?? CITY.radius} miles, ${r.named} with a town name.`);
}
