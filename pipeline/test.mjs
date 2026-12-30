// Tests for the price, fee, parking and opening-hours logic. Run:  npm test  (from pipeline/)
// The daily workflow runs these first, so a change that breaks prices never reaches the app.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clean, parsePrice, estimateFees, parkingFor, minimumFor, boroughFromParkId } from './lib/cost.mjs';
import { parseHours, weekdays, nthWeeks, whenText } from './sources/farmers.mjs';
import { toEvent, category, fetchSeatGeek, checkedPrice } from './sources/seatgeek.mjs';
import { category as parksCategory, sharePrices } from './sources/nycparks.mjs';
import { geohash } from './sources/ticketmaster.mjs';
import { dedupe, sameEvent, titleOverlap, isAddOn } from './lib/dedupe.mjs';

test('clean strips tags and decodes entities', () => {
  assert.equal(clean('<p>Rock &amp; Roll&nbsp;Night</p>'), 'Rock & Roll Night');
  assert.equal(clean('Kids&#39; Day'), "Kids' Day");
  assert.equal(clean('&#36;10 entry'), '$10 entry');
});

test('parsePrice: labelled prices win', () => {
  assert.deepEqual(parsePrice('Admission: $18 per person'), { p: 18, note: '', est: false });
  assert.equal(parsePrice('Tickets are $5.50 at the door').p, 5.5);
});

test('parsePrice: "free" means free when no price is labelled', () => {
  assert.equal(parsePrice('Free and open to all').p, 0);
  assert.equal(parsePrice('NYRR Open Run, free. Usually $30 for races').p, 0);
});

test('parsePrice: a bare dollar amount is an estimate', () => {
  const r = parsePrice('Bring $10 for supplies');
  assert.equal(r.p, 10);
  assert.equal(r.est, true);
});

test('parsePrice: donations and pay-what-you-wish are free, with a note', () => {
  assert.deepEqual(parsePrice('Suggested donation of $5'), { p: 0, note: 'Suggested donation $5, optional', est: false });
  assert.equal(parsePrice('Pay what you wish entry').note, 'Pay what you wish');
});

test('parsePrice: no price at all', () => {
  assert.equal(parsePrice('Join us for a walk').p, null);
  assert.equal(parsePrice('Join us for a walk', { defaultFree: true }).p, 0);
});

test('estimateFees: Ticketmaster 25% with a $3 minimum, nothing elsewhere', () => {
  assert.equal(estimateFees(40, 'ticketmaster'), 10);
  assert.equal(estimateFees(8, 'ticketmaster'), 3);
  assert.equal(estimateFees(0, 'ticketmaster'), 0);
  assert.equal(estimateFees(40, 'nycparks'), 0);
});

test('parkingFor: borough averages with a default', () => {
  assert.equal(parkingFor('Manhattan'), 25);
  assert.equal(parkingFor('Staten Island'), 0);
  assert.equal(parkingFor(undefined), 10);
});

test('minimumFor: drink minimums', () => {
  assert.equal(minimumFor('Two drink minimum'), 16);
  assert.equal(minimumFor('1-drink minimum applies'), 8);
  assert.equal(minimumFor('$20 food minimum'), 20);
  assert.equal(minimumFor('Stand-up night', 'Comedy'), 8);
  assert.equal(minimumFor('Park tour', 'Outdoors'), 0);
});

test('boroughFromParkId', () => {
  assert.equal(boroughFromParkId('X092'), 'Bronx');
  assert.equal(boroughFromParkId('B058'), 'Brooklyn');
  assert.equal(boroughFromParkId(''), null);
});

test('farmers markets: opening hours in the formats the city uses', () => {
  assert.deepEqual(parseHours('8 a.m. - 4p.m.'), ['08:00', '16:00']);
  assert.deepEqual(parseHours('8:00 AM - 4:00 PM'), ['08:00', '16:00']);
  assert.deepEqual(parseHours('noon - 7 p.m.'), ['12:00', '19:00']);
  assert.deepEqual(parseHours('8 - 3'), ['08:00', '15:00']);
});

test('farmers markets: days, including the "Tusday" typo, and "1st and 3rd"', () => {
  assert.deepEqual(weekdays('Tusday & Saturday'), [2, 6]);
  assert.deepEqual(weekdays('Sunday'), [0]);
  assert.deepEqual(nthWeeks('1st and 3rd Sunday'), [1, 3]);
  assert.deepEqual(nthWeeks('Every Sunday'), []);
});

