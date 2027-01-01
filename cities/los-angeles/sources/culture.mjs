// City of Los Angeles Department of Cultural Affairs (DCA) events: culture.lacity.gov. The DCA lists its
// own centers' programs and many partner events (museums, theaters, festivals). There is no feed: the
// site map lists every event page, and each page has a date, time, cost and venue. The site's crawler
// rules allow these pages; we read them one at a time with a pause.
//
// Rules from what we found on the pages:
//  - Time of day comes from the page's "Time" field, which is what people read. The schedule list
//    sometimes shows a.m. for a p.m. event (a 2 p.m. class listed at 2:00 AM).
//  - Only dates the schedule actually lists are used. A run "October through May" that lists only its
//    last date shows only that date; nothing is guessed.
//  - The price comes from the "Cost" field only. "Buy tickets here" or "Learn more" isn't a price, so
//    those events are left out rather than shown as free. "$0 – $7" shows as $7.
//  - Venues outside the LA area (the DCA lists some in Riverside) are left out.
import { clean, parsePrice, minimumFor } from '../../../pipeline/lib/cost.mjs';
import { parseHours as rangeOf } from '../../../pipeline/sources/farmers.mjs';
import { needsSignup, categorize, priceText, shorten, decode, ONGOING_DAYS } from '../../lib/text.mjs';
import { get, sleep } from '../../lib/http.mjs';

const BASE = 'https://culture.lacity.gov';
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const text = html => clean(decode(String(html || '').replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, ' ')));
const block = (html, cls) => { const i = html.indexOf(`class="${cls}`); if (i < 0) return ''; const rest = html.slice(i); return rest.slice(rest.indexOf('>') + 1); };
const span = (html, cls) => text((html.match(new RegExp(`<span class="${cls}">([\\s\\S]*?)</span>`)) || [])[1]);

// The event pages listed in the site map.
export const eventLinks = sitemap => [...new Set([...String(sitemap).matchAll(/<loc>(https:\/\/culture\.lacity\.gov\/event\/[^<]+)<\/loc>/g)].map(m => m[1]))];

// "7:00 pm", "9:00 am - 11:00 am", "12:00 pm - 5:00pm" -> ['19:00', ''] / ['09:00', '11:00'].
export function timesOf(s) {
  const r = rangeOf(s);
  if (r) return r;
  const m = String(s || '').toLowerCase().match(/(\d{1,2})(?::(\d{2}))?\s*(a|p)\.?\s*m/);
  if (!m) return null;
  let h = +m[1] % 12; if (m[3] === 'p') h += 12;
  return [`${String(h).padStart(2, '0')}:${m[2] || '00'}`, ''];
}

