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
  [/Art|Dance|Crafts/i, 'Arts'],
  [/Sports|Games/i, 'Sports']
];
const category = s => (MAP.find(([re]) => re.test(s || '')) || [, 'Outdoors'])[1];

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
    const c = category(r.categories);
    const price = parsePrice(desc, { defaultFree: true });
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
      desc: desc.length > 320 ? desc.slice(0, 317).replace(/\s\S*$/, '') + '…' : desc
    });
  }
  return out;
}
