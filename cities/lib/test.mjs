// Tests for the code every city shares: run with  node --test test.mjs  (no network needed).
import test from 'node:test';
import assert from 'node:assert/strict';
import { needsSignup, categorize, priceText, shorten, decode } from './text.mjs';
import { milesBetween, nearestZip } from './geo.mjs';
import { zipsNear, townsFor, placeName } from './zips.mjs';
import { marketEvents } from './markets.mjs';
import { toEvents, category } from './localist.mjs';
import { localStamp, localDay, addDays } from '../../pipeline/lib/time.mjs';
import { parsePrice } from '../../pipeline/lib/cost.mjs';

test('time: any city, winter and summer', () => {
  assert.equal(localStamp(new Date('2027-01-01T15:00:00Z'), 'America/Chicago'), '2027-01-01T09:00');
  assert.equal(localStamp(new Date('2027-07-04T15:00:00Z'), 'America/Chicago'), '2027-07-04T10:00');
  assert.equal(localStamp(new Date('2027-01-01T15:00:00Z'), 'America/Los_Angeles'), '2027-01-01T07:00');
  assert.equal(localDay(new Date('2027-01-01T07:30:00Z'), 'America/Los_Angeles'), '2026-12-31');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2027-03-13', 1), '2027-03-14');
});

test('sign-up notes only when sign-up is really needed', () => {
  assert.ok(needsSignup('Registration is required. Space is limited.'));
  assert.ok(needsSignup('Please register online by Friday.'));
  assert.ok(!needsSignup('Free and open to the public! No reservation is required.'));
  assert.ok(!needsSignup('Visit the website for parking information, item restrictions, registration information.'));
  assert.ok(!needsSignup('Registration is not required.'));
});

test('categories use whole words ("start" is not "art")', () => {
  assert.equal(categorize("New Year's Day Guided Hike", 'Start off 2027 outside with us!'), 'Outdoors');
  assert.equal(categorize('Something', 'Start off the year right', 'Outdoors'), 'Outdoors');
  assert.equal(categorize("Austin's New Year", 'live music performances, local food and fireworks'), 'Music');
  assert.equal(categorize('Spurs Austin International Half', 'half marathon'), 'Fitness');
  assert.equal(categorize('Art in the Park'), 'Arts');
});

test('prices: a parking fine is not a ticket price', () => {
  const page = 'Please visit the event website. ALERTS: Parking on the grass during a special event is a $250 parking fine. Illegal vending is prohibited.';
  assert.equal(parsePrice(priceText(page)).p, null);
  assert.equal(parsePrice(priceText('Tickets $12 at the door. Parking is $10.')).p, 12);
});

test('text: entities and short descriptions', () => {
  assert.equal(decode('Rock &amp; Roll &#8211; Live&nbsp;&rsquo;27 <![CDATA[x]]>'), "Rock & Roll – Live '27 x");
  assert.equal(shorten('word '.repeat(100)).length <= 320, true);
  assert.ok(shorten('word '.repeat(100)).endsWith('…'));
  assert.equal(shorten('short'), 'short');
});

test('zip codes: Census files, distance and town names', () => {
  assert.ok(Math.abs(milesBetween([34.0522, -118.2437], [34.0195, -118.4912]) - 14.4) < 0.5); // downtown LA to Santa Monica
  const gaz = 'GEOID\tALAND\tAWATER\tALAND_SQMI\tAWATER_SQMI\tINTPTLAT\tINTPTLONG   \n' +
    '78701\t4218137\t263055\t1.629\t0.102\t30.270569\t-97.742589   \n' +
    '78613\t1\t1\t1\t1\t30.504840\t-97.821220\n' +
    '10001\t1\t1\t1\t1\t40.750633\t-73.997177\n';
  const z = zipsNear(gaz, [30.2672, -97.7431], 25);
  assert.deepEqual(Object.keys(z).sort(), ['78613', '78701']);
  assert.deepEqual(z['78701'], [30.27057, -97.74259]);
  const rel = '|78613|ZCTA5 78613|||||||4813552|Cedar Park city||||||900\n|78613|ZCTA5 78613|||||||4805000|Austin city||||||100\n|78701|ZCTA5 78701|||||||4805000|Austin city||||||3906395\n';
  assert.deepEqual(townsFor(rel, z), { '78613': 'Cedar Park', '78701': 'Austin' });
  assert.equal(placeName('East Los Angeles CDP'), 'East Los Angeles');
  assert.equal(nearestZip(z, 30.268, -97.745), '78701');
});