// A SeatGeek event as their API returns it (trimmed to the fields we read).
const sgRaw = (o = {}) => ({
  id: 555, title: 'Boston Celtics at New York Knicks', type: 'nba', taxonomies: [{ name: 'sports' }, { name: 'nba' }],
  datetime_local: '2026-12-20T19:30:00', time_tbd: false, date_tbd: false, datetime_tbd: false, status: 'normal',
  url: 'https://seatgeek.com/celtics-at-knicks-tickets/555', description: '',
  venue: { name: 'Madison Square Garden', city: 'New York', state: 'NY', location: { lat: 40.7505, lon: -73.9934 } },
  stats: { lowest_price: 89 }, ...o
});

test('SeatGeek: turns an API event into our shape', () => {
  const e = toEvent(sgRaw());
  assert.equal(e.id, 'sg-555');
  assert.equal(e.src, 'SeatGeek');
  assert.equal(e.start, '2026-12-20T19:30');
  assert.equal(e.borough, 'Manhattan');
  assert.equal(e.c, 'Sports');
  assert.equal(e.p, 89);
  assert.equal(e.f, 22.25);
  assert.equal(e.k, 25);
  assert.equal(e.url, 'https://seatgeek.com/celtics-at-knicks-tickets/555');
});

test('SeatGeek: skips what the app cannot show, keeps unpriced events as unknown', () => {
  assert.equal(toEvent(sgRaw({ date_tbd: true })), null);
  assert.equal(toEvent(sgRaw({ status: 'cancelled' })), null);
  assert.equal(toEvent(sgRaw({ venue: { name: 'TBA', location: {} } })), null);
  const none = toEvent(sgRaw({ stats: { lowest_price: null } }));
  assert.equal(none.p, null);
  assert.equal(none.f, 0);
  assert.equal(toEvent(sgRaw({ time_tbd: true })).start, '2026-12-20T19:00');
});

test('SeatGeek: categories', () => {
  assert.equal(category({ type: 'concert' }), 'Music');
  assert.equal(category({ type: 'comedy' }), 'Comedy');
  assert.equal(category({ type: 'broadway_tickets_national' }), 'Arts');
  assert.equal(category({ type: 'family', taxonomies: [{ name: 'family' }] }), 'Family');
  assert.equal(category({ type: 'nhl' }), 'Sports');
});

test('SeatGeek: pages through results and skips without a client ID', async () => {
  assert.deepEqual(await fetchSeatGeek({ id: '' }), []);
  const asked = [];
  const pages = [[sgRaw({ id: 1 }), sgRaw({ id: 2 })], [sgRaw({ id: 3 })]];
  const fake = async url => {
    const u = new URL(url); asked.push(u);
    const n = +u.searchParams.get('page');
    return { ok: true, status: 200, json: async () => ({ events: pages[n - 1] || [], meta: { total: 150, page: n, per_page: 100 } }) };
  };
  const got = await fetchSeatGeek({ id: 'test-id', fetchImpl: fake });
  assert.deepEqual(got.map(e => e.id), ['sg-1', 'sg-2', 'sg-3']);
  assert.equal(asked.length, 2);
  assert.equal(asked[0].searchParams.get('client_id'), 'test-id');
  assert.equal(asked[0].searchParams.get('range'), '20mi');
});

const ev = o => ({ id: 'x', src: 'Ticketmaster', t: 'New York Knicks vs. Boston Celtics', v: 'Madison Square Garden', start: '2026-12-20T19:30', end: '', lat: 40.7505, lng: -73.9934, p: 120, f: 30, desc: 'From TM', ...o });

test('duplicates: same show on Ticketmaster and SeatGeek becomes one, the cheaper one', () => {
  const tm = ev({ id: 'tm-1' });
  const sg = ev({ id: 'sg-1', src: 'SeatGeek', t: 'Boston Celtics at New York Knicks', lat: 40.7507, lng: -73.9937, p: 89, f: 22.25, desc: '' });
  assert.ok(titleOverlap(tm.t, sg.t) >= 0.6);
  assert.ok(sameEvent(tm, sg));
  const out = dedupe([tm, sg]);
  assert.equal(out.length, 1);
  assert.equal(out[0].id, 'sg-1');
  assert.equal(out[0].desc, 'From TM'); // filled in from the other listing
});

