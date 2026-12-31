// SeatGeek API (v2): concerts, sports, comedy and theater across NYC, often with resale prices.
// Needs a free client ID from SeatGeek's developer portal in SEATGEEK_CLIENT_ID. Without one this source is skipped.
// We ask for the whole week near NYC in pages of 100, so a build uses about 5–15 calls.
import { clean, parkingFor, minimumFor, boroughFromPoint } from '../lib/cost.mjs';

const BASE = 'https://api.seatgeek.com/2/events';
const sleep = ms => new Promise(r => setTimeout(r, ms));

// SeatGeek event types and taxonomies are snake_case names such as concert, nba, comedy, broadway_tickets_national.
export function category(e) {
  const names = [e.type, ...(e.taxonomies || []).map(t => t.name)].filter(Boolean).join(' ').toLowerCase();
  if (/comedy/.test(names)) return 'Comedy';
  if (/family|children|circus/.test(names)) return 'Family';
  if (/food|wine|beer|culinary/.test(names)) return 'Food & drink';
  if (/sports|nba|nhl|nfl|mlb|mls|ncaa|wnba|tennis|boxing|wrestling|soccer|hockey|baseball|basketball|football|racing|golf|fighting|mma/.test(names)) return 'Sports';
  if (/theater|theatre|broadway|musical|opera|ballet|dance|film|classical|literary|cirque/.test(names)) return 'Arts';
  if (/concert|music|festival/.test(names)) return 'Music';
  return 'Nightlife';
}
const CITY = { 'New York': 'Manhattan', Manhattan: 'Manhattan', Brooklyn: 'Brooklyn', Bronx: 'Bronx', 'Staten Island': 'Staten Island' };

// stats.lowest_price is the cheapest ticket listed when we checked (often resale), and it already
// includes SeatGeek's fees; stats.lowest_sg_base_price is the same ticket before fees. (Seen in real
// API responses, e.g. lowest_price 161 with lowest_sg_base_price 131; to confirm on the first live run.)
// So: ticket = base price, fees = the difference, and no fee estimate on top. Resale prices move by the
// hour, so only trust them when they look sane; otherwise the price is unknown (the app then hides the
// event rather than show a wrong price). Returns { p, f, fx } or null.
const r2 = n => Math.round(n * 100) / 100;
export function checkedPrice(stats = {}) {
  stats = stats || {};
  const low = +stats.lowest_price, base = +stats.lowest_sg_base_price, avg = +stats.average_price;
  const n = stats.listing_count ?? stats.visible_listing_count;
  if (!(low >= 1)) return null;                 // missing, zero or a placeholder like $0.01
  if (n === 0) return null;                     // nothing actually for sale right now
  if (avg > 0 && low > avg * 1.5) return null;  // lowest far above average: the numbers don't agree
  if (low > 5000) return null;                  // not a real budget option, likely a data error
  // Base price that fits under the all-in price, with fees of at most 60%: split it.
  if (base >= 1 && base <= low && low <= base * 1.6) return { p: r2(base), f: r2(low - base), fx: 1 };
  return { p: r2(low), f: 0, fx: 1 };           // all-in price only: fees are already inside it
}

// Turns one SeatGeek event into our event shape, or null if it can't be shown.
export function toEvent(e) {
  if (!e || e.date_tbd || e.datetime_tbd || !e.datetime_local) return null;
  if (/cancel|postpone/i.test(e.status || '')) return null;
  const v = e.venue || {};
  const lat = +v.location?.lat, lng = +v.location?.lon;
  if (!lat || !lng) return null;
  const c = category(e);
  const pr = checkedPrice(e.stats), p = pr ? pr.p : null;
  const borough = CITY[v.city] || (v.state === 'NY' ? boroughFromPoint(lat, lng) : null);
  const text = clean(e.description || '');
  const tba = !!e.time_tbd, time = tba ? '19:00' : e.datetime_local.slice(11, 16);
  return {
    id: 'sg-' + e.id,
    src: 'SeatGeek',
    t: clean(e.title || e.short_title),
    v: clean(v.name || ''),
    borough: borough || v.city || '',
    c,
    start: `${e.datetime_local.slice(0, 10)}T${time}`,
    ...(tba ? { tba: 1 } : {}),
    end: '',
    lat: +lat.toFixed(5), lng: +lng.toFixed(5),
    p, f: pr ? pr.f : 0, ...(pr ? { fx: 1 } : {}), m: minimumFor(text, c), k: parkingFor(borough),
    note: p == null ? 'Price not listed yet' : 'Lowest price listed when we checked (may be resale); fees from SeatGeek',
    est: true,
    url: e.url || '',
    desc: text.length > 320 ? text.slice(0, 317).replace(/\s\S*$/, '') + '…' : text
  };
}

// center/radius/timeZone default to NYC; other cities pass their own.
export async function fetchSeatGeek({ days = 8, id = process.env.SEATGEEK_CLIENT_ID, fetchImpl = fetch, center = [40.7306, -73.9352], radius = 20, timeZone = 'America/New_York' } = {}) {
  if (!id) { console.warn('SeatGeek: no SEATGEEK_CLIENT_ID set, skipping.'); return []; }
  const nyToday = new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date());
  const end = new Date(nyToday + 'T00:00:00Z'); end.setUTCDate(end.getUTCDate() + days);
  const out = [];
  for (let page = 1, tries = 0; page <= 20; page++) {
    const q = new URLSearchParams({
      client_id: id, lat: String(center[0]), lon: String(center[1]), range: radius + 'mi', per_page: '100', page: String(page),
      'datetime_local.gte': nyToday + 'T00:00:00', 'datetime_local.lt': end.toISOString().slice(0, 10) + 'T00:00:00',
      sort: 'datetime_local.asc'
    });
    const res = await fetchImpl(`${BASE}?${q}`);
    if (res.status === 429 && tries++ < 5) { await sleep(2000); page--; continue; }
    if (!res.ok) throw new Error(`SeatGeek: HTTP ${res.status} ${await res.text()}`);
    const j = await res.json();
    for (const e of j.events || []) { const ev = toEvent(e); if (ev) out.push(ev); }
    const total = j.meta?.total || 0;
    if (!(j.events || []).length || page * 100 >= total) break;
    await sleep(500);
  }
  return out;
}