test('farmers markets: days, holidays, seasons and exact locations', () => {
  const list = [
    { name: 'Sunday Market', days: [0], hours: ['10:00', '14:00'], address: '1 Main St', zip: '78701', url: 'https://x', checked: '2026-12-31', source: 'x' },
    { name: 'Summer Market', days: [6], hours: ['08:00', '12:00'], address: '2 Main St', zip: '78701', at: [30.1, -97.1], months: [6, 7, 8], url: 'https://y', checked: '2026-12-31', source: 'y' }
  ];
  const ev = marketEvents(list, { from: '2026-12-31', days: 8, zips: { '78701': [30.27, -97.74] }, src: 'Markets', idPrefix: 'x', town: 'Austin' });
  assert.deepEqual(ev.map(e => e.start), ['2027-01-03T10:00']);  // no summer market in January
  assert.match(ev[0].note, /Location approximate/);
  assert.match(ev[0].desc, /year-round on Sundays, 10 a\.m\. to 2 p\.m\./);
  const summer = marketEvents(list, { from: '2027-07-01', days: 8, zips: { '78701': [30.27, -97.74] }, src: 'Markets', idPrefix: 'x', town: 'Austin' });
  const s = summer.find(e => e.t === 'Summer Market');
  assert.deepEqual([s.lat, s.lng], [30.1, -97.1]); assert.doesNotMatch(s.note, /approximate/); assert.match(s.desc, /in season/);
  assert.equal(marketEvents([{ ...list[0], days: [6] }], { from: '2027-12-25', days: 1, zips: { '78701': [1, 1] }, src: 'M', idPrefix: 'x', town: 'A' }).length, 0); // Christmas
});

// --- Localist calendars (UT Austin's settings as the example) --------------------------------------
const UT = { api: 'https://calendar.utexas.edu/api/2/events', src: 'UT Austin', idPrefix: 'ut', town: 'Austin', timeZone: 'America/Chicago' };
const ut = (o = {}) => ({
  id: 1, title: 'Physics Public Lecture', status: 'live', experience: 'inperson', free: false, ticket_cost: null, ticket_url: null,
  location_name: 'Welch Hall', geo: { latitude: '30.2870', longitude: '-97.7370', zip: '78712' },
  filters: { event_target_audience: [{ name: 'General Public' }], event_types: [{ name: 'Lectures & Seminars' }] },
  description_text: 'A talk for everyone.', localist_url: 'https://calendar.utexas.edu/event/x', last_date: '2027-03-12',
  event_instances: [{ event_instance: { id: 11, start: '2027-01-05T19:00:00-06:00', end: '2027-01-05T20:30:00-06:00', all_day: false } }], ...o
});
const inst = (id, day) => ({ event_instance: { id, start: `${day}T09:00:00-06:00`, end: null, all_day: false } });

