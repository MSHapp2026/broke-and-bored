// The build every city runs: pull each source, keep a source's last good events if it fails, set parking
// and town names, drop past events and duplicates, refuse to write a suspiciously small result, and write
// the city's data/events.json and data/meta.json. Same rules as the NYC build (pipeline/build.mjs), with
// the shared duplicate checks. Ticketmaster and SeatGeek are added for every city (skipped without keys).
//
// A city's build.mjs:  await runBuild({ CITY, DATA, parkingAt, sources: [['Name', ctx => fetch...], ...] })
// ctx = { zips, areas, from, to, days, locate } (dates are local, YYYY-MM-DD, `to` exclusive;
// locate(address, zip) gives an exact location within the city's area, see geocode.mjs).
import { readFile, writeFile } from 'node:fs/promises';
import { dedupe } from '../../pipeline/lib/dedupe.mjs';
import { localDay, addDays } from '../../pipeline/lib/time.mjs';
import { fetchTicketmaster } from '../../pipeline/sources/ticketmaster.mjs';
import { fetchSeatGeek } from '../../pipeline/sources/seatgeek.mjs';
import { nearestZip } from './geo.mjs';
import { makeLocator } from './geocode.mjs';

export async function runBuild({ CITY, DATA, parkingAt, sources, sourceOf = e => e.src, days = 8, minEvents = 40, minSource = 10 }) {
  const readJson = async f => { try { return JSON.parse(await readFile(new URL(f, DATA), 'utf8')); } catch { return null; } };
  const zips = await readJson('zips.json'), areas = (await readJson('areas.json')) || {};
  if (!zips) throw new Error(`Run "npm run zips" in cities/${CITY.key} first to build data/zips.json.`);
  const before = { meta: await readJson('meta.json'), events: (await readJson('events.json')) || [] };

  const from = localDay(new Date(), CITY.timeZone), to = addDays(from, days);
  const locate = makeLocator({ zips, center: CITY.center, radius: CITY.zipRadius ?? CITY.radius });
  const ctx = { zips, areas, from, to, days, locate };
  const where = { center: CITY.center, radius: CITY.radius, timeZone: CITY.timeZone };
  const all = [
    ...sources,
    ['Ticketmaster', () => fetchTicketmaster({ days, ...where })],
    ['SeatGeek', () => fetchSeatGeek({ days, ...where })]
  ];

  const events = [], counts = {};
  for (const [name, fn] of all) {
    try {
      const got = await fn(ctx);
      counts[name] = got.length;
      events.push(...got);
      console.log(`${name}: ${got.length} events`);
    } catch (e) {
      counts[name] = 0;
      console.error(`${name} failed: ${e.message}`);
    }
  }

  // A source that worked last time but returns nothing today reuses its last events (other sellers'
  // offers are dropped from them, since those are rebuilt fresh).
  const stale = [];
  for (const [name] of all) {
    if (counts[name] === 0 && (before.meta?.sources?.[name] || 0) >= minSource) {
      const kept = before.events.filter(e => sourceOf(e) === name).map(({ also, ...e }) => e);
      events.push(...kept);
      counts[name] = kept.length;
      stale.push(name);
      console.error(`::warning::${name} returned nothing today; reusing ${kept.length} events from the last good build.`);
    }
  }

  // Parking and town name from the event's zip code (or the nearest one). This replaces NYC's
  // borough-based parking estimate on ticket seller events.
  for (const e of events) {
    const zip = e.zip || nearestZip(zips, e.lat, e.lng);
    e.k = /Free parking/.test(e.note || '') ? 0 : parkingAt(zip);
    if (!e.borough || e.borough === CITY.name) e.borough = areas[zip] || CITY.name;
    delete e.zip;
  }

  const kept = dedupe(events.filter(e => { const d = e.start.slice(0, 10); return d >= from && d < to; }))
    .sort((a, b) => a.start.localeCompare(b.start) || a.id.localeCompare(b.id));
  if (kept.length < minEvents) {
    console.error(`::error::Only ${kept.length} ${CITY.name} events built (minimum ${minEvents}). Keeping the existing data unchanged.`);
    process.exit(1);
  }
  await writeFile(new URL('events.json', DATA), '[\n' + kept.map(e => JSON.stringify(e)).join(',\n') + '\n]\n');
  const meta = { city: CITY.name, generated: new Date().toISOString(), from, to, sources: counts, total: kept.length, ...(stale.length ? { stale } : {}) };
  await writeFile(new URL('meta.json', DATA), JSON.stringify(meta, null, 2) + '\n');
  console.log(`Wrote ${kept.length} ${CITY.name} events (${from} to ${to}, ${events.length - kept.length} dropped as duplicates or out of range).`);
  return meta;
}
