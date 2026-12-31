// UT Austin's public events calendar (calendar.utexas.edu, "Texas Today"), which runs on Localist and
// offers Localist's standard public API: /api/2/events. No key needed.
// We keep only in-person events marked for the general public, with a known place and start time.
// All-day listings (mostly exhibitions running for months) are left out for now: they would repeat
// every day of the week. A future "exhibitions" section could show them once.
import { clean, parsePrice, minimumFor } from '../../../pipeline/lib/cost.mjs';
import { localStamp, needsSignup, priceText } from '../city.mjs';

const API = 'https://calendar.utexas.edu/api/2/events';

export function category(e) {
  const types = (e.filters?.event_types || []).map(t => t.name).join(' ');
  const s = `${types} ${e.title || ''}`.toLowerCase();
  // Whole words only ("transportation" is not "sport", "party" is not "art").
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
const isPublic = e => (e.filters?.event_target_audience || []).some(a => /general public/i.test(a.name));

// One API event -> our events, one per start time within [from, to) (dates as YYYY-MM-DD, Austin time).
export function toEvents(e, from, to) {
  if (!e || e.status !== 'live' || e.experience === 'virtual' || !isPublic(e)) return [];
  if (NOTICE.test(e.title || '')) return [];
  const lat = +e.geo?.latitude, lng = +e.geo?.longitude;
  if (!lat || !lng) return [];
  const desc = clean(e.description_text || '');
  const ticket = clean(e.ticket_cost || '');
  const found = e.free ? { p: 0, note: '', est: false } : parsePrice(`${ticket} ${priceText(desc)}`);
  // Ticketed events without a listed price are left out (price unknown). Others with no price at all
  // are campus events open to the public, nearly always free: shown as free, marked as assumed.
  const guess = found.p == null && !e.ticket_url && !ticket;
  if (found.p == null && !guess) return [];
  const inWindow = (e.event_instances || []).map(x => x.event_instance)
    .filter(i => i && !i.all_day && i.start && (d => d >= from && d < to)(localStamp(new Date(i.start)).slice(0, 10)));
  // Open on 4 or more days this week: an ongoing exhibit. Show it once, on its first day, and say so.
  const ongoing = inWindow.length >= 4;
  // Exhibits often carry many tags on UT's calendar (one had 8, Athletics among them): file them under Arts.
  const c = ongoing ? 'Arts' : category(e);
  const out = [];
  for (const i of ongoing ? inWindow.slice(0, 1) : inWindow) {
    const start = localStamp(new Date(i.start));
    const end = i.end ? localStamp(new Date(i.end)) : '';
    out.push({
      id: `ut-${i.id}`,
      src: 'UT Austin',
      t: clean(e.title),
      v: clean(e.location_name || e.location || 'UT Austin'),
      borough: 'Austin',
      zip: e.geo?.zip || '',
      c,
      start,
      end: !ongoing && end > start ? end : '',
      lat: +lat.toFixed(5), lng: +lng.toFixed(5),
      p: guess ? 0 : found.p, f: 0, m: minimumFor(desc, c), k: 0,
      ...(guess ? { af: 1 } : {}),
      note: [ongoing ? `Ongoing: open most days${e.last_date ? ' through ' + new Date(e.last_date + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }) : ''}` : '', guess ? '' : found.note, needsSignup(desc) ? 'Registration or RSVP may be required' : ''].filter(Boolean).join(' · '),
      est: guess ? false : !!found.est,
      url: e.ticket_url && /^https?:/.test(e.ticket_url) ? e.ticket_url : (e.localist_url || ''),
      desc: desc.length > 320 ? desc.slice(0, 317).replace(/\s\S*$/, '') + '…' : desc
    });
  }
  return out;
}

export async function fetchUtAustin({ from, to, days = 8, fetchImpl = fetch }) {
  const out = [], byId = new Map();
  for (let page = 1; page <= 10; page++) {
    const q = new URLSearchParams({ start: from, days: String(days), pp: '100', page: String(page) });
    const res = await fetchImpl(`${API}?${q}`);
    if (!res.ok) throw new Error(`UT Austin calendar: HTTP ${res.status}`);
    const j = await res.json();
    // The API lists each day of a repeating event as its own entry: gather them under one event first.
    for (const { event } of j.events || []) {
      const had = byId.get(event.id);
      if (had) had.event_instances.push(...(event.event_instances || [])); else byId.set(event.id, { ...event, event_instances: [...(event.event_instances || [])] });
    }
    if (!j.page || j.page.current >= j.page.total) break;
  }
  for (const e of byId.values()) out.push(...toEvents(e, from, to));
  return out;
}
