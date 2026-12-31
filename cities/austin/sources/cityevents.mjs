// City of Austin events from austintexas.gov: Parks and Recreation (/parks/events) and Arts, Culture and
// Entertainment (/ace/events, big civic events such as the MLK march and New Year's). The listing pages
// give the date and time, title, venue and zip code; each event's own page gives the description, which
// we read for a price. There is no feed, so we read the pages politely (a few dozen requests a day).
//
// Times come from the listing (UTC), not from the event page's built-in data: on Dec 31, 2026 the event
// page said 3 PM for a hike the listing and description both put at 9 AM.
// Locations are the center of the venue's zip code (the city doesn't publish coordinates), so distances
// are approximate, within a mile or two.
import { clean, parsePrice, minimumFor } from '../../../pipeline/lib/cost.mjs';
import { localStamp, needsSignup, categorize, priceText } from '../city.mjs';

const BASE = 'https://www.austintexas.gov';
const SECTIONS = [['parks', 'City of Austin Parks'], ['ace', 'City of Austin Events']];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const decode = s => String(s || '').replace(/&#0?39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&nbsp;/g, ' ').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&amp;/g, '&');
const text = html => clean(decode(String(html || '').replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ')));

// One listing page -> [{ when, title, path, venue, zip }]
export function parseListing(html) {
  const out = [];
  // Each event's block runs from one "event-listing-data" to the next (the site's spacing varies between responses).
  for (const it of String(html).split(/class=["']?event-listing-data["']?[^>]*>/).slice(1).map(x => x.slice(0, 4000))) {
    // The date/time block lists the start and, when known, the end ("6:00 PM - 12:30 AM").
    const times = [...new Set([...it.split(/views-field-title/)[0].matchAll(/datetime="([^"]+)"/g)].map(m => m[1]))];
    const when = times[0], until = times.length > 1 && times[times.length - 1] > when ? times[times.length - 1] : '';
    const a = it.match(/views-field-title">\s*<a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/);
    if (!when || !a) continue;
    out.push({
      when,
      until,
      path: a[1],
      title: text(a[2]),
      venue: text((it.match(/class="organization">([\s\S]*?)<\/span>/) || [])[1]),
      street: text((it.match(/class="address-line1">([\s\S]*?)<\/span>/) || [])[1]),
      zip: (it.match(/postal-code">(\d{5})/) || [])[1] || ''
    });
  }
  return out;
}

// The description: the page's own summary plus its main text box (where "Free and open to
// the public" or "Tickets $10" usually appears).
export function parseDetail(html) {
  const ld = (html.match(/"description":\s*"((?:[^"\\]|\\.)*)"/) || [])[1];
  let summary = '';
  try { summary = ld ? JSON.parse(`"${ld}"`) : ''; } catch {}
  // Only the event's own text box (class "event-body"), never the site's menus, alerts or footer
  // (the site-wide alert mentions a "$250 parking fine", which must not be read as a ticket price).
  const i = html.indexOf('event-body');
  let body = '';
  if (i >= 0) {
    const rest = html.slice(i), next = rest.indexOf('<div class="coh-container', 20);
    body = text(rest.slice(rest.indexOf('>') + 1, next > 0 ? next : 6000));
  }
  return { summary: clean(summary), body: body.slice(0, 2500) };
}

export function toEvent(item, detail, section, zips) {
  const where = zips[item.zip];
  if (!where || !item.title || /^tbd$/i.test(item.venue)) return null;
  // Farmers markets come from our hand-checked list (the city's listing can show setup times instead of opening hours).
  if (/farmers'?\s*market/i.test(item.title)) return null;
  const when = new Date(item.when);
  if (isNaN(when)) return null;
  const all = `${detail.summary} ${detail.body}`;
  const found = parsePrice(priceText(all));
  const guess = found.p == null; // no price anywhere: city events are almost always free, but say we assumed it
  const c = categorize(item.title, detail.summary || detail.body, section[0] === 'parks' ? 'Outdoors' : 'Learning');
  const desc = detail.summary || detail.body.slice(0, 300);
  const race = /\b(marathon|half|5k|10k|fun run|mile|run|race|triathlon)\b/i.test(item.title);
  return {
    id: `atx-${section[0]}-${item.path.split('/').pop()}-${item.when.slice(0, 10)}`,
    src: section[1],
    t: item.title,
    v: item.venue,
    borough: 'Austin',
    zip: item.zip,
    c,
    start: localStamp(when),
    end: item.until ? localStamp(new Date(item.until)) : '',
    lat: where[0], lng: where[1],
    p: guess || race ? 0 : found.p, f: 0, m: minimumFor(all, c), k: 0,
    ...(guess && !race ? { af: 1 } : {}),
    note: [race ? 'Free to watch; running it needs a paid registration' : guess ? '' : found.note, !race && needsSignup(all) ? 'Registration may be required' : '', 'Location approximate'].filter(Boolean).join(' · '),
    est: guess || race ? false : found.est,
    url: BASE + item.path,
    desc: desc.length > 320 ? desc.slice(0, 317).replace(/\s\S*$/, '') + '…' : desc
  };
}

export async function fetchCityEvents({ zips, from, to, fetchImpl = fetch, pause = 400 }) {
  const get = async path => {
    const res = await fetchImpl(BASE + path, { headers: { 'User-Agent': 'BrokeAndBored/1.0 (event listings)' } });
    if (!res.ok) throw new Error(`austintexas.gov ${path}: HTTP ${res.status}`);
    return res.text();
  };
  const out = [];
  for (const section of SECTIONS) {
    for (let page = 0; page < 10; page++) {
      let items = parseListing(await get(`/${section[0]}/events?page=${page}`));
      // An empty first page is suspicious (the site's cache sometimes serves a different version): try once more.
      if (!items.length && page === 0) { await sleep(2000); items = parseListing(await get(`/${section[0]}/events?page=0&retry=1`)); }
      if (!items.length) break;
      for (const item of items) {
        const day = localStamp(new Date(item.when)).slice(0, 10);
        if (day < from || day >= to) continue;
        await sleep(pause);
        const e = toEvent(item, parseDetail(await get(item.path)), section, zips);
        if (e) out.push(e);
      }
      // Listings run in date order: stop once a page starts after the window.
      if (localStamp(new Date(items[0].when)).slice(0, 10) >= to) break;
      await sleep(pause);
    }
  }
  return out;
}
