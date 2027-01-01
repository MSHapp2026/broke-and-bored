// Real-cost helpers: parse prices from text and estimate the extras people forget.

export const clean = s => String(s || '')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;|&lsquo;/g, "'")
  .replace(/&quot;|&ldquo;|&rdquo;/g, '"').replace(/&ndash;|&mdash;/g, '-').replace(/&[a-z]+;/g, ' ')
  .replace(/([a-z.!?])([A-Z])/g, '$1 $2')
  .replace(/\s+/g, ' ').trim();

const num = s => Math.round(parseFloat(s) * 100) / 100;

// Reads a free-text description and returns { p, note, est }.
// p = ticket price per person in dollars, est = true when we guessed.
export function parsePrice(text, { defaultFree = false } = {}) {
  const t = clean(text);
  if (/suggested donation[^$]{0,40}\$(\d+(?:\.\d\d)?)/i.test(t) || /pay[- ]what[- ]you[- ](?:wish|can)/i.test(t)) {
    const m = t.match(/\$(\d+(?:\.\d\d)?)/);
    return { p: 0, note: m ? `Suggested donation $${m[1]}, optional` : 'Pay what you wish', est: false };
  }
  // "Members free, non-members $15": the public pays the non-member price.
  const nonMember = t.match(/non-?members?[^$.]{0,20}\$(\d+(?:\.\d\d)?)/i);
  if (nonMember) return { p: num(nonMember[1]), note: 'Non-member price', est: false };
  // "Adults $20, students $10, children free": an adult pays $20.
  const adult = t.match(/\badults?\b[^$.;]{0,20}\$(\d+(?:\.\d\d)?)/i) || t.match(/\$(\d+(?:\.\d\d)?)[^$.;]{0,6}\b(?:for |per )?adults?\b/i);
  if (adult && num(adult[1]) > 0) return { p: num(adult[1]), note: 'Adult price', est: false };
  // "$0 - $7": free for some (children, residents), but most people pay the top of the range.
  const range = t.match(/\$(\d+(?:\.\d\d)?)\s*(?:-|–|—|to)\s*\$?(\d+(?:\.\d\d)?)/i);
  if (range && num(range[1]) === 0 && num(range[2]) > 0) return { p: num(range[2]), note: `Price range $0–$${num(range[2])}; free for some`, est: true };
  // "Admission: $10". Not when the words in between say it's free ("Free admission; parking $10").
  const labelled = t.match(/(?:admission|tickets?|ticket prices? (?:start at|from)|cost|fee|price)([^$.;]{0,40})\$(\d+(?:\.\d\d)?)/i);
  if (labelled && !/\bfree\b/i.test(labelled[1]) && !/\bfree (?:admission|entry)\b|\badmission is free\b/i.test(t)) return { p: num(labelled[2]), note: '', est: false };
  // "Free" counts only when it's about everyone's entry, not "children free", "free parking" or "free for members"
  // when a price is also listed.
  const freeForSome = /\b(?:children|kids?|youth|students?|seniors?|members?|infants?|toddlers?|babies|under \d+s?|ages? \d+ (?:and|&) (?:under|younger)|\d+ (?:and|&) under|residents?)\b[^$.;]{0,15}\bfree\b|\bfree\b[^$.;]{0,6}\b(?:for|to) (?:children|kids?|youth|students?|seniors?|members?|residents?)\b|\bfree (?:parking|wi-?fi|refreshments|snacks|food|drinks?|coffee|shuttle)\b/gi;
  const rest = t.replace(freeForSome, ' ');
  if (/\bfree\b/i.test(rest) || (!/\$\d/.test(t) && /\bfree\b/i.test(t))) return { p: 0, note: '', est: false };
  const any = t.match(/\$(\d+(?:\.\d\d)?)/);
  if (any) return { p: num(any[1]), note: 'Price read from the description', est: true };
  if (defaultFree) return { p: 0, note: '', est: false };
  return { p: null, note: 'Price not listed', est: true };
}

// Ticketing service fees: NYC ticket sellers typically add about 20–30% of face value.
export function estimateFees(p, source) {
  if (!p) return 0;
  if (source === 'ticketmaster' || source === 'seatgeek') return Math.max(3, Math.round(p * 0.25 * 100) / 100);
  return 0;
}

// Typical cost to park near an evening event, per car. Rough NYC averages, labelled as estimates in the app.
const PARK = { Manhattan: 25, Brooklyn: 12, Queens: 8, Bronx: 8, 'Staten Island': 0 };
export const parkingFor = borough => PARK[borough] ?? 10;

// Venues that are known for a drink or food minimum.
export function minimumFor(text, category) {
  const t = clean(text);
  if (/\bno (?:drink |food |food (?:and|&) drink |item )?minimum\b/i.test(t)) return 0;
  const m = t.match(/(one|two|1|2)[- ]drink minimum/i);
  if (m) return /two|2/i.test(m[1]) ? 16 : 8;
  const fm = t.match(/(?:food|drink|food and drink|food & drink)[^$.]{0,20}minimum[^$.]{0,20}\$(\d+)/i) || t.match(/\$(\d+)[^.]{0,20}minimum/i);
  if (fm) return num(fm[1]);
  if (category === 'Comedy') return 8; // most NYC comedy clubs have a minimum
  return 0;
}

export const boroughFromParkId = id => ({ M: 'Manhattan', B: 'Brooklyn', Q: 'Queens', X: 'Bronx', R: 'Staten Island' })[String(id || '').trim()[0]] || null;

// Rough borough lookup from coordinates when a source gives none.
export function boroughFromPoint(lat, lng) {
  if (lat < 40.65 && lng < -74.03) return 'Staten Island';
  if (lat > 40.80 && lng > -73.93) return 'Bronx';
  if (lat > 40.875) return 'Bronx';
  if (lng < -73.958 && lat > 40.70) return 'Manhattan';
  if (lat > 40.73 && lng > -73.958 && lng < -73.93 && lat < 40.80) return 'Manhattan';
  if (lng > -73.86 || (lat > 40.74 && lng > -73.96)) return 'Queens';
  return 'Brooklyn';
}
