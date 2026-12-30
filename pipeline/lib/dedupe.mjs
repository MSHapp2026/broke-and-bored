// Removes duplicate and junk listings so each real event shows once.
// 1. Add-ons: ticket sellers list parking, upgrades and packages as their own "events". Drop them.
// 2. Same source, same title, start and spot: keep one (prefer the one that knows its price).
// 3. Same ticket seller listing one show twice with a tag ("Comedy Night" and "Comedy Night (21+)"),
//    same start and spot: keep one.
// 4. Ticket sellers name the same show differently ("Knicks vs. Celtics" and "Boston Celtics at
//    New York Knicks") and may list doors or show time. Listings from different sources on the same
//    day, starting within 45 minutes, within about 300 m, with mostly the same title words, are one
//    event: keep the one with a link, then the cheapest, and fill gaps from the other.
// Merged events keep a stable id plus `alt` (every id merged in), so saved events and shared links
// still work when the cheaper seller changes from one day to the next.

const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const STOP = new Set('the a an and of at vs v in on with w for to from live tour tickets ticket presents featuring feat ft show nyc new york'.split(' '));
export const words = s => new Set(norm(s).split(' ').filter(w => w.length > 1 && !STOP.has(w)));
const SELLERS = new Set(['Ticketmaster', 'SeatGeek']);
const WINDOW = 45; // minutes between doors and show time, at most

// Share of the shorter title's words that also appear in the other title.
export function titleOverlap(a, b) {
  const A = words(a), B = words(b);
  if (!A.size || !B.size) return 0;
  let same = 0;
  for (const w of A) if (B.has(w)) same++;
  return same / Math.min(A.size, B.size);
}

const ADDON = /\b(parking|park(ing)? pass|upgrade|add[- ]?on|vip (package|experience|lounge)|hospitality (package|suite)|lounge access|fast lane|early entry|souvenir|merch(andise)?|meet (&|and) greet|premium (package|experience)|gift card|voucher)\b/i;
export const isAddOn = e => SELLERS.has(e.src) && ADDON.test(e.t);

// A title without tags like "(21+)", "[Sold Out]", "18+ only" or "- All Ages".
export const core = s => norm(String(s || '')
  .replace(/[([][^)\]]*[)\]]/g, ' ')
  .replace(/\b(\d\d\+( only)?|all ages|sold out|rescheduled|new date|moved|added show)\b/gi, ' '));

const metres = (a, b) => {
  const dy = (a.lat - b.lat) * 111320, dx = (a.lng - b.lng) * 111320 * Math.cos(a.lat * Math.PI / 180);
  return Math.hypot(dx, dy);
};
const minutes = s => Date.parse(s + 'Z') / 60000;
const gap = (a, b) => Math.abs(minutes(a.start) - minutes(b.start));
const total = e => e.p == null ? Infinity : e.p + (e.f || 0);

export function sameEvent(a, b) {
  return a.src !== b.src && a.start.slice(0, 10) === b.start.slice(0, 10) && gap(a, b) <= WINDOW &&
    metres(a, b) <= 300 && (norm(a.t) === norm(b.t) || titleOverlap(a.t, b.t) >= 0.6);
}

const sameSellerTwice = (a, b) => a.src === b.src && SELLERS.has(a.src) && a.start === b.start &&
  metres(a, b) <= 150 && core(a.t) !== '' && core(a.t) === core(b.t);

// Picks which listing to keep: one with a ticket link beats one without (so the price shown always
// matches the page the button opens); then the cheaper known total; on a tie, the first one.
function merge(a, b) {
  const linkA = !!a.url, linkB = !!b.url;
  const better = linkA !== linkB ? linkB : total(b) < total(a);
  const [keep, other] = better ? [b, a] : [a, b];
  const ids = [...new Set([a.id, ...(a.alt || []), b.id, ...(b.alt || [])])].sort();
  return {
    ...keep,
    id: ids[0], // the same id whichever listing is cheaper today
    alt: ids,
    v: keep.v || other.v,
    desc: keep.desc || other.desc,
    end: keep.end || other.end
  };
}

export function dedupe(list) {
  const exact = new Map();
  for (const e of list) {
    if (isAddOn(e)) continue;
    const key = `${e.src}|${norm(e.t)}|${e.start}|${e.lat.toFixed(3)},${e.lng.toFixed(3)}`;
    const prev = exact.get(key);
    if (!prev || (prev.p == null && e.p != null)) exact.set(key, e);
  }
  const byDay = new Map();
  for (const e of exact.values()) {
    const day = e.start.slice(0, 10), group = byDay.get(day) || [];
    // Of the listings this one matches, merge with the closest in time.
    let best = -1;
    group.forEach((g, i) => {
      if ((sameSellerTwice(g, e) || sameEvent(g, e)) && (best < 0 || gap(g, e) < gap(group[best], e))) best = i;
    });
    if (best >= 0) group[best] = merge(group[best], e); else group.push(e);
    byDay.set(day, group);
  }
  return [...byDay.values()].flat();
}
