// Ticketmaster Discovery API: concerts, comedy, theater and sports across NYC.
// Needs a free key from developer.ticketmaster.com in TICKETMASTER_API_KEY. Without one this source is skipped.
// Free tier (per Ticketmaster's Discovery API docs): 5,000 calls a day, 5 a second, and paging only up to the
// 1,000th result (size * page < 1000), so we ask one day at a time. A build uses about 8–40 calls.
import { clean, estimateFees, parkingFor, minimumFor, boroughFromPoint } from '../lib/cost.mjs';

const BASE = 'https://app.ticketmaster.com/discovery/v2/events.json';
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Ticketmaster's docs mark the latlong filter as deprecated "and maybe removed in a future release,
// please use geoPoint instead". geoPoint takes a geohash; precision 9 is a few metres.
export function geohash(lat, lng, precision = 9) {
  const B32 = '0123456789bcdefghjkmnpqrstuvwxyz';
  let la = [-90, 90], lo = [-180, 180], even = true, bit = 0, ch = 0, out = '';
  while (out.length < precision) {
    const r = even ? lo : la, v = even ? lng : lat, mid = (r[0] + r[1]) / 2;
    if (v >= mid) { ch = (ch << 1) | 1; r[0] = mid; } else { ch <<= 1; r[1] = mid; }
    even = !even;
    if (++bit === 5) { out += B32[ch]; bit = 0; ch = 0; }
  }
  return out;
}
const NYC = geohash(40.7306, -73.9352); // the middle of the five boroughs

const SEG = { Music: 'Music', Sports: 'Sports', 'Arts & Theatre': 'Arts', Film: 'Arts', Miscellaneous: 'Nightlife' };
function category(e) {
  const cl = (e.classifications || [])[0] || {};
  const seg = cl.segment?.name, genre = cl.genre?.name || '';
  if (/comedy/i.test(genre)) return 'Comedy';
  if (/family|children/i.test(genre) || cl.family) return 'Family';
  if (/food|drink/i.test(genre)) return 'Food & drink';
  return SEG[seg] || 'Nightlife';
}
const CITY = { 'New York': 'Manhattan', Manhattan: 'Manhattan', Brooklyn: 'Brooklyn', Bronx: 'Bronx', 'Staten Island': 'Staten Island' };

export async function fetchTicketmaster({ days = 8, key = process.env.TICKETMASTER_API_KEY } = {}) {
  if (!key) { console.warn('Ticketmaster: no TICKETMASTER_API_KEY set, skipping.'); return []; }
  const out = [];
  const today = new Date(); today.setUTCHours(0, 0, 0, 0);
  for (let d = 0; d < days; d++) {
    // NYC is UTC-5 in winter, UTC-4 in summer; a day window from 04:00Z to 04:00Z+1 covers both well enough.
    const from = new Date(today.getTime() + d * 864e5 + 4 * 36e5), to = new Date(from.getTime() + 864e5 - 1000);
    for (let page = 0; page < 5; page++) {
      const q = new URLSearchParams({
        apikey: key, geoPoint: NYC, radius: '20', unit: 'miles', size: '200', page: String(page),
        startDateTime: from.toISOString().slice(0, 19) + 'Z', endDateTime: to.toISOString().slice(0, 19) + 'Z',
        sort: 'date,asc', countryCode: 'US'
      });
      const res = await fetch(`${BASE}?${q}`);
      if (res.status === 429) { await sleep(2000); page--; continue; }
      if (!res.ok) throw new Error(`Ticketmaster: HTTP ${res.status} ${await res.text()}`);
      const j = await res.json();
      for (const e of j._embedded?.events || []) {
        if (['cancelled', 'canceled', 'postponed'].includes(e.dates?.status?.code)) continue;
        const v = e._embedded?.venues?.[0] || {};
        const lat = +v.location?.latitude, lng = +v.location?.longitude;
        if (!lat || !lng) continue;
        const pr = (e.priceRanges || []).find(r => r.currency === 'USD') || null;
        const c = category(e);
        const p = pr ? Math.round(pr.min * 100) / 100 : null;
        const borough = CITY[v.city?.name] || (v.state?.stateCode === 'NY' ? boroughFromPoint(lat, lng) : null);
        const text = clean([e.info, e.pleaseNote].filter(Boolean).join(' '));
        out.push({
          id: 'tm-' + e.id,
          src: 'Ticketmaster',
          t: clean(e.name),
          v: clean(v.name || ''),
          borough: borough || v.city?.name || '',
          c,
          start: `${e.dates.start.localDate}T${(e.dates.start.localTime || '19:00:00').slice(0, 5)}`,
          end: '',
          lat: +lat.toFixed(5), lng: +lng.toFixed(5),
          p, f: estimateFees(p, 'ticketmaster'), m: minimumFor(text, c), k: parkingFor(borough),
          note: p == null ? 'Price not listed yet' : 'Lowest price listed when we checked; fees estimated',
          est: true,
          url: e.url || '',
          desc: text.length > 320 ? text.slice(0, 317).replace(/\s\S*$/, '') + '…' : text
        });
      }
      const pages = j.page?.totalPages || 0;
      await sleep(600);
      if (page + 1 >= pages || (page + 1) * 200 >= 1000) break;
    }
  }
  return out;
}
