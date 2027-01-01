// Reading event text, the same way for every city. Each rule here comes from a mistake we fixed:
// match whole words only ("start" is not "art", "using" is not "sing", "transportation" is not "sport"),
// say "registration may be required" only when it is, and never read a fine or parking fee as a ticket price.

// Only real sign-up requirements, not a page that merely mentions "registration information"
// or says "no reservation is required".
const SIGNUP = /\b(registration|pre-?registration|rsvp|reservations?|tickets?) (is |are )?(required|needed|recommended|encouraged)|\b(please |must )?(register|rsvp|sign up)( online| here| now| in advance| at)\b|\bpre-?register\b|\bspace is limited\b/i;
export const needsSignup = s => SIGNUP.test(String(s || '')
  .replace(/\bno (pre-?)?(registration|reservations?|rsvp|tickets?|sign-?ups?)\b[^.]{0,30}/gi, ' ')
  .replace(/\b(registration|reservations?|rsvp|tickets?) (is |are )?not (required|needed|necessary)/gi, ' '));

// Category from a title and description, whole words only. The first rule that matches wins.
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

// Text to read a ticket price from: without sentences about fines, towing, parking or vendors
// (a page warning of a "$250 parking fine" is not a $250 ticket; parking is estimated separately).
export const priceText = s => String(s || '').split(/(?<=[.!?])\s+/)
  .filter(x => !/\b(fines?|fined|penalt\w*|citations?|tow(ed|ing)?|violations?|parking|vendors?|vending|booth|sponsor\w*)\b/i.test(x)).join(' ');

// Open on this many days of the week we show: an ongoing exhibit, shown once (on its first day) and marked
// "Ongoing". Fewer days (a tour on Thursday to Saturday) are listed on each day.
export const ONGOING_DAYS = 5;

// A description short enough for a card: at most 320 characters, cut at a word.
export const shorten = (s, n = 320) => s.length > n ? s.slice(0, n - 3).replace(/\s\S*$/, '') + '…' : s;

// HTML entities and CDATA, for feeds and pages.
export const decode = s => String(s || '')
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;|&rsquo;|&lsquo;/g, "'")
  .replace(/&ldquo;|&rdquo;/g, '"').replace(/&ndash;/g, '–').replace(/&mdash;/g, '—').replace(/&nbsp;/g, ' ')
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
  .replace(/&amp;/g, '&');