test('duplicates: different shows, times or places stay separate', () => {
  const a = ev({ id: 'tm-1' });
  assert.equal(dedupe([a, ev({ id: 'sg-1', src: 'SeatGeek', start: '2026-12-20T21:30' })]).length, 2);       // a later show that night
  assert.equal(dedupe([a, ev({ id: 'sg-2', src: 'SeatGeek', lat: 40.70, lng: -73.99 })]).length, 2);          // other place
  assert.equal(dedupe([a, ev({ id: 'sg-3', src: 'SeatGeek', t: 'Holiday Jazz Orchestra' })]).length, 2);     // other show
  // Two different shows from one source at the same time and place are both kept.
  assert.equal(dedupe([a, ev({ id: 'tm-2', t: 'Comedy Cellar Late Show' })]).length, 2);
  // An exact repeat from one source is dropped, keeping the one with a price.
  const out = dedupe([ev({ id: 'tm-3', p: null, f: 0 }), ev({ id: 'tm-4' })]);
  assert.deepEqual(out.map(e => e.id), ['tm-4']);
});

test('farmers markets: "month" is not Monday, and descriptions read cleanly', () => {
  assert.deepEqual(weekdays('Friday (1st and 3rd of each month)'), [5]);
  assert.deepEqual(weekdays('Monday (1st and 3rd)'), [1]);
  assert.deepEqual(weekdays('Mon, Wed & Fri'), [1, 3, 5]);
  assert.equal(whenText([6], []), 'Saturdays');
  assert.equal(whenText([2, 6], []), 'Tuesdays and Saturdays');
  assert.equal(whenText([1, 3, 5, 6], []), 'Mondays, Wednesdays, Fridays and Saturdays');
  assert.equal(whenText([5], [1, 3]), 'the 1st and 3rd Friday of each month');
});

test('prices: free admission, non-member prices, and "no minimum"', () => {
  assert.equal(parsePrice('Free admission; parking is $10.').p, 0);
  assert.equal(parsePrice('Admission is free. Optional $10 workshop kit.').p, 0);
  assert.equal(parsePrice('Members free, non-members $15').p, 15);
  assert.equal(parsePrice('Admission: General Admission: $10.00 Student/Senior: 10% Discount').p, 10);
  assert.equal(parsePrice('Tickets $35. Select performances only.').p, 35);
  assert.equal(minimumFor('No drink minimum tonight', 'Comedy'), 0);
  assert.equal(minimumFor('Two drink minimum', 'Comedy'), 16);
});

test('duplicates: a listing with a ticket link beats a cheaper one without', () => {
  const tm = ev({ id: 'tm-9', url: '', p: 120, f: 30 });
  const sg = ev({ id: 'sg-9', src: 'SeatGeek', t: 'Boston Celtics at New York Knicks', p: 150, f: 37.5, url: 'https://seatgeek.com/x' });
  for (const pair of [[tm, sg], [sg, tm]]) {
    const out = dedupe(pair);
    assert.equal(out.length, 1);
    assert.equal(out[0].id, 'sg-9');
    assert.equal(out[0].p, 150); // the price matches the page the button opens
  }
});

test('NYC Parks: a price listed on one date applies to every date of the same event', () => {
  const show = (o) => ({ t: 'A Christmas Carol at the Merchant\'s House', v: 'Merchant\'s House Museum', p: 0, note: 'Registration required', est: false, _guess: true, ...o });
  const out = sharePrices([show({}), show({ p: 35, _guess: false }), show({}), show({ t: 'Free Yoga', v: 'Park', _guess: true })]);
  assert.deepEqual(out.map(e => e.p), [35, 35, 35, 0]);
  assert.equal(out[0].est, true);
  assert.match(out[0].note, /another date/);
  assert.equal(out[3].note, 'Registration required'); // untouched: no price anywhere, so it stays free
  assert.ok(out.every(e => !('_guess' in e)));
});

test('NYC Parks: category from title and description when the listing has no tags', () => {
  assert.equal(parksCategory('Fitness, Yoga'), 'Fitness');
  assert.equal(parksCategory(undefined, 'A Christmas Carol', 'Sold-out performances of the holiday classic.'), 'Arts');
  assert.equal(parksCategory(undefined, 'Mystery event', 'Nothing to go on.'), 'Outdoors');
});

