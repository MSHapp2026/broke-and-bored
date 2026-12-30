// Daily build: pull every source, drop duplicates and past events, write data/events.json and data/meta.json.
// Run:  node build.mjs          (add TICKETMASTER_API_KEY=... and/or SEATGEEK_CLIENT_ID=... to include them)
import { readFile, writeFile, appendFile } from 'node:fs/promises';
import { fetchNycParks } from './sources/nycparks.mjs';
import { fetchTicketmaster } from './sources/ticketmaster.mjs';
import { fetchFarmers } from './sources/farmers.mjs';
import { fetchSeatGeek } from './sources/seatgeek.mjs';
import { dedupe } from './lib/dedupe.mjs';

const SOURCES = [['NYC Parks', fetchNycParks], ['NYC Farmers Markets', fetchFarmers], ['Ticketmaster', fetchTicketmaster], ['SeatGeek', fetchSeatGeek]];
const DAYS = 8; // today plus the next 7
const MIN_EVENTS = 50;   // fewer than this means something broke: keep yesterday's data
const MIN_SOURCE = 20;   // a source that had at least this many yesterday shouldn't drop to zero
const DATA = new URL('../data/', import.meta.url);
const readJson = async f => { try { return JSON.parse(await readFile(new URL(f, DATA), 'utf8')); } catch { return null; } };
const before = { meta: await readJson('meta.json'), events: (await readJson('events.json')) || [] };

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

// Safety net: if a source that worked yesterday comes back empty (site down, API changed),
// reuse its events from the last good build so the app doesn't suddenly lose them.
// They're flagged as stale, and the workflow then fails on purpose so GitHub emails you.
const stale = [];
for (const [name] of SOURCES) {
  const had = before.meta?.sources?.[name] || 0;
  if (counts[name] === 0 && had >= MIN_SOURCE) {
    // Without other sellers' offers from yesterday: those come fresh from today's listings.
    const kept = before.events.filter(e => e.src === name).map(({ also, ...e }) => e);
    all.push(...kept);
    counts[name] = kept.length; // so tomorrow still knows this source normally has events
    stale.push(name);
    console.error(`::warning::${name} returned nothing today; reusing ${kept.length} events from the last good build.`);
  }
}

// Keep the next DAYS days in New York time.
const nyToday = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());
const last = new Date(nyToday + 'T00:00:00Z'); last.setUTCDate(last.getUTCDate() + DAYS);
const lastDay = last.toISOString().slice(0, 10);

const inRange = all.filter(e => { const day = e.start.slice(0, 10); return day >= nyToday && day < lastDay; });
// Drops repeats, including the same show listed by both Ticketmaster and SeatGeek (keeps the cheaper one).
const events = dedupe(inRange).sort((a, b) => a.start.localeCompare(b.start));

if (events.length < MIN_EVENTS) {
  console.error(`::error::Only ${events.length} events built (minimum ${MIN_EVENTS}). Keeping the existing data unchanged.`);
  process.exit(1);
}

// One record per line keeps diffs readable.
await writeFile(new URL('../data/events.json', import.meta.url), '[\n' + events.map(e => JSON.stringify(e)).join(',\n') + '\n]\n');
const meta = { city: 'New York City', generated: new Date().toISOString(), from: nyToday, to: lastDay, sources: counts, total: events.length, ...(stale.length ? { stale } : {}) };
await writeFile(new URL('../data/meta.json', import.meta.url), JSON.stringify(meta, null, 2) + '\n');
console.log(`Wrote ${events.length} events (${nyToday} to ${lastDay}, ${all.length - events.length} dropped as duplicates or out of range).`);
// Tell the GitHub workflow which sources are stale (if any), so it can flag the run.
if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `stale=${stale.join(', ')}\n`);
