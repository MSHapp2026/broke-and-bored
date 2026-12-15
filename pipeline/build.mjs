// Daily build: pull every source, drop duplicates and past events, write data/events.json and data/meta.json.
// Run:  node build.mjs          (add TICKETMASTER_API_KEY=... to include Ticketmaster)
import { writeFile } from 'node:fs/promises';
import { fetchNycParks } from './sources/nycparks.mjs';
import { fetchTicketmaster } from './sources/ticketmaster.mjs';
import { fetchFarmers } from './sources/farmers.mjs';

const SOURCES = [['NYC Parks', fetchNycParks], ['NYC Farmers Markets', fetchFarmers], ['Ticketmaster', fetchTicketmaster]];
const DAYS = 8; // today plus the next 7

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

// Keep the next DAYS days in New York time.
const nyToday = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());
const last = new Date(nyToday + 'T00:00:00Z'); last.setUTCDate(last.getUTCDate() + DAYS);
const lastDay = last.toISOString().slice(0, 10);

const norm = s => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const seen = new Map();
for (const e of all) {
  const day = e.start.slice(0, 10);
  if (day < nyToday || day >= lastDay) continue;
  const key = `${norm(e.t)}|${e.start}|${e.lat.toFixed(3)},${e.lng.toFixed(3)}`;
  const prev = seen.get(key);
  // Prefer the record that knows its price.
  if (!prev || (prev.p == null && e.p != null)) seen.set(key, e);
}
const events = [...seen.values()].sort((a, b) => a.start.localeCompare(b.start));

// One record per line keeps diffs readable.
await writeFile(new URL('../data/events.json', import.meta.url), '[\n' + events.map(e => JSON.stringify(e)).join(',\n') + '\n]\n');
const meta = { city: 'New York City', generated: new Date().toISOString(), from: nyToday, to: lastDay, sources: counts, total: events.length };
await writeFile(new URL('../data/meta.json', import.meta.url), JSON.stringify(meta, null, 2) + '\n');
console.log(`Wrote ${events.length} events (${nyToday} to ${lastDay}, ${all.length - events.length} dropped as duplicates or out of range).`);
