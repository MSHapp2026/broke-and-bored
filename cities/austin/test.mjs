// Austin tests: run with  node --test test.mjs  (no network needed).
import test from 'node:test';
import assert from 'node:assert/strict';
import { localStamp, todayLocal, parkingAt, nearestZip, needsSignup, categorize, priceText } from './city.mjs';
import { toEvent as libEvent, branchKey, category as libCategory } from './sources/library.mjs';
import { parseListing, parseDetail, toEvent as cityEvent } from './sources/cityevents.mjs';
import { toEvents as utEvents, category as utCategory } from './sources/utaustin.mjs';
import { marketEvents, MARKETS } from './sources/farmers.mjs';
import { parsePrice } from '../../pipeline/lib/cost.mjs';

const zips = { '78701': [30.27012, -97.74239], '78704': [30.24, -97.76], '78723': [30.30, -97.69], '78613': [30.50484, -97.82122], '78745': [30.21, -97.80], '78748': [30.17, -97.82] };

test('time: Austin local time, winter and summer', () => {
  assert.equal(localStamp(new Date('2027-01-01T15:00:00Z')), '2027-01-01T09:00'); // CST, UTC-6
  assert.equal(localStamp(new Date('2027-07-04T15:00:00Z')), '2027-07-04T10:00'); // CDT, UTC-5
  assert.equal(localStamp(new Date('2027-01-01T00:00:00Z')), '2026-12-31T18:00'); // the evening before
  assert.equal(todayLocal(new Date('2027-01-01T05:30:00Z')), '2026-12-31');
});

