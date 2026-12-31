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

// The price to show. The docs describe priceRanges as {type, currency, min, max} with type "standard";
// a range whose type says it includes fees gets no fee estimate on top. "offsale" means tickets can't be
// bought right now, so no price is shown (and a seller that can sell them wins the duplicate check).
export function price(e) {
  if (e.dates?.status?.code === 'offsale') return { p: null, f: 0, note: 'Not on sale right now' };
  const usd = (e.priceRanges || []).filter(r => r.currency === 'USD' && r.min > 0);
  if (!usd.length) return { p: null, f: 0, note: 'Price not listed yet' };
  const best = usd.reduce((a, b) => b.min < a.min ? b : a);
  const p = Math.round(best.min * 100) / 100;
  if (/includ\w* fee/i.test(best.type || '')) return { p, f: 0, fx: 1, note: 'Lowest price listed when we checked, fees included' };
  return { p, f: estimateFees(p, 'ticketmaster'), note: 'Lowest price listed when we checked; fees estimated' };
}

// Turns one Ticketmaster event into our event shape, or null if it can't be shown.
export function toEvent(e) {
  const st = e?.dates?.start || {};
  if (!st.localDate || st.dateTBA || st.dateTBD) return null;
  if (['cancelled', 'canceled', 'postponed'].includes(e.dates?.status?.code)) return null;
  const v = e._embedded?.venues?.[0] || {};
  const lat = +v.location?.latitude, lng = +v.location?.longitude;
  if (!lat || !lng) return null;
  const c = category(e), pr = price(e);
  const borough = CITY[v.city?.name] || (v.state?.stateCode === 'NY' ? boroughFromPoint(lat, lng) : null);
  const text = clean([e.info, e.pleaseNote].filter(Boolean).join(' '));
  const tba = !st.localTime || st.timeTBA || st.noSpecificTime;
  return {
    id: 'tm-' + e.id,
    src: 'Ticketmaster',
    t: clean(e.name),
    v: clean(v.name || ''),
    borough: borough || v.city?.name || '',
    c,
    start: `${st.localDate}T${tba ? '19:00' : st.localTime.slice(0, 5)}`,
    ...(tba ? { tba: 1 } : {}),
    end: '',
    lat: +lat.toFixed(5), lng: +lng.toFixed(5),
    p: pr.p, f: pr.f, ...(pr.fx ? { fx: 1 } : {}), m: minimumFor(text, c), k: parkingFor(borough),
    note: pr.note,
    est: true,
    url: e.url || '',
    desc: text.length > 320 ? text.slice(0, 317).replace(/\s\S*$/, '') + '…' : text
  };
}

// The UTC moment a local day starts in a time zone ("2027-01-01" in America/Chicago is 06:00Z), daylight saving included.
export function dayStartUTC(day, timeZone) {
  const asUTC = Date.parse(day + 'T00:00:00Z');
  const offset = t => {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
      .formatToParts(new Date(t)).map(x => [x.type, x.value]));
    return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - t;
  };
  let t = asUTC - offset(asUTC);
  t = asUTC - offset(t); // second pass for days when the clocks change
  return new Date(t);
}
const localDay = (d, timeZone) => new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);

// center/radius/timeZone default to NYC; other cities pass their own.
export async function fetchTicketmaster({ days = 8, key = process.env.TICKETMASTER_API_KEY, center = [40.7306, -73.9352], radius = 20, timeZone = 'America/New_York' } = {}) {
  if (!key) { console.warn('Ticketmaster: no TICKETMASTER_API_KEY set, skipping.'); return []; }
  const out = [];
  const today = localDay(new Date(), timeZone);
  for (let d = 0; d < days; d++) {
    // One local day at a time, midnight to midnight in the city's own time (winter and summer).
    const day = new Date(Date.parse(today + 'T12:00:00Z') + d * 864e5).toISOString().slice(0, 10);
    const from = dayStartUTC(day, timeZone), to = new Date(from.getTime() + 864e5 - 1000);
    for (let page = 0; page < 5; page++) {
      const q = new URLSearchParams({
        apikey: key, geoPoint: geohash(center[0], center[1]), radius: String(radius), unit: 'miles', size: '200', page: String(page),
        startDateTime: from.toISOString().slice(0, 19) + 'Z', endDateTime: to.toISOString().slice(0, 19) + 'Z',
        sort: 'date,asc', countryCode: 'US'
      });
      const res = await fetch(`${BASE}?${q}`);
      if (res.status === 429) { await sleep(2000); page--; continue; }
      if (!res.ok) throw new Error(`Ticketmaster: HTTP ${res.status} ${await res.text()}`);
      const j = await res.json();
      for (const e of j._embedded?.events || []) { const ev = toEvent(e); if (ev) out.push(ev); }
      const pages = j.page?.totalPages || 0;
      await sleep(600);
      if (page + 1 >= pages || (page + 1) * 200 >= 1000) break;
    }
  }
  return out;
}
