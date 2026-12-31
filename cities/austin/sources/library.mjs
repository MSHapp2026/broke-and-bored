// Austin Public Library events: the library's official RSS feed of upcoming events at every branch
// (listed on the City of Austin open data portal as "Austin Public Library Upcoming Events", 44yy-i6uq).
// Branch locations come from "Austin Public Library Locations" (tc36-hn4j). Library events are free.
import { clean, minimumFor } from '../../../pipeline/lib/cost.mjs';
import { localStamp, needsSignup } from '../city.mjs';

const FEED = 'https://library.austintexas.gov/events-feed.xml';
const BRANCHES = 'https://data.austintexas.gov/resource/tc36-hn4j.json?$limit=100';

const decode = s => String(s || '')
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&amp;/g, '&');
const tag = (item, name) => decode((item.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`)) || [])[1]).trim();

// "John Gillum Branch (North Village)" and "John Gillum Branch" are the same place.
export const branchKey = s => String(s || '').toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();

// The feed's URL path names the program type: /event/youth-programs-workshops/..., /event/book-clubs/...
export function category(link, title = '', desc = '') {
  const s = `${link} ${title} ${desc.slice(0, 200)}`.toLowerCase();
  // Whole words only: "start" is not "art", "using" is not "sing", "participants" is not "art".
  if (/\b(youth|kids?|children|child|teens?|tweens?|family|families|storytimes?|story time|babies|baby|toddlers?|lego)\b|youth-programs/.test(s)) return 'Family';
  if (/\b(concerts?|music|musical|sing|singing|sing-?alongs?|jazz|guitar|ukulele|choir)\b/.test(s)) return 'Music';
  if (/\b(yoga|fitness|exercise|tai chi|zumba|walks?|walking)\b/.test(s)) return 'Fitness';
  if (/\b(films?|movies?|arts?|artists?|crafts?|crafty|sewing|knitting|crochet|book clubs?|poetry|writing|writers?|authors?)\b/.test(s)) return 'Arts';
  return 'Learning';
}

// Turns one feed item into our event shape, or null if it can't be shown.
export function toEvent(item, branches) {
  const title = clean(tag(item, 'title'));
  if (!title || /^(cancel+ed|postponed|rescheduled)\b/i.test(title)) return null;
  const link = tag(item, 'link').replace(/^http:/, 'https:');
  const raw = clean(tag(item, 'description'));
  const m = raw.match(/^(.+?) - ([\s\S]*)$/);
  const place = m ? m[1].trim() : '', desc = m ? m[2].trim() : raw;
  const b = branches.get(branchKey(place));
  if (!b) return null; // online events, the mobile library and unknown places have no spot on the map
  const when = new Date(tag(item, 'pubDate'));
  if (isNaN(when)) return null;
  const c = category(link, title, desc);
  const id = (link.match(/-(\d+)\/?$/) || [])[1] || link;
  return {
    id: 'apl-' + id,
    src: 'Austin Public Library',
    t: title,
    v: b.name,
    borough: 'Austin',
    zip: b.zip,
    c,
    start: localStamp(when),
    end: '',
    lat: b.lat, lng: b.lng,
    p: 0, f: 0, m: minimumFor(desc, c), k: 0,
    note: ['Free', needsSignup(desc) ? 'Registration may be required' : ''].filter(Boolean).join(' · '),
    est: false,
    url: link,
    desc: desc.length > 320 ? desc.slice(0, 317).replace(/\s\S*$/, '') + '…' : desc
  };
}

export async function loadBranches(fetchImpl = fetch) {
  const res = await fetchImpl(BRANCHES);
  if (!res.ok) throw new Error(`Library locations: HTTP ${res.status}`);
  const map = new Map();
  for (const r of await res.json()) {
    const lat = +r.address?.latitude, lng = +r.address?.longitude;
    if (!lat || !lng) continue;
    let zip = '';
    try { zip = JSON.parse(r.address.human_address || '{}').zip || ''; } catch {}
    map.set(branchKey(r.name), { name: clean(r.name), lat: +lat.toFixed(5), lng: +lng.toFixed(5), zip });
  }
  return map;
}

export async function fetchLibrary({ fetchImpl = fetch } = {}) {
  const branches = await loadBranches(fetchImpl);
  // The feed is cached by the library's servers for days at a time; ask for a fresh copy.
  const res = await fetchImpl(`${FEED}?fresh=${Date.now()}`, { headers: { 'Cache-Control': 'no-cache' } });
  if (!res.ok) throw new Error(`Austin Public Library: HTTP ${res.status}`);
  const xml = await res.text();
  const out = [];
  for (const item of xml.match(/<item>[\s\S]*?<\/item>/g) || []) { const e = toEvent(item, branches); if (e) out.push(e); }
  return out;
}