test('parking and nearest zip', () => {
  assert.equal(parkingAt('78701'), 15);
  assert.equal(parkingAt('78748'), 0);
  assert.equal(nearestZip(zips, 30.268, -97.745), '78701');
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

// --- Library -------------------------------------------------------------------------------------
const branches = new Map([
  [branchKey('Twin Oaks Branch'), { name: 'Twin Oaks Branch', lat: 30.2457, lng: -97.7598, zip: '78704' }],
  [branchKey('John Gillum Branch (North Village)'), { name: 'John Gillum Branch (North Village)', lat: 30.35, lng: -97.73, zip: '78757' }]
]);
const item = (title, desc, date = 'Sat, 02 Jan 2027 10:00:00 -0600', link = 'http://library.austintexas.gov/event/youth-programs-workshops/lego-club-7790001') =>
  `<item><title>${title}</title><link>${link}</link><description>${desc}</description><pubDate>${date}</pubDate></item>`;

test('library: feed items become free events at the right branch and time', () => {
  const e = libEvent(item('Lego Club', 'Twin Oaks Branch - Build with Legos! Registration is required.'), branches);
  assert.equal(e.id, 'apl-7790001');
  assert.equal(e.start, '2027-01-02T10:00');
  assert.equal(e.v, 'Twin Oaks Branch'); assert.equal(e.lat, 30.2457);
  assert.equal(e.p, 0); assert.equal(e.c, 'Family');
  assert.equal(e.url, 'https://library.austintexas.gov/event/youth-programs-workshops/lego-club-7790001');
  assert.match(e.note, /Registration may be required/);
  // "John Gillum Branch" in the feed is "John Gillum Branch (North Village)" in the locations data.
  assert.ok(libEvent(item('Book Talk', 'John Gillum Branch - A talk.'), branches));
  // Canceled events, online events and unknown places are left out.
  assert.equal(libEvent(item('Canceled - Steeped In Books', 'Twin Oaks Branch - Tea and books.'), branches), null);
  assert.equal(libEvent(item('Webinar', 'Online Event - From home.'), branches), null);
  assert.equal(libEvent(item('Story time &amp; songs', 'Twin Oaks Branch - Songs.'), branches).t, 'Story time & songs');
  assert.equal(libCategory('/event/book-clubs/x', 'Historical Fiction Book Club'), 'Arts');
});

// --- City of Austin ------------------------------------------------------------------------------
const block = (when, title, path, venue, zip, until = '') => `<div class="event-listing-data"> <div class="time-date"> <div class="publish-date"> <time datetime="${when}">x</time>${until ? ` - <time datetime="${until}">y</time>` : ''} </div> <div class="publish-time"> <time datetime="${when}">t</time>${until ? ` - <time datetime="${until}">u</time>` : ''} </div> </div> <div class="views-field-title"> <a href="${path}" hreflang="und">${title}</a> </div> <div class="event-location"> <p class="address"><span class="organization">${venue}</span><br> <span class="address-line1">1 Main St</span><br> <span class="postal-code">${zip}</span></p> </div> </div></span></div>`;

test('city: listing pages, in both spacing styles the site sends', () => {
  const html = block('2027-01-01T15:00:00Z', 'Guided Hike', '/parks/events/hike', 'Mary Moore Searight Metropolitan Park', '78748') +
    block('2027-01-01T00:00:00Z', 'Austin&#039;s New Year', '/ace/events/austins-new-year', 'Auditorium Shores', '78704', '2027-01-01T06:30:00Z').replace('</div></span>', '</div>\n  </span>');
  const items = parseListing(html);
  assert.equal(items.length, 2);
  assert.deepEqual([items[0].title, items[0].zip, items[0].until], ['Guided Hike', '78748', '']);
  assert.deepEqual([items[1].title, items[1].until], ["Austin's New Year", '2027-01-01T06:30:00Z']);
});

test('city: description comes from the event box, not the site alerts', () => {
  const html = '<script type="application/ld+json">{"description": "A hike with rangers."}</script><div class="coh-container event-body"><div class="coh-wysiwyg"><p>Free and open to the public! No reservation is required.</p></div></div><div class="coh-container footer">ALERTS: $250 parking fine. Register to vote!</div>';
  const d = parseDetail(html);
  assert.equal(d.summary, 'A hike with rangers.');
  assert.match(d.body, /Free and open/); assert.doesNotMatch(d.body, /\$250|vote/);
});

test('city: events, races, assumed-free and farmers market listings', () => {
  const sec = ['parks', 'City of Austin Parks'];
  const hike = cityEvent({ when: '2027-01-01T15:00:00Z', until: '', path: '/parks/events/hike', title: 'Guided Hike', venue: 'Park', zip: '78748' },
    { summary: 'Start off 2027 outside!', body: 'Free and open to the public! No reservation is required.' }, sec, zips);
  assert.equal(hike.start, '2027-01-01T09:00'); assert.equal(hike.p, 0); assert.equal(hike.af, undefined);
  assert.equal(hike.c, 'Outdoors'); assert.doesNotMatch(hike.note, /Registration/);
  assert.deepEqual([hike.lat, hike.lng], zips['78748']);
  const ny = cityEvent({ when: '2027-01-01T00:00:00Z', until: '2027-01-01T06:30:00Z', path: '/ace/events/ny', title: "Austin's New Year", venue: 'Auditorium Shores', zip: '78704' },
    { summary: 'Live music and fireworks.', body: 'ALERTS: Parking on the grass is a $250 parking fine.' }, ['ace', 'City of Austin Events'], zips);
  assert.equal(ny.p, 0); assert.equal(ny.af, 1); assert.equal(ny.end, '2027-01-01T00:30');
  const race = cityEvent({ when: '2027-01-17T13:30:00Z', until: '', path: '/ace/events/half', title: 'Spurs Austin International Half', venue: 'Austin', zip: '78701' },
    { summary: 'Half marathon.', body: 'Register online. Entry $120.' }, ['ace', 'City of Austin Events'], zips);
  assert.equal(race.p, 0); assert.match(race.note, /Free to watch/); assert.equal(race.af, undefined);
  assert.equal(cityEvent({ when: '2027-01-02T13:00:00Z', until: '', path: '/ace/events/tfm', title: "Texas Farmers' Market", venue: 'Park', zip: '78723' }, { summary: '', body: '' }, ['ace', 'x'], zips), null);
  assert.equal(cityEvent({ when: '2027-01-19T22:00:00Z', until: '', path: '/ace/events/c', title: 'Concert', venue: 'TBD', zip: '' }, { summary: '', body: '' }, ['ace', 'x'], zips), null);
});

// --- UT Austin -----------------------------------------------------------------------------------
const ut = (o = {}) => ({
  id: 1, title: 'Physics Public Lecture', status: 'live', experience: 'inperson', free: false, ticket_cost: null, ticket_url: null,
  location_name: 'Welch Hall', geo: { latitude: '30.2870', longitude: '-97.7370', zip: '78712' },
  filters: { event_target_audience: [{ name: 'General Public' }], event_types: [{ name: 'Lectures & Seminars' }] },
  description_text: 'A talk for everyone.', localist_url: 'https://calendar.utexas.edu/event/x', last_date: '2027-03-12',
  event_instances: [{ event_instance: { id: 11, start: '2027-01-05T19:00:00-06:00', end: '2027-01-05T20:30:00-06:00', all_day: false } }], ...o
});
const inst = (id, day) => ({ event_instance: { id, start: `${day}T09:00:00-06:00`, end: null, all_day: false } });

test('UT: public events, prices, tickets and notices', () => {
  const [e] = utEvents(ut(), '2027-01-01', '2027-01-09');
  assert.deepEqual([e.id, e.start, e.end, e.c, e.p, e.af], ['ut-11', '2027-01-05T19:00', '2027-01-05T20:30', 'Learning', 0, 1]);
  assert.equal(utEvents(ut({ filters: { event_target_audience: [{ name: 'Students' }] } }), '2027-01-01', '2027-01-09').length, 0);
  assert.equal(utEvents(ut({ experience: 'virtual' }), '2027-01-01', '2027-01-09').length, 0);
  assert.equal(utEvents(ut({ geo: {} }), '2027-01-01', '2027-01-09').length, 0);
  assert.equal(utEvents(ut({ title: 'Apply: Spring ESL Classes' }), '2027-01-01', '2027-01-09').length, 0);
  assert.equal(utEvents(ut({ ticket_cost: '$15 general, $5 students' }), '2027-01-01', '2027-01-09')[0].p, 15);
  assert.equal(utEvents(ut({ ticket_url: 'https://texasperformingarts.org/x' }), '2027-01-01', '2027-01-09').length, 0); // ticketed, price unknown
  assert.equal(utEvents(ut({ free: true }), '2027-01-01', '2027-01-09')[0].af, undefined);
  assert.equal(utEvents(ut(), '2027-01-06', '2027-01-09').length, 0); // outside the window
});

test('UT: an exhibit open every day shows once, marked as ongoing', () => {
  const days = ['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08'];
  const out = utEvents(ut({ title: 'Comics and Zines', event_instances: days.map((d, i) => inst(100 + i, d)) }), '2027-01-01', '2027-01-09');
  assert.equal(out.length, 1); assert.equal(out[0].start, '2027-01-04T09:00');
  assert.match(out[0].note, /Ongoing: open most days through Mar 12/);
  assert.equal(out[0].c, 'Arts');
  // Two showings in a week are two events.
  assert.equal(utEvents(ut({ event_instances: [inst(1, '2027-01-04'), inst(2, '2027-01-06')] }), '2027-01-01', '2027-01-09').length, 2);
});

// --- Farmers markets -----------------------------------------------------------------------------
test('farmers markets: the right days, holidays skipped, checked sources recorded', () => {
  const ev = marketEvents({ from: '2026-12-31', days: 8, zips, areas: { '78613': 'Cedar Park' } });
  // Thu Dec 31 to Thu Jan 7: Sat Jan 2 (Bell, Sunset Valley) and Sun Jan 3 (Mueller); Jan 1 is a holiday but no market runs Fridays anyway.
  assert.deepEqual(ev.map(e => `${e.start} ${e.t}`).sort(), [
    "2027-01-02T09:00 SFC Farmers' Market at Sunset Valley",
    "2027-01-02T09:00 Texas Farmers' Market at Bell",
    "2027-01-03T10:00 Texas Farmers' Market at Mueller"
  ]);
  assert.equal(ev.find(e => /Bell/.test(e.t)).borough, 'Cedar Park');
  assert.match(ev.find(e => /Mueller/.test(e.t)).desc, /Sundays, 10 a\.m\. to 2 p\.m\./);
  const xmas = marketEvents({ from: '2027-12-25', days: 2, zips }); // Saturday Dec 25, 2027
  assert.ok(!xmas.some(e => e.start.startsWith('2027-12-25')));
  for (const m of MARKETS) { assert.match(m.checked, /^\d{4}-\d\d-\d\d$/); assert.ok(m.source && m.url); }
});

test('library and UT categories use whole words (real titles that were misfiled)', () => {
  const lib = (t, d = '') => libCategory('/event/adult-programs/x', t, d);
  assert.equal(lib('Horror Book Club: You', 'Join us for discussing the book.'), 'Arts');      // "discussing" is not "sing"
  assert.equal(lib('The Crafty Adult: Reverse Appliqué Sewing', 'Using fabric scraps.'), 'Arts'); // "using" is not "sing"
  assert.equal(lib('Biz Aid Business Orientation', 'Start your business.'), 'Learning');   // "start" is not "art"
  assert.equal(lib('ASL Practice', 'All participants welcome.'), 'Learning');             // "participants" is not "art"
  assert.equal(lib('Single-Screen Party Game Night'), 'Learning');
  assert.equal(lib('Art After School'), 'Arts');
  assert.equal(lib('Guitar Circle'), 'Music');
  assert.equal(libCategory('/event/youth-programs-workshops/x', 'Lego Club'), 'Family');
  const ut = (title, type = '') => utCategory({ title, filters: { event_types: type ? [{ name: type }] : [] } });
  assert.equal(ut('Transportation Planning Talk'), 'Learning'); // "transportation" is not "sport"
  assert.equal(ut('Department Party'), 'Learning');
  assert.equal(ut('Spring Recital', 'Music'), 'Music');
  assert.equal(ut('Longhorns vs. Baylor', 'Athletics'), 'Sports');
});
