// NYC Parks public events for the next 14 days (NYC Open Data dataset w3wp-dpdi). Free, no key needed.
import { clean, parsePrice, boroughFromParkId, boroughFromPoint, parkingFor, minimumFor } from '../lib/cost.mjs';

const URL = 'https://data.cityofnewyork.us/resource/w3wp-dpdi.json?$limit=5000';

// First match wins, so the most telling tags come first.
const MAP = [
  [/Best for Kids|Kids Week|Family/i, 'Family'],
  [/Festival|Winter Holidays|Concert|Music|Film|Theater|Performance/i, 'Arts'],
  [/Fitness|Exercise|Yoga|Running|Dance Classes|Strength|Swimming|Ice Skating|Shape Up/i, 'Fitness'],
  [/Nature|Hiking|Birding|Wildlife|Walking|Waterfront|Gardening|Volunteer|It's My Park/i, 'Outdoors'],
  [/Tours|History|Education|Workshop|STEM|Urban Park Rangers|Seniors/i, 'Learning'],
  [/\bArts?\b|Dance|Crafts/i, 'Arts'], // whole word: "start" and "party" aren't art
  [/Sports|Games/i, 'Sports']
];
const find = s => (MAP.find(([re]) => re.test(s || '')) || [])[1];
// Use the listing's own tags. When it has none, read the title, then the start of the description
// (only the start: a passing "family room" further down shouldn't make a play a family event).
export const category = (tags, title = '', desc = '') => find(tags) || (!tags && (find(title) || find(desc.slice(0, 300)))) || 'Outdoors';

// Some events list their price on only one of their dates ("Tickets $35" on one performance, nothing
// on the rest). Give every date of the same event at the same place the price that was found,
// instead of calling the others free.
export function sharePrices(list) {
  const key = e => `${e.t.toLowerCase()}|${e.v.toLowerCase()}`;
  const known = new Map();
  for (const e of list) if (!e._guess && e.p > 0 && !known.has(key(e))) known.set(key(e), e.p);
  for (const e of list) {
    if (e._guess && known.has(key(e))) {
      e.p = known.get(key(e));
      e.note = ['Price from another date of this event', e.note].filter(Boolean).join(' · ');
      e.est = true;
    } else if (e._guess) e.af = 1; // assumed free: no price was found anywhere
    delete e._guess;
  }
  return list;
}

export async function fetchNycParks() {
  const res = await fetch(URL);
  if (!res.ok) throw new Error(`NYC Parks: HTTP ${res.status}`);
  const rows = await res.json();
  const out = [];
  for (const r of rows) {
    if (/^\s*cancel/i.test(r.title) || !r.coordinates) continue;
    if (/Virtual\/Online/i.test(r.categories || '')) continue;
    const [lat, lng] = r.coordinates.split(',').map(Number);
    if (!lat || !lng) continue;
    const desc = clean(r.description);
    const start = r.starttime.slice(0, 16), end = (r.endtime || '').slice(0, 16);
    const c = category(r.categories, r.title, desc);
    // Most Parks events are free and many don't say so. Only call it free if no other date of the
    // same event lists a price (see sharePrices).
    const found = parsePrice(desc);
    const guess = found.p == null;
    const price = guess ? { p: 0, note: '', est: false } : found;
    const borough = boroughFromParkId(r.parkids) || boroughFromPoint(lat, lng);
    out.push({
      id: 'nycp-' + r.guid,
      src: 'NYC Parks',
      t: clean(r.title),
      v: clean(r.location || r.parknames || 'NYC park'),
      borough,
      c,
      start,
      end: end > start ? end : '', // a few listings end "before" they start (a typo in the source); drop that end time
      lat: +lat.toFixed(5), lng: +lng.toFixed(5),
      p: price.p, f: 0, m: minimumFor(desc, c), k: parkingFor(borough),
      note: [price.note, r.registration_url ? 'Registration required' : ''].filter(Boolean).join(' · '),
      est: price.est,
      url: (r.registration_url && r.registration_url.url) || (r.link && r.link.url) || '',
      desc: desc.length > 320 ? desc.slice(0, 317).replace(/\s\S*$/, '') + '…' : desc,
      _guess: guess
    });
  }
  return sharePrices(out);
}