// One event page -> its fields, or null when it isn't an event page.
export function parsePage(html) {
  const title = text((html.match(/<h1 class="event__title">([\s\S]*?)<\/h1>/) || [])[1]);
  if (!title) return null;
  const labelled = label => {
    for (const m of html.matchAll(/<h2 class="event__meta-label">([^<]*)<\/h2>([\s\S]*?)<\/div>/g)) if (text(m[1]).toLowerCase() === label) return text(m[2]);
    return '';
  };
  const dates = [];
  for (const m of html.matchAll(/<h3 class="event-instances__month-name">\s*([A-Za-z]+)\s+(\d{4})\s*<\/h3>([\s\S]*?)<\/ul>/g)) {
    const month = MONTHS.indexOf(m[1].toLowerCase()) + 1;
    if (!month) continue;
    for (const d of m[3].matchAll(/event-instances__day-number">\s*(\d{1,2})/g)) dates.push(`${m[2]}-${String(month).padStart(2, '0')}-${String(+d[1]).padStart(2, '0')}`);
  }
  // Only the venue's own box: later on the page, other events' addresses are listed.
  const venue = block(html, 'event__venue').split('</article>')[0];
  const organizer = (block(html, 'event__organizer').match(/href="(https?:\/\/[^"]+)"/) || [])[1] || '';
  return {
    title,
    tags: [...(block(html, 'event__categories').split('</div>')[0] || '').matchAll(/class="tag"[^>]*>([^<]*)</g)].map(m => text(m[1])),
    time: labelled('time'),
    cost: labelled('cost'),
    dates: [...new Set(dates)].sort(),
    desc: text(block(html, 'event__description').split('<div class="event__venue')[0]),
    venue: {
      name: text((venue.match(/class="venue-teaser__link"[^>]*>([\s\S]*?)<\/a>/) || [])[1]),
      street: span(venue, 'address-line1').replace(/,$/, ''),
      town: span(venue, 'locality'),
      zip: span(venue, 'postal-code')
    },
    organizer
  };
}

// The app's category from the DCA's tags, the title and the description (whole words only).
export function categoryOf(page) {
  const tags = page.tags.join(' ').toLowerCase();
  if (/\bexhibit/.test(tags)) return 'Arts';
  if (/\bmusic|concert/.test(tags)) return 'Music';
  if (/\b(theater|theatre|dance|film)\b/.test(tags)) return 'Arts';
  // "Family Friendly" says who can come, not what it is, so it doesn't set the category.
  return categorize(page.title, page.desc, /\boutdoor\b/.test(tags) ? 'Outdoors' : 'Arts');
}

// A parsed page -> our events within [from, to). `where` is the venue's location: { lat, lng, zip, approx }.
export function toEvents(page, url, { from, to, where }) {
  if (!page || !where || !page.venue.street) return [];
  const found = parsePrice(priceText(page.cost));
  if (found.p == null) return [];
  const times = timesOf(page.time);
  if (!times) return [];
  const days = page.dates.filter(d => d >= from && d < to);
  // Open most days this week: an ongoing exhibit. Show it once, on its first day.
  const ongoing = days.length >= ONGOING_DAYS;
  const c = ongoing && /exhibit|museum|gallery|tour/i.test(`${page.tags.join(' ')} ${page.title} ${page.desc}`) ? 'Arts' : categoryOf(page);
  const all = `${page.cost} ${page.desc}`;
  const slug = url.split('/event/')[1] || url;
  return (ongoing ? days.slice(0, 1) : days).map(day => ({
    id: `dca-${slug}-${day}`,
    src: 'LA Cultural Affairs',
    t: page.title,
    v: page.venue.name || page.venue.street,
    borough: page.venue.town || 'Los Angeles',
    zip: where.zip || page.venue.zip,
    c,
    start: `${day}T${times[0]}`,
    end: times[1] && !ongoing ? `${day}T${times[1]}` : '',
    lat: where.lat, lng: where.lng,
    p: found.p, f: 0, m: minimumFor(page.desc, c), k: 0,
    note: [ongoing ? 'Ongoing: open most days this week' : '', found.p === 0 ? '' : found.note, needsSignup(all) ? 'Registration or RSVP may be required' : '', where.approx ? 'Location approximate' : ''].filter(Boolean).join(' · '),
    est: !!found.est,
    url,
    desc: shorten(page.desc)
  }));
}

// Reads the site map, then each event page (about 400), one at a time.
export async function fetchCulture({ from, to, locate, fetchImpl = fetch, pause = 300 }) {
  const links = eventLinks(await get(`${BASE}/sitemap.xml`, { fetchImpl }));
  const out = [];
  let failed = 0;
  for (const url of links) {
    await sleep(pause);
    let page;
    try { page = parsePage(await get(url, { fetchImpl })); } catch { failed++; continue; }
    if (!page || !page.dates.some(d => d >= from && d < to)) continue;
    const a = page.venue;
    const where = await locate(`${a.street}, ${a.town}, CA ${a.zip}`.trim(), a.zip);
    out.push(...toEvents(page, url, { from, to, where }));
  }
  if (failed > links.length / 4) throw new Error(`LA Cultural Affairs: ${failed} of ${links.length} pages failed`);
  return out;
}
