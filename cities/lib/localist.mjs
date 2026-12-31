// University and civic calendars that run on Localist (UT Austin, USC and many others) share one public
// read-only API: <calendar>/api/2/events. No key needed. One school is one config:
//   { api: 'https://calendar.utexas.edu/api/2/events', src: 'UT Austin', idPrefix: 'ut', town: 'Austin',
//     timeZone: 'America/Chicago', isPublic?: e => boolean }
//
// Kept: live, in-person events open to the public, with a known place and start time.
// Left out: all-day listings (exhibits running for months), calendar notices ("Apply: ..."), and ticketed
// events with no listed price. Events with no price information at all are shown as free and marked as
// assumed (af), so a ticket seller's real price wins if the same event appears there.
import { clean, parsePrice, minimumFor } from '../../pipeline/lib/cost.mjs';
import { localStamp } from '../../pipeline/lib/time.mjs';
import { needsSignup, priceText, shorten } from './text.mjs';

// Whole words only ("transportation" is not "sport", "party" is not "art").
export function category(e) {
  const types = (e.filters?.event_types || []).map(t => t.name).join(' ');
  const s = `${types} ${e.title || ''}`.toLowerCase();
  if (/\bexhibits?\b|\bexhibitions?\b/.test(s)) return 'Arts';
  if (/\b(comedy|improv)\b/.test(s)) return 'Comedy';
  if (/\b(athletics?|sports?|basketball|football|baseball|softball|volleyball|soccer)\b|\bgame vs\b/.test(s)) return 'Sports';
  if (/\b(fitness|recreation|yoga|wellness)\b/.test(s)) return 'Fitness';
  if (/\b(music|concerts?|recitals?|orchestras?|choirs?|jazz)\b/.test(s)) return 'Music';
  if (/\b(family|families|kids|children)\b/.test(s)) return 'Family';
  if (/\b(arts?|humanities|theat(er|re|rical)|dance|films?|performances?|performing)\b/.test(s)) return 'Arts';
  return 'Learning';
}

// Calendar notices that aren't things to do.
const NOTICE = /^(apply|applications?|deadline|registration (opens|closes|deadline)|last day|reminder)\b|\bdeadline\b|\bapply now\b/i;

// Default audience check: the school tags the event for the general public.
export const generalPublic = e => (e.filters?.event_target_audience || []).some(a => /general public/i.test(a.name));

const through = d => d ? ' through ' + new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }) : '';

// One API event -> our events, one per start time within [from, to) (local dates, YYYY-MM-DD).
export function toEvents(e, from, to, cfg) {
  const isPublic = cfg.isPublic || generalPublic;
  if (!e || e.status !== 'live' || e.experience === 'virtual' || !isPublic(e)) return [];
  if (NOTICE.test(e.title || '')) return [];
  const lat = +e.geo?.latitude, lng = +e.geo?.longitude;
  if (!lat || !lng) return [];
  const stamp = d => localStamp(new Date(d), cfg.timeZone);
  const desc = clean(e.description_text || '');
  const ticket = clean(e.ticket_cost || '');
  const found = e.free ? { p: 0, note: '', est: false } : parsePrice(`${ticket} ${priceText(desc)}`);
  const guess = found.p == null && !e.ticket_url && !ticket;
  if (found.p == null && !guess) return [];
  const seen = new Set();
  const inWindow = (e.event_instances || []).map(x => x.event_instance)
    .filter(i => i && !i.all_day && i.start && !seen.has(i.id) && seen.add(i.id) && (d => d >= from && d < to)(stamp(i.start).slice(0, 10)))
    .sort((a, b) => a.start.localeCompare(b.start));
  // Open on 4 or more days this week: an ongoing exhibit. Show it once, on its first day, and say so.
  // Exhibits often carry many tags (one had 8, Athletics among them), so they're filed under Arts.
  const ongoing = inWindow.length >= 4;
  const c = ongoing ? 'Arts' : category(e);
  return (ongoing ? inWindow.slice(0, 1) : inWindow).map(i => {
    const start = stamp(i.start), end = i.end ? stamp(i.end) : '';
    return {
      id: `${cfg.idPrefix}-${i.id}`,
      src: cfg.src,
      t: clean(e.title),
      v: clean(e.location_name || e.location || cfg.src),
      borough: cfg.town,
      zip: e.geo?.zip || '',
      c,
      start,
      end: !ongoing && end > start ? end : '',
      lat: +lat.toFixed(5), lng: +lng.toFixed(5),
      p: guess ? 0 : found.p, f: 0, m: minimumFor(desc, c), k: 0,
      ...(guess ? { af: 1 } : {}),
      note: [ongoing ? `Ongoing: open most days${through(e.last_date)}` : '', guess ? '' : found.note, needsSignup(desc) ? 'Registration or RSVP may be required' : ''].filter(Boolean).join(' · '),
      est: guess ? false : !!found.est,
      url: e.ticket_url && /^https?:/.test(e.ticket_url) ? e.ticket_url : (e.localist_url || ''),
      desc: shorten(desc)
    };
  });
}

export async function fetchLocalist(cfg, { from, to, days = 8, fetchImpl = fetch }) {
  const byId = new Map();
  for (let page = 1; page <= 10; page++) {
    const q = new URLSearchParams({ start: from, days: String(days), pp: '100', page: String(page) });
    const res = await fetchImpl(`${cfg.api}?${q}`);
    if (!res.ok) throw new Error(`${cfg.src} calendar: HTTP ${res.status}`);
    const j = await res.json();
    // The API lists each day of a repeating event as its own entry: gather them under one event first.
    for (const { event } of j.events || []) {
      const had = byId.get(event.id);
      if (had) had.event_instances.push(...(event.event_instances || []));
      else byId.set(event.id, { ...event, event_instances: [...(event.event_instances || [])] });
    }
    if (!j.page || j.page.current >= j.page.total) break;
  }
  return [...byId.values()].flatMap(e => toEvents(e, from, to, cfg));
}