test('UT: public events, prices, tickets and notices', () => {
  const [e] = toEvents(ut(), '2027-01-01', '2027-01-09', UT);
  assert.deepEqual([e.id, e.start, e.end, e.c, e.p, e.af], ['ut-11', '2027-01-05T19:00', '2027-01-05T20:30', 'Learning', 0, 1]);
  assert.equal(toEvents(ut({ filters: { event_target_audience: [{ name: 'Students' }] } }), '2027-01-01', '2027-01-09', UT).length, 0);
  assert.equal(toEvents(ut({ experience: 'virtual' }), '2027-01-01', '2027-01-09', UT).length, 0);
  assert.equal(toEvents(ut({ geo: {} }), '2027-01-01', '2027-01-09', UT).length, 0);
  assert.equal(toEvents(ut({ title: 'Apply: Spring ESL Classes' }), '2027-01-01', '2027-01-09', UT).length, 0);
  assert.equal(toEvents(ut({ ticket_cost: '$15 general, $5 students' }), '2027-01-01', '2027-01-09', UT)[0].p, 15);
  assert.equal(toEvents(ut({ ticket_url: 'https://texasperformingarts.org/x' }), '2027-01-01', '2027-01-09', UT).length, 0); // ticketed, price unknown
  assert.equal(toEvents(ut({ free: true }), '2027-01-01', '2027-01-09', UT)[0].af, undefined);
  assert.equal(toEvents(ut(), '2027-01-06', '2027-01-09', UT).length, 0); // outside the window
});

test('UT: an exhibit open every day shows once, marked as ongoing', () => {
  const days = ['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08'];
  const out = toEvents(ut({ title: 'Comics and Zines', event_instances: days.map((d, i) => inst(100 + i, d)) }), '2027-01-01', '2027-01-09', UT);
  assert.equal(out.length, 1); assert.equal(out[0].start, '2027-01-04T09:00');
  assert.match(out[0].note, /Ongoing: open most days through Mar 12/);
  assert.equal(out[0].c, 'Arts');
  // Two showings in a week are two events.
  assert.equal(toEvents(ut({ event_instances: [inst(1, '2027-01-04'), inst(2, '2027-01-06')] }), '2027-01-01', '2027-01-09', UT).length, 2);
});

test('Localist categories use whole words', () => {
  const ut = (title, type = '') => category({ title, filters: { event_types: type ? [{ name: type }] : [] } });
  assert.equal(ut('Transportation Planning Talk'), 'Learning'); // "transportation" is not "sport"
  assert.equal(ut('Department Party'), 'Learning');
  assert.equal(ut('Spring Recital', 'Music'), 'Music');
  assert.equal(ut('Longhorns vs. Baylor', 'Athletics'), 'Sports');
});

test('address lookup: exact when matched, zip center (approximate) otherwise, nothing outside the area', async () => {
  const { makeLocator } = await import('./geocode.mjs');
  const census = (x, y) => async () => ({ ok: true, json: async () => ({ result: { addressMatches: x == null ? [] : [{ coordinates: { x, y }, addressComponents: { zip: '90012' } }] } }) });
  const zips = { '90027': [34.1, -118.29] };
  const la = f => makeLocator({ zips, center: [34.0537, -118.2428], radius: 30, fetchImpl: f });
  assert.deepEqual(await la(census(-118.2477, 34.057))('200 N Grand Ave, Los Angeles, CA 90012', '90012'), { lat: 34.057, lng: -118.2477, zip: '90012', approx: false });
  assert.deepEqual(await la(census(null))('1 Nowhere St, Los Angeles, CA 90027', '90027'), { lat: 34.1, lng: -118.29, zip: '90027', approx: true });
  assert.equal(await la(census(-117.37, 33.98))('3581 Mission Inn Ave, Riverside, CA 92501', '92501'), null); // Riverside: too far
});

test('fetching: network failures are retried, a site\'s own answer (404, 403) is not', async () => {
  const { get } = await import('./http.mjs');
  let calls = 0;
  const flaky = async () => { if (++calls < 2) throw new TypeError('fetch failed'); return { ok: true, text: async () => 'ok' }; };
  assert.equal(await get('https://calendar.usc.edu/x', { fetchImpl: flaky }), 'ok');
  let asked = 0;
  await assert.rejects(get('https://x.org/', { fetchImpl: async () => { asked++; return { ok: false, status: 403 }; } }), /HTTP 403/);
  assert.equal(asked, 1);
});
