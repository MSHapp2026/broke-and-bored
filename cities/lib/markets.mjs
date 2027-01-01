// Farmers markets from a short hand-checked list (cities without an open dataset of markets).
// Each market records where its days and hours came from and when they were checked, so the list can
// be re-checked: markets move and change hours. Re-check every few months.
//
// A market: { name, days: [0-6, Sunday is 0], hours: ['09:00', '13:00'], address, zip, at?: [lat, lng],
//   url, checked: 'YYYY-MM-DD', source: 'site: "quoted wording"', freeParking?, snap? (default true),
//   months?: [1-12] for seasonal markets (left out = year-round), weeks?: [1-5] for "2nd Saturday" markets }
// `town` (optional) overrides the zip code's town name. `at` is the market's own location; without it the zip code's center is used and marked approximate.
import { whenText } from '../../pipeline/sources/farmers.mjs';
import { addDays } from '../../pipeline/lib/time.mjs';

// Assumed closed on these dates (MM-DD), since organizers rarely list holiday hours.
export const HOLIDAYS = ['12-25', '01-01'];

const clock = t => { let [h, m] = t.split(':').map(Number); const ap = h < 12 ? 'a.m.' : 'p.m.'; h = h % 12 || 12; return m ? `${h}:${String(m).padStart(2, '0')} ${ap}` : `${h} ${ap}`; };
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function marketEvents(markets, { from, days = 8, zips, areas = {}, src, idPrefix, town }) {
  const out = [];
  for (const mk of markets) {
    const where = mk.at || zips[mk.zip];
    if (!where) continue;
    for (let d = 0; d < days; d++) {
      const date = addDays(from, d);
      if (!mk.days.includes(new Date(date + 'T12:00:00Z').getUTCDay()) || HOLIDAYS.includes(date.slice(5))) continue;
      if (mk.months && !mk.months.includes(+date.slice(5, 7))) continue;
      if (mk.weeks?.length && !mk.weeks.includes(Math.ceil(+date.slice(8, 10) / 7))) continue;
      out.push({
        id: `${idPrefix}-fm-${slug(mk.id || mk.name)}-${date}`,
        src,
        t: mk.name,
        v: mk.address,
        borough: mk.town || areas[mk.zip] || town,
        zip: mk.zip,
        c: 'Food & drink',
        start: `${date}T${mk.hours[0]}`,
        end: mk.hours[1] ? `${date}T${mk.hours[1]}` : '',
        lat: where[0], lng: where[1],
        p: 0, f: 0, m: 0, k: 0,
        note: ['Free to browse', mk.snap === false ? '' : 'Accepts SNAP', mk.freeParking ? 'Free parking' : '', mk.at ? '' : 'Location approximate'].filter(Boolean).join(' · '),
        est: false,
        url: mk.url,
        desc: `Farmers market, open ${mk.months ? 'in season' : 'year-round'} on ${whenText(mk.days, mk.weeks || [])}, ${mk.hours[1] ? `${clock(mk.hours[0])} to ${clock(mk.hours[1])}` : `from ${clock(mk.hours[0])}`}`.replace(/\.?$/, '.') + ` Walking around is free; bring money if you want to buy food from the vendors.`
      });
    }
  }
  return out;
}
