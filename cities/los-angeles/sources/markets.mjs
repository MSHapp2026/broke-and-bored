// Certified farmers markets in LA County, from the county's own directory: the Agricultural Commissioner
// certifies every market and lists each one's address and hours at locator.lacounty.gov/acwm. It's read
// fresh on each build (about 160 pages, one at a time), so there's no hand-made list to go stale.
//
// The county writes hours in several ways, all handled here:
//   "Saturday, Year Round, 10:00 am - 3:00 pm"            weekly, all year
//   "Thursday, Apr - Oct, 5:00 pm -9:00 pm"               seasonal
//   "Tuesday, Sep-Dec, Jan-May, 10:00 am - 2:00 pm"       campus markets, off in summer
//   "4th Sunday, Year Round, 10:00 am - 2:00 pm"          monthly
//   "Saturday, ..., 9:00 am - 2:00 pm Tuesday, ..., 3:00 pm - 8:00 pm"   two days a week
//   "Saturday, Year Rpund, ..." (typo) and "9:00 am - 1:00 am" (an end before the start: dropped).
import { marketEvents } from '../../lib/markets.mjs';
import { decode } from '../../lib/text.mjs';
import { get, sleep } from '../../lib/http.mjs';
import { clean } from '../../../pipeline/lib/cost.mjs';
import { parseHours } from '../../../pipeline/sources/farmers.mjs';
import { timesOf } from './culture.mjs';

const BASE = 'https://locator.lacounty.gov';
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const text = html => clean(decode(String(html || '').replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, ' ')));

// "Aug-Dec Jan-Apr" -> [8, 9, 10, 11, 12, 1, 2, 3, 4]; "Year Round" (or a typo of it) -> null.
export function monthsOf(s) {
  if (/year\s*r/i.test(s)) return null;
  const out = new Set();
  for (const m of String(s).toLowerCase().matchAll(/([a-z]{3})[a-z]*\.?\s*(?:-|–|to)\s*([a-z]{3})[a-z]*/g)) {
    let a = MON.indexOf(m[1]), b = MON.indexOf(m[2]);
    if (a < 0 || b < 0) continue;
    for (let i = a; ; i = (i + 1) % 12) { out.add(i + 1); if (i === b) break; }
  }
  return out.size ? [...out].sort((x, y) => x - y) : null;
}

// The county's "Hours" text -> one schedule per market day: { days, weeks, months, hours }.
export function schedulesOf(hours) {
  const s = clean(hours);
  const starts = [...s.matchAll(/(?:\b([1-5])(?:st|nd|rd|th)\s+)?\b(sunday|monday|tuesday|wednesday|thursday|friday|saturday)s?\b/gi)];
  return starts.map((m, i) => {
    const part = s.slice(m.index + m[0].length, i + 1 < starts.length ? starts[i + 1].index : s.length);
    const time = part.match(/\d{1,2}(?::\d\d)?\s*[ap]\.?\s*m\.?\s*(?:-|–|to)\s*\d{1,2}(?::\d\d)?\s*[ap]\.?\s*m\.?/i)?.[0] || '';
    const hrs = parseHours(time) || timesOf(time);  // an impossible end ("9 am - 1 am") keeps only the start
    return hrs && { days: [DAYS.indexOf(m[2].toLowerCase())], weeks: m[1] ? [+m[1]] : [], months: monthsOf(part.replace(time, '')), hours: hrs };
  }).filter(Boolean);
}

// "Harbor City Certified Farmers' Market Kaiser" -> "Harbor City Farmers' Market Kaiser"; "Alhambra" -> "Alhambra Farmers' Market".
export function marketName(s) {
  let n = clean(decode(s)).replace(/\(new\)/i, '').replace(/\bcertified farmers'? market\b/i, "Farmers' Market").replace(/\bCFM\b/, "Farmers' Market").replace(/\s+/g, ' ').trim();
  if (!/market/i.test(n)) n += " Farmers' Market";
  return n;
}

// One county page -> { name, address, zip, website, hours }. (The town comes from the zip code: the county's
// address text runs street and town together, e.g. "6th St and Mesa San Pedro".)
export function parseMarket(html) {
  const title = (html.match(/<title>([\s\S]*?)<\/title>/) || [])[1];
  const body = text(html.slice(html.indexOf('Address:')));
  const address = (body.match(/Address:\s*(.*?)\s*(?:Website:|Hours:|Phone:|Visit Website|Directions)/) || [])[1] || '';
  const hours = (body.match(/Hours:\s*(.*?)\s*(?:Visit Website|Directions|See an issue|$)/) || [])[1] || '';
  const website = (body.match(/Website:\s*(\S+)/) || [])[1] || '';
  const zip = (address.match(/\b(9\d{4})\s*$/) || [])[1] || '';
  return title && address ? { name: marketName(title), address, zip, website: /^https?:/.test(website) ? website : '', hours } : null;
}

export const marketLinks = html => [...new Set([...String(html).matchAll(/href="(\/acwm\/Location\/\d+\/[^"]*)"/g)].map(m => m[1]))];

// The county's list -> market schedules in the shared format (../../lib/markets.mjs), located exactly.
export async function fetchCountyMarkets({ locate, fetchImpl = fetch, pause = 300 }) {
  const links = [];
  for (let page = 1; page <= 30; page++) {
    const found = marketLinks(await get(`${BASE}/acwm/Search?cat=186&find=Farmers+Markets&page=${page}`, { fetchImpl }));
    if (!found.length) break;
    links.push(...found);
    await sleep(pause);
  }
  const markets = [];
  for (const path of [...new Set(links)]) {
    await sleep(pause);
    const m = parseMarket(await get(BASE + path, { fetchImpl }));
    if (!m) continue;
    const where = await locate(m.address.replace(/\s+CA\s+/, ', CA '), m.zip);
    if (!where) continue; // outside the LA area, or no address we can place
    schedulesOf(m.hours).forEach((s, i) => markets.push({
      id: `${path.split('/')[3]}-${i}`,
      name: m.name, address: m.address, zip: where.zip || m.zip,
      at: where.approx ? undefined : [where.lat, where.lng],
      url: m.website || BASE + path, snap: false, ...s,
      checked: 'live', source: `${BASE}${path}: "${m.hours}"`
    }));
  }
  return markets;
}

export async function laMarkets({ from, days, zips, areas, locate }) {
  const list = await fetchCountyMarkets({ locate });
  return marketEvents(list, { from, days, zips, areas, src: 'LA County Farmers Markets', idPrefix: 'lac', town: 'Los Angeles' });
}
