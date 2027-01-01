// Austin-area farmers markets. Austin has no open dataset of markets, so this is a short list checked by
// hand on each organizer's own website. Re-check it every few months: markets move and change hours.
// Locations come from each market's address (US Census geocoder) at build time.
// The fields are described in ../../lib/markets.mjs.
import { marketEvents } from '../../lib/markets.mjs';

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

export async function austinMarkets({ locate, ...opts }) {
  const placed = [];
  for (const m of MARKETS) {
    const where = locate ? await locate(`${m.address}, TX ${m.zip}`, m.zip) : null;
    placed.push(where && !where.approx ? { ...m, at: [where.lat, where.lng] } : m);
  }
  return marketEvents(placed, { ...opts, src: 'Austin Farmers Markets', idPrefix: 'atx', town: 'Austin' });
}
