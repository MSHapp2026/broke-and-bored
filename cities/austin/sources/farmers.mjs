// Austin-area farmers markets. Austin has no open dataset of markets, so this is a short list checked by
// hand on each organizer's own website. Re-check it every few months: markets move and change hours.
// Locations are the center of the market's zip code (approximate), until we add exact coordinates.
import { whenText } from '../../../pipeline/sources/farmers.mjs';

export const MARKETS = [
  {
    name: "Texas Farmers' Market at Mueller", days: [0], hours: ['10:00', '14:00'],
    address: '2006 Philomena St', zip: '78723', url: 'https://texasfarmersmarket.org/mueller',
    checked: '2026-12-31', source: 'texasfarmersmarket.org: "Sunday from 10am-2pm, rain or shine ... year round"'
  },
  {
    name: "Texas Farmers' Market at Bell", days: [6], hours: ['09:00', '13:00'],
    address: '200 S Bell Blvd, Cedar Park', zip: '78613', url: 'https://texasfarmersmarket.org/',
    checked: '2026-12-31', source: 'texasfarmersmarket.org home page: "TFM AT BELL Saturdays 9am-1pm"'
  },
  {
    name: "SFC Farmers' Market at Sunset Valley", days: [6], hours: ['09:00', '13:00'],
    address: 'Toney Burger Center, 3200 Jones Rd', zip: '78745', url: 'https://sustainablefoodcenter.org/farmers-markets-support/sfc-farmers-markets/',
    checked: '2026-12-31', source: 'sustainablefoodcenter.org: "Saturdays, 9 AM – 1 PM ... Free parking"', freeParking: true
  }
];

// Assumed closed on these dates (MM-DD), since the organizers don't list holiday hours.
const HOLIDAYS = ['12-25', '01-01'];
const clock = t => { let [h, m] = t.split(':').map(Number); const ap = h < 12 ? 'a.m.' : 'p.m.'; h = h % 12 || 12; return m ? `${h}:${String(m).padStart(2, '0')} ${ap}` : `${h} ${ap}`; };

export function marketEvents({ from, days = 8, zips, areas = {} }) {
  const base = new Date(from + 'T00:00:00Z'), out = [];
  for (const mk of MARKETS) {
    const where = zips[mk.zip];
    if (!where) continue;
    for (let d = 0; d < days; d++) {
      const day = new Date(base.getTime() + d * 864e5);
      if (!mk.days.includes(day.getUTCDay())) continue;
      const date = day.toISOString().slice(0, 10);
      if (HOLIDAYS.includes(date.slice(5))) continue;
      out.push({
        id: `atx-fm-${mk.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${date}`,
        src: 'Austin Farmers Markets',
        t: mk.name,
        v: mk.address,
        borough: areas[mk.zip] || 'Austin',
        zip: mk.zip,
        c: 'Food & drink',
        start: `${date}T${mk.hours[0]}`,
        end: `${date}T${mk.hours[1]}`,
        lat: where[0], lng: where[1],
        p: 0, f: 0, m: 0, k: 0,
        note: ['Free to browse', 'Accepts SNAP', mk.freeParking ? 'Free parking' : '', 'Location approximate'].filter(Boolean).join(' · '),
        est: false,
        url: mk.url,
        desc: `Farmers market, open year-round on ${whenText(mk.days, [])}, ${clock(mk.hours[0])} to ${clock(mk.hours[1])}. Walking around is free; bring money if you want to buy food from the vendors.`
      });
    }
  }
  return out;
}
