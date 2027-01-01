// Austin tests: run with  node --test test.mjs  (no network needed). Shared rules are tested in ../lib/test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { localStamp, todayLocal, parkingAt } from './city.mjs';
import { nearestZip } from '../lib/geo.mjs';
import { toEvent as libEvent, branchKey, category as libCategory } from './sources/library.mjs';
import { parseListing, parseDetail, toEvent as cityEvent } from './sources/cityevents.mjs';
import { austinMarkets, MARKETS } from './sources/farmers.mjs';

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
  const exact = { lat: 30.17512, lng: -97.78745, approx: false }, approx = { lat: 30.24, lng: -97.76, approx: true };
  const hike = cityEvent({ when: '2027-01-01T15:00:00Z', until: '', path: '/parks/events/hike', title: 'Guided Hike', venue: 'Park', zip: '78748' },
    { summary: 'Start off 2027 outside!', body: 'Free and open to the public! No reservation is required.' }, sec, exact);
  assert.equal(hike.start, '2027-01-01T09:00'); assert.equal(hike.p, 0); assert.equal(hike.af, undefined);
  assert.equal(hike.c, 'Outdoors'); assert.doesNotMatch(hike.note, /Registration/);
  assert.deepEqual([hike.lat, hike.lng], [30.17512, -97.78745]); assert.doesNotMatch(hike.note, /approximate/);
  const ny = cityEvent({ when: '2027-01-01T00:00:00Z', until: '2027-01-01T06:30:00Z', path: '/ace/events/ny', title: "Austin's New Year", venue: 'Auditorium Shores', zip: '78704' },
    { summary: 'Live music and fireworks.', body: 'ALERTS: Parking on the grass is a $250 parking fine.' }, ['ace', 'City of Austin Events'], approx);
  assert.match(ny.note, /Location approximate/);
  assert.equal(ny.p, 0); assert.equal(ny.af, 1); assert.equal(ny.end, '2027-01-01T00:30');
  const race = cityEvent({ when: '2027-01-17T13:30:00Z', until: '', path: '/ace/events/half', title: 'Spurs Austin International Half', venue: 'Austin', zip: '78701' },
    { summary: 'Half marathon.', body: 'Register online. Entry $120.' }, ['ace', 'City of Austin Events'], approx);
  assert.equal(race.p, 0); assert.match(race.note, /Free to watch/); assert.equal(race.af, undefined);
  assert.equal(cityEvent({ when: '2027-01-02T13:00:00Z', until: '', path: '/ace/events/tfm', title: "Texas Farmers' Market", venue: 'Park', zip: '78723' }, { summary: '', body: '' }, ['ace', 'x'], approx), null);
  assert.equal(cityEvent({ when: '2027-01-05T22:00:00Z', until: '', path: '/ace/events/far', title: 'Far away', venue: 'Somewhere', zip: '' }, { summary: '', body: '' }, ['ace', 'x'], null), null); // not placed in the area
  assert.equal(cityEvent({ when: '2027-01-19T22:00:00Z', until: '', path: '/ace/events/c', title: 'Concert', venue: 'TBD', zip: '' }, { summary: '', body: '' }, ['ace', 'x'], approx), null);
});

// --- Farmers markets -----------------------------------------------------------------------------
test('farmers markets: the right days, holidays skipped, exact locations, checked sources recorded', async () => {
  const ev = await austinMarkets({ from: '2026-12-31', days: 8, zips, areas: { '78613': 'Cedar Park' } });
  // Thu Dec 31 to Thu Jan 7: Sat Jan 2 (Bell, Sunset Valley) and Sun Jan 3 (Mueller); Jan 1 is a holiday but no market runs Fridays anyway.
  assert.deepEqual(ev.map(e => `${e.start} ${e.t}`).sort(), [
    "2027-01-02T09:00 SFC Farmers' Market at Sunset Valley",
    "2027-01-02T09:00 Texas Farmers' Market at Bell",
    "2027-01-03T10:00 Texas Farmers' Market at Mueller"
  ]);
  assert.equal(ev.find(e => /Bell/.test(e.t)).borough, 'Cedar Park');
  assert.match(ev.find(e => /Mueller/.test(e.t)).desc, /Sundays, 10 a\.m\. to 2 p\.m\./);
  const located = await austinMarkets({ from: '2027-01-03', days: 1, zips, locate: async () => ({ lat: 30.2985, lng: -97.7066, approx: false }) });
  assert.deepEqual([located[0].lat, located[0].lng], [30.2985, -97.7066]); assert.doesNotMatch(located[0].note, /approximate/);
  const xmas = await austinMarkets({ from: '2027-12-25', days: 2, zips }); // Saturday Dec 25, 2027
  assert.ok(!xmas.some(e => e.start.startsWith('2027-12-25')));
  for (const m of MARKETS) { assert.match(m.checked, /^\d{4}-\d\d-\d\d$/); assert.ok(m.source && m.url); }
});

test('library categories use whole words (real titles that were misfiled)', () => {
  const lib = (t, d = '') => libCategory('/event/adult-programs/x', t, d);
  assert.equal(lib('Horror Book Club: You', 'Join us for discussing the book.'), 'Arts');      // "discussing" is not "sing"
  assert.equal(lib('The Crafty Adult: Reverse Appliqué Sewing', 'Using fabric scraps.'), 'Arts'); // "using" is not "sing"
  assert.equal(lib('Biz Aid Business Orientation', 'Start your business.'), 'Learning');   // "start" is not "art"
  assert.equal(lib('ASL Practice', 'All participants welcome.'), 'Learning');             // "participants" is not "art"
  assert.equal(lib('Single-Screen Party Game Night'), 'Learning');
  assert.equal(lib('Art After School'), 'Arts');
  assert.equal(lib('Guitar Circle'), 'Music');
  assert.equal(libCategory('/event/youth-programs-workshops/x', 'Lego Club'), 'Family');
});
