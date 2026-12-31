// Austin settings shared by every Austin source. Kept apart from NYC: nothing here is used by the live app yet.
export const CITY = {
  key: 'austin',
  name: 'Austin',
  state: 'TX',
  timeZone: 'America/Chicago',
  center: [30.2672, -97.7431], // downtown (Congress Ave at the river)
  radius: 25,                  // miles, for Ticketmaster and SeatGeek
  utcOffset: 5                 // hours behind UTC, roughly (CDT -5, CST -6), for Ticketmaster's day windows
};

export const DATA = new URL('./data/', import.meta.url);

// Today's date in Austin, as YYYY-MM-DD.
export const todayLocal = (now = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: CITY.timeZone }).format(now);

// A moment in time as Austin local time, "YYYY-MM-DDTHH:mm" (the shape every event uses).
export function localStamp(d) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: CITY.timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).formatToParts(d).map(x => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

// Typical cost to park near an event, per car. In Austin paid parking is mostly downtown and around UT;
// most other places have free lots or street parking. Rough estimates, labelled as estimates in the app.
const PAID = { '78701': 15, '78705': 10, '78712': 10, '78702': 5, '78703': 5, '78704': 5, '78751': 5, '78756': 3 };
export const parkingAt = zip => PAID[zip] ?? 0;

// Nearest zip code to a point, from data/zips.json ({ zip: [lat, lng] }).
export function nearestZip(zips, lat, lng) {
  let best = null, bestD = Infinity;
  for (const [z, [a, b]] of Object.entries(zips)) {
    const d = (a - lat) ** 2 + ((b - lng) * Math.cos(lat * Math.PI / 180)) ** 2;
    if (d < bestD) { bestD = d; best = z; }
  }
  return best;
}

// Only real sign-up requirements, not a page that merely mentions "registration information".
export const needsSignup = s => SIGNUP.test(String(s || '')
  .replace(/\bno (pre-?)?(registration|reservations?|rsvp|tickets?|sign-?ups?)\b[^.]{0,30}/gi, ' ')
  .replace(/\b(registration|reservations?|rsvp|tickets?) (is |are )?not (required|needed|necessary)/gi, ' '));
const SIGNUP = /\b(registration|pre-?registration|rsvp|reservations?|tickets?) (is |are )?(required|needed|recommended|encouraged)|\b(please |must )?(register|rsvp|sign up)( online| here| now| in advance| at)\b|\bpre-?register\b|\bspace is limited\b/i;

// Category from a title and description, whole words only ("start" is not "art").
export function categorize(title, text = '', fallback = 'Learning') {
  const s = `${title} ${String(text).slice(0, 300)}`;
  const has = re => re.test(s);
  if (has(/\b(marathon|half marathon|5k|10k|fun run|race|triathlon|yoga|fitness|workout|zumba|tai chi)\b|\bmile\b/i)) return 'Fitness';
  if (has(/\b(hike|hiking|nature|birding|birds?|critters?|trails?|garden(ing)?|clean-?up|park rangers?|wildlife|creek|outdoors)\b/i)) return 'Outdoors';
  if (has(/\b(comedy|stand-?up|improv)\b/i)) return 'Comedy';
  if (has(/\b(concerts?|music|band|jazz|orchestra|choir|singers?|fireworks|dj)\b/i)) return 'Music';
  if (has(/\b(kids?|children|family|families|storytime|toddlers?|teens?)\b/i)) return 'Family';
  if (has(/\b(art|arts|artists?|theat(er|re)|dance|film|movies?|museum|exhibits?|exhibitions?|crafts?|poetry)\b/i)) return 'Arts';
  if (has(/\b(food|tasting|cook(ing)?|market)\b/i)) return 'Food & drink';
  return fallback;
}

// Text to read a ticket price from: without sentences about fines, towing or parking (a page warning of
// a "$250 parking fine" is not a $250 ticket; we estimate parking separately).
export const priceText = s => String(s || '').split(/(?<=[.!?])\s+/)
  .filter(x => !/\b(fines?|fined|penalt\w*|citations?|tow(ed|ing)?|violations?|parking|vendors?|vending|booth|sponsor\w*)\b/i.test(x)).join(' ');
