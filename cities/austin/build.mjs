// Austin daily build: pull every Austin source, drop duplicates and past events, and write
// cities/austin/data/events.json and meta.json. Same rules as the NYC build (pipeline/build.mjs), using
// the shared duplicate checks and price reading. Nothing here touches the live NYC app.
// Run:  node build.mjs   (Ticketmaster and SeatGeek are included only when their keys are set)
import { readFile, writeFile } from 'node:fs/promises';
import { dedupe } from '../../pipeline/lib/dedupe.mjs';
import { fetchTicketmaster } from '../../pipeline/sources/ticketmaster.mjs';
import { fetchSeatGeek } from '../../pipeline/sources/seatgeek.mjs';
import { CITY, DATA, todayLocal, parkingAt, nearestZip } from './city.mjs';
import { fetchLibrary } from './sources/library.mjs';
import { fetchCityEvents } from './sources/cityevents.mjs';
import { fetchUtAustin } from './sources/utaustin.mjs';
import { marketEvents } from './sources/farmers.mjs';

const DAYS = 8;          // today plus the next 7
const MIN_EVENTS = 40;   // fewer than this means something broke: keep the last data
const MIN_SOURCE = 10;   // a source that had at least this many last time shouldn't drop to zero
const readJson = async f => { try { return JSON.parse(await readFile(new URL(f, DATA), 'utf8')); } catch { return null; } };

const zips = await readJson('zips.json'), areas = (await readJson('areas.json')) || {};
if (!zips) throw new Error('Run "node zips.mjs" first to build data/zips.json.');
const before = { meta: await readJson('meta.json'), events: (await readJson('events.json')) || [] };

const from = todayLocal();
const end = new Date(from + 'T00:00:00Z'); end.setUTCDate(end.getUTCDate() + DAYS);
const to = end.toISOString().slice(0, 10);
const where = { center: CITY.center, radius: CITY.radius };

const SOURCES = [
  ['Austin Public Library', () => fetchLibrary()],
  ['City of Austin', () => fetchCityEvents({ zips, from, to })],
  ['UT Austin', () => fetchUtAustin({ from, to, days: DAYS })],
  ['Austin Farmers Markets', async () => marketEvents({ from, days: DAYS, zips, areas })],
  ['Ticketmaster', () => fetchTicketmaster({ days: DAYS, ...where, utcOffset: CITY.utcOffset })],
  ['SeatGeek', () => fetchSeatGeek({ days: DAYS, ...where, timeZone: CITY.timeZone })]
];
// Events from the city's two listings carry their section as src; count them under one source.
const sourceOf = e => e.src.startsWith('City of Austin') ? 'City of Austin' : e.src;

const all = [], counts = {};
for (const [name, fn] of SOURCES) {
  try {
    const got = await fn();
    counts[name] = got.length;
    all.push(...got);
    console.log(`${name}: ${got.length} events`);
  } catch (e) {
    counts[name] = 0;
    console.error(`${name} failed: ${e.message}`);
  }
}

// Safety net, as for NYC: a source that worked last time but returns nothing reuses its last events.
const stale = [];
for (const [name] of SOURCES) {
  const had = before.meta?.sources?.[name] || 0;
  if (counts[name] === 0 && had >= MIN_SOURCE) {
    const kept = before.events.filter(e => sourceOf(e) === name).map(({ also, ...e }) => e);
    all.push(...kept);
    counts[name] = kept.length;
    stale.push(name);
    console.error(`::warning::${name} returned nothing today; reusing ${kept.length} events from the last good build.`);
  }
}

// Every event gets an Austin parking estimate and a town name from its nearest zip code.
for (const e of all) {
  const zip = e.zip || nearestZip(zips, e.lat, e.lng);
  e.k = /Free parking/.test(e.note || '') ? 0 : parkingAt(zip); // replaces NYC's estimate on seller events
  if (!e.borough || e.borough === 'Austin') e.borough = areas[zip] || 'Austin';
  delete e.zip;
}

const inRange = all.filter(e => { const day = e.start.slice(0, 10); return day >= from && day < to; });
const events = dedupe(inRange).sort((a, b) => a.start.localeCompare(b.start));

if (events.length < MIN_EVENTS) {
  console.error(`::error::Only ${events.length} Austin events built (minimum ${MIN_EVENTS}). Keeping the existing data unchanged.`);
  process.exit(1);
}

await writeFile(new URL('events.json', DATA), '[\n' + events.map(e => JSON.stringify(e)).join(',\n') + '\n]\n');
const meta = { city: 'Austin', generated: new Date().toISOString(), from, to, sources: counts, total: events.length, ...(stale.length ? { stale } : {}) };
await writeFile(new URL('meta.json', DATA), JSON.stringify(meta, null, 2) + '\n');
console.log(`Wrote ${events.length} Austin events (${from} to ${to}, ${all.length - events.length} dropped as duplicates or out of range).`);