test('Ticketmaster: geohash for the geoPoint search', () => {
  assert.equal(geohash(57.64911, 10.40744, 11), 'u4pruydqqvj'); // the standard reference example
  assert.equal(geohash(40.7306, -73.9352, 5), 'dr5rt');          // central NYC
});

test('SeatGeek: only sane resale prices are shown', () => {
  assert.equal(checkedPrice({ lowest_price: 42, average_price: 80, listing_count: 120 }), 42);
  assert.equal(checkedPrice({ lowest_price: 42.555 }), 42.56);
  assert.equal(checkedPrice({ lowest_price: null }), null);
  assert.equal(checkedPrice({ lowest_price: 0.01 }), null);                         // placeholder
  assert.equal(checkedPrice({ lowest_price: 42, listing_count: 0 }), null);          // nothing for sale
  assert.equal(checkedPrice({ lowest_price: 120, average_price: 80 }), null);        // numbers disagree
  assert.equal(checkedPrice({ lowest_price: 9000, average_price: 12000 }), null);    // not a real option
  assert.equal(checkedPrice(undefined), null);
  assert.equal(toEvent(sgRaw({ stats: { lowest_price: 89, listing_count: 0 } })).p, null);
});

test('duplicates: doors and show time from two sellers are one event', () => {
  const out = dedupe([ev({ id: 'tm-5', start: '2026-12-20T19:00' }), ev({ id: 'sg-5', src: 'SeatGeek', start: '2026-12-20T19:30', p: 99, f: 24.75 })]);
  assert.equal(out.length, 1);
  assert.equal(out[0].p, 99);
  // An early and a late show 2 hours apart stay separate, and each merges with its own match.
  const two = dedupe([ev({ id: 'tm-6', start: '2026-12-20T19:00' }), ev({ id: 'tm-7', start: '2026-12-20T21:30' }),
    ev({ id: 'sg-7', src: 'SeatGeek', start: '2026-12-20T21:30' }), ev({ id: 'sg-6', src: 'SeatGeek', start: '2026-12-20T19:15' })]);
  assert.equal(two.length, 2);
  assert.deepEqual(two.map(e => e.alt).sort(), [['sg-6', 'tm-6'], ['sg-7', 'tm-7']]);
});

test('duplicates: parking, upgrades and packages are not events', () => {
  for (const t of ['Parking: Knicks vs. Celtics', 'Knicks vs. Celtics - VIP Package', 'Premium Seat Upgrade', 'Meet & Greet Add-On'])
    assert.ok(isAddOn(ev({ t })), t);
  assert.ok(!isAddOn(ev({ t: 'New York Knicks vs. Boston Celtics' })));
  assert.ok(!isAddOn(ev({ src: 'NYC Parks', t: 'Parking lot farmers market' }))); // only sellers' listings
  assert.equal(dedupe([ev({ id: 'tm-8' }), ev({ id: 'tm-8p', t: 'Parking Pass: Knicks vs. Celtics' })]).length, 1);
});

test('duplicates: one seller listing a show twice with a tag', () => {
  const out = dedupe([ev({ id: 'tm-10', t: 'Comedy Night (21+)', p: 25 }), ev({ id: 'tm-11', t: 'Comedy Night', p: 20 })]);
  assert.equal(out.length, 1);
  assert.equal(out[0].p, 20);
  // Different shows at the same time are kept, and Parks listings are never merged this way.
  assert.equal(dedupe([ev({ id: 'tm-12', t: 'Comedy Night' }), ev({ id: 'tm-13', t: 'Comedy Night Late' })]).length, 2);
  const parks = o => ev({ src: 'NYC Parks', ...o });
  assert.equal(dedupe([parks({ id: 'p1', t: 'Storytime (English)' }), parks({ id: 'p2', t: 'Storytime (Spanish)' })]).length, 2);
});

test('duplicates: a merged event keeps the same id whichever seller is cheaper', () => {
  const day1 = dedupe([ev({ id: 'tm-20', p: 50 }), ev({ id: 'sg-20', src: 'SeatGeek', p: 40 })]);
  const day2 = dedupe([ev({ id: 'tm-20', p: 30 }), ev({ id: 'sg-20', src: 'SeatGeek', p: 40 })]);
  assert.equal(day1[0].id, day2[0].id);
  assert.equal(day1[0].src, 'SeatGeek'); assert.equal(day2[0].src, 'Ticketmaster');
  assert.deepEqual(day2[0].alt, ['sg-20', 'tm-20']);
});
