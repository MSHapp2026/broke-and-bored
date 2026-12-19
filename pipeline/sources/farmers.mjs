// NYC farmers markets (NYC Open Data dataset 8vwk-6iz2). Free, no key needed.
// The dataset lists each market's weekdays and hours, so we turn every market that is open
// right now into one event per day it runs over the next week.
import { clean, parkingFor } from '../lib/cost.mjs';

const URL = 'https://data.cityofnewyork.us/resource/8vwk-6iz2.json?$limit=5000';

// "8 a.m. - 4p.m." -> ["08:00", "16:00"]
export function parseHours(s) {
  const t = String(s || '').toLowerCase().replace(/noon/g, '12 p.m.');
  const m = [...t.matchAll(/(\d{1,2})(?::(\d{2}))?\s*(a\.?\s*m\.?|p\.?\s*m\.?)?/g)].filter(x => +x[1] <= 12);
  if (m.length < 2) return null;
  const conv = (x, fallback) => {
    let h = +x[1]; const ap = x[3] ? x[3][0] : fallback;
    if (ap === 'p' && h < 12) h += 12; if (ap === 'a' && h === 12) h = 0;
    return `${String(h).padStart(2, '0')}:${x[2] || '00'}`;
  };
  const endAp = m[1][3] ? m[1][3][0] : 'p';
  const start = conv(m[0], m[0][3] ? m[0][3][0] : (+m[0][1] >= 7 && +m[0][1] <= 11 ? 'a' : endAp));
  const end = conv(m[1], endAp);
  return start < end ? [start, end] : null;
}

// Weekday numbers named in a string ("Wednesday & Saturday" -> [3, 6]).
// Whole words only, so "of each month" isn't read as Monday. "Tusday" appears in the data.
const DAY_RE = [/\bsun/i, /\bmon(?:day|\b)/i, /\btue|\btus/i, /\bwed/i, /\bthu/i, /\bfri/i, /\bsat/i];
const DAY_NAME = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const ORD = ['', '1st', '2nd', '3rd', '4th', '5th'];
// Markets are assumed closed on these dates (MM-DD), since the data has no holiday hours.
const HOLIDAYS = ['12-25', '01-01'];
const list = a => a.length < 3 ? a.join(' and ') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1);
const clock = hm => { let h = +hm.slice(0, 2); const m = hm.slice(3), ap = h < 12 ? 'a.m.' : 'p.m.'; h = h % 12 || 12; return m === '00' ? `${h} ${ap}` : `${h}:${m} ${ap}`; };
// "Saturdays", "Tuesdays and Saturdays", or "the 1st and 3rd Friday of each month".
export function whenText(days, nth) {
  if (nth.length) return `the ${list(nth.map(n => ORD[n]))} ${list(days.map(d => DAY_NAME[d]))} of each month`;
  return list(days.map(d => DAY_NAME[d] + 's'));
}
export const weekdays = s => DAY_RE.map((re, i) => (re.test(s || '') ? i : -1)).filter(i => i >= 0);
// "Friday (1st and 3rd of each month)" -> [1, 3]; empty means every week.
export const nthWeeks = s => [...String(s || '').matchAll(/\b([1-5])(?:st|nd|rd|th)\b/g)].map(m => +m[1]);

// Is the market open in this month? Year-round markets always are; seasonal ones only if they
// say "Yes" to year-round. Seasonal markets have no end date in the data, so they are left out.
const yearRound = r => /^yes/i.test(String(r.open_year_round || '').trim());

export async function fetchFarmers({ days = 8 } = {}) {
  const res = await fetch(URL);
  if (!res.ok) throw new Error(`Farmers markets: HTTP ${res.status}`);
  const rows = await res.json();
  const latest = Math.max(...rows.map(r => +r.year || 0));
  const nyToday = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());
  const base = new Date(nyToday + 'T00:00:00Z');
  const out = [];
  for (const r of rows) {
    if (+r.year !== latest || !yearRound(r) || !r.latitude || !r.longitude) continue;
    // "Yes (Wednesday only)" means only that day runs in winter.
    const winterDays = weekdays(String(r.open_year_round).match(/\(([^)]*)\)/)?.[1] || '');
    const runDays = winterDays.length ? winterDays : weekdays(r.daysoperation);
    const hours = parseHours(r.hoursoperations);
    if (!runDays.length || !hours) continue;
    const name = clean(r.marketname);
    const borough = clean(r.borough);
    const nth = nthWeeks(r.daysoperation);
    for (let d = 0; d < days; d++) {
      const day = new Date(base.getTime() + d * 864e5);
      if (!runDays.includes(day.getUTCDay())) continue;
      if (nth.length && !nth.includes(Math.ceil(day.getUTCDate() / 7))) continue;
      const date = day.toISOString().slice(0, 10);
      if (HOLIDAYS.includes(date.slice(5))) continue;
      out.push({
        id: `fm-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${date}`,
        src: 'NYC Farmers Markets',
        t: name,
        v: clean(r.streetaddress),
        borough,
        c: 'Food & drink',
        start: `${date}T${hours[0]}`,
        end: `${date}T${hours[1]}`,
        lat: +(+r.latitude).toFixed(5), lng: +(+r.longitude).toFixed(5),
        p: 0, f: 0, m: 0, k: parkingFor(borough),
        note: ['Free to browse', /^yes/i.test(r.accepts_ebt || '') ? 'Accepts SNAP/EBT' : ''].filter(Boolean).join(' · '),
        est: false,
        url: '',
        desc: `Farmers market, open year-round on ${whenText(runDays, nth)}, ${clock(hours[0])} to ${clock(hours[1])} Walking around is free; bring money if you want to buy food from the vendors.`
      });
    }
  }
  return out;
}
