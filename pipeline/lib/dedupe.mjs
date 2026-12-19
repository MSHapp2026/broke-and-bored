// Removes duplicate events.
// 1. Same source, same title, start and spot: keep one (prefer the one that knows its price).
// 2. Ticket sellers often list the same show under different names ("Knicks vs. Celtics" and
//    "Boston Celtics at New York Knicks"). Events from different sources that start at the same
//    minute, within about 300 m of each other, with mostly the same title words, are one event:
//    keep the cheapest known total, and fill gaps (venue, description) from the other listing.

const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const STOP = new Set('the a an and of at vs v in on with w for to from live tour tickets ticket presents featuring feat ft show nyc new york'.split(' '));
export const words = s => new Set(norm(s).split(' ').filter(w => w.length > 1 && !STOP.has(w)));

// Share of the shorter title's words that also appear in the other title.
export function titleOverlap(a, b) {
  const A = words(a), B = words(b);
  if (!A.size || !B.size) return 0;
  let same = 0;
  for (const w of A) if (B.has(w)) same++;
  return same / Math.min(A.size, B.size);
}

const metres = (a, b) => {
  const dy = (a.lat - b.lat) * 111320, dx = (a.lng - b.lng) * 111320 * Math.cos(a.lat * Math.PI / 180);
  return Math.hypot(dx, dy);
};
const total = e => e.p == null ? Infinity : e.p + (e.f || 0);

export function sameEvent(a, b) {
  return a.src !== b.src && a.start === b.start && metres(a, b) <= 300 &&
    (norm(a.t) === norm(b.t) || titleOverlap(a.t, b.t) >= 0.6);
}

// Picks which listing to keep: one with a ticket link beats one without (so the price shown always
// matches the page the button opens); then the cheaper known total; on a tie, the first one.
function merge(a, b) {
  const linkA = !!a.url, linkB = !!b.url;
  const better = linkA !== linkB ? linkB : total(b) < total(a);
  const [keep, other] = better ? [b, a] : [a, b];
  return {
    ...keep,
    v: keep.v || other.v,
    desc: keep.desc || other.desc,
    end: keep.end || other.end
  };
}

export function dedupe(list) {
  const exact = new Map();
  for (const e of list) {
    const key = `${e.src}|${norm(e.t)}|${e.start}|${e.lat.toFixed(3)},${e.lng.toFixed(3)}`;
    const prev = exact.get(key);
    if (!prev || (prev.p == null && e.p != null)) exact.set(key, e);
  }
  const byStart = new Map();
  for (const e of exact.values()) {
    const group = byStart.get(e.start) || [];
    const i = group.findIndex(g => sameEvent(g, e));
    if (i >= 0) group[i] = merge(group[i], e); else group.push(e);
    byStart.set(e.start, group);
  }
  return [...byStart.values()].flat();
}
