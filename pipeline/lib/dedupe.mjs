// Removes duplicate and junk listings so each real event shows once, at its best real price.
//
// 1. Add-ons: ticket sellers list parking, upgrades and packages as their own "events". Drop them.
// 2. Same source, same title, start and spot: keep one (prefer the one that knows its price).
// 3. One ticket seller listing a show twice with a tag ("Comedy Night" and "Comedy Night (21+)"),
//    same start and spot: keep one.
// 4. Different sources naming the same show differently ("Knicks vs. Celtics" and "Boston Celtics at
//    New York Knicks"), possibly with doors vs. show time: one event when they are on the same day,
//    start within 45 minutes (or one time is "to be announced"), are at the same place (300 m, or
//    1 km when the venue names match, for big venues like stadiums), share most title words, and
//    neither is marked as a different show ("early", "late", "matinee"...). Closest times are paired
//    first, and an event never takes two listings from the same source, so an early and a late
//    show each pair with their own match.
//
// Which listing is shown: one with a ticket link, then one with a known price, then a real price over
// a price we only assumed was free, then the lowest all-in total (ticket + fees). The others are kept
// in `also`, so the app can say "Also on Ticketmaster from $X". Merged events keep a stable id and
// list every merged id in `alt`, so saved events and shared links survive when the cheaper seller
// changes from one day to the next.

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

// Words that mark one show apart from another at the same place on the same day.
const MARK = /\b(early|late|matinee|midnight|afternoon|evening|second|2nd|encore)\b/g;
const marks = s => new Set(String(s || '').toLowerCase().match(MARK) || []);
const sameMarks = (a, b) => { const A = marks(a), B = marks(b); return A.size === B.size && [...A].every(w => B.has(w)); };

// A title without tags like "(21+)", "[Sold Out]", "18+ only" or "- All Ages".
export const core = s => norm(String(s || '')
  .replace(/[([][^)\]]*[)\]]/g, ' ')
  .replace(/\b(\d\d\+( only)?|all ages|sold out|rescheduled|new date|moved|added show)\b/gi, ' '));

const metres = (a, b) => {
  const dy = (a.lat - b.lat) * 111320, dx = (a.lng - b.lng) * 111320 * Math.cos(a.lat * Math.PI / 180);
  return Math.hypot(dx, dy);
};
const minutes = s => Date.parse(s + 'Z') / 60000;
// Minutes apart; a "time to be announced" listing counts as 30, so exact times pair first.
const gap = (a, b) => (a.tba || b.tba) ? 30 : Math.abs(minutes(a.start) - minutes(b.start));
const total = e => e.p == null ? Infinity : e.p + (e.f || 0);

export function sameEvent(a, b) {
  if (a.src === b.src || a.start.slice(0, 10) !== b.start.slice(0, 10) || gap(a, b) > WINDOW) return false;
  const d = metres(a, b), venues = a.v && b.v && titleOverlap(a.v, b.v) >= 0.6;
  if (!(d <= 300 || (venues && d <= 1000))) return false;
  return (norm(a.t) === norm(b.t) || titleOverlap(a.t, b.t) >= 0.6) && sameMarks(a.t, b.t);
}

const sameSellerTwice = (a, b) => a.src === b.src && SELLERS.has(a.src) && a.start === b.start &&
  metres(a, b) <= 150 && core(a.t) !== '' && core(a.t) === core(b.t) && sameMarks(a.t, b.t);

// True when listing b should be shown instead of listing a.
export function better(a, b) {
  if (!!a.url !== !!b.url) return !!b.url;                 // the price shown matches the page the button opens
  if ((a.p == null) !== (b.p == null)) return b.p != null; // a known price beats an unknown one
  const realA = !a.af && a.p > 0, realB = !b.af && b.p > 0;
  if ((a.af || b.af) && realA !== realB) return realB;     // a real price beats one we assumed was free
  return total(b) < total(a);                              // then the lowest all-in; on a tie, the first
}

const offer = e => ({ src: e.src, p: e.p, f: e.f || 0, url: e.url || '' });

function merge(a, b) {
  const [keep, other] = better(a, b) ? [b, a] : [a, b];
  const ids = [...new Set([a.id, ...(a.alt || []), b.id, ...(b.alt || [])])].sort();
  // Every other seller's offer, cheapest first; never an unknown or assumed-free price.
  // A seller's own listing beats an older "also" copy of its offer.
  const offers = new Map(), ok = o => o.url && o.p != null;
  for (const o of [...(a.also || []), ...(b.also || [])])
    if (ok(o) && (!offers.has(o.src) || total(o) < total(offers.get(o.src)))) offers.set(o.src, o);
  for (const [o, af] of [[offer(a), a.af], [offer(b), b.af]]) if (ok(o) && !af) offers.set(o.src, o); else if (af) offers.delete(o.src);
  offers.delete(keep.src);
  const timed = keep.tba && !other.tba; // take the real time when the shown listing has none
  const out = {
    ...keep,
    id: ids[0], // the same id whichever listing is cheaper today
    alt: ids,
    v: keep.v || other.v,
    desc: keep.desc || other.desc,
    end: keep.end || other.end,
    ...(timed ? { start: other.start } : {})
  };
  if (timed) delete out.tba;
  if (offers.size) out.also = [...offers.values()].sort((x, y) => total(x) - total(y)); else delete out.also;
  return out;
}

export function dedupe(list) {
  // Steps 1 and 2.
  const exact = new Map();
  for (const e of list) {
    if (isAddOn(e)) continue;
    const key = `${e.src}|${norm(e.t)}|${e.start}|${e.lat.toFixed(3)},${e.lng.toFixed(3)}`;
    const prev = exact.get(key);
    if (!prev || (prev.p == null && e.p != null)) exact.set(key, e);
  }
  // Step 3.
  const once = [];
  for (const e of exact.values()) {
    const i = once.findIndex(g => sameSellerTwice(g, e));
    if (i >= 0) once[i] = merge(once[i], e); else once.push(e);
  }
  // Step 4: within each day, pair the closest matches first; a group holds one listing per source.
  const byDay = new Map();
  for (const e of once) { const d = e.start.slice(0, 10); if (!byDay.has(d)) byDay.set(d, []); byDay.get(d).push(e); }
  const out = [];
  for (const day of byDay.values()) {
    const pairs = [];
    for (let i = 0; i < day.length; i++)
      for (let j = i + 1; j < day.length; j++)
        if (sameEvent(day[i], day[j])) pairs.push([gap(day[i], day[j]), -titleOverlap(day[i].t, day[j].t), i, j]);
    pairs.sort((x, y) => x[0] - y[0] || x[1] - y[1] || x[2] - y[2] || x[3] - y[3]);
    const root = day.map((_, i) => i), srcs = day.map(e => new Set([e.src]));
    const find = i => root[i] === i ? i : (root[i] = find(root[i]));
    for (const [, , i, j] of pairs) {
      const a = find(i), b = find(j);
      if (a === b || [...srcs[b]].some(s => srcs[a].has(s))) continue; // one listing per source
      root[b] = a; for (const s of srcs[b]) srcs[a].add(s);
    }
    const groups = new Map();
    day.forEach((e, i) => { const r = find(i); groups.set(r, groups.has(r) ? merge(groups.get(r), e) : e); });
    out.push(...groups.values());
  }
  return out;
}
