// Los Angeles tests: run with  node --test test.mjs  (no network needed). Shared rules: ../lib/test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { localStamp, todayLocal, parkingAt } from './city.mjs';
import { eventLinks, parsePage, toEvents, timesOf } from './sources/culture.mjs';
import { monthsOf, schedulesOf, marketName, parseMarket, marketLinks } from './sources/markets.mjs';
import { USC } from './sources/usc.mjs';
import { toEvents as localistEvents } from '../lib/localist.mjs';

test('time and parking: Los Angeles', () => {
  assert.equal(localStamp(new Date('2027-01-01T18:00:00Z')), '2027-01-01T10:00'); // PST, UTC-8
  assert.equal(localStamp(new Date('2027-07-04T18:00:00Z')), '2027-07-04T11:00'); // PDT, UTC-7
  assert.equal(todayLocal(new Date('2027-01-01T07:30:00Z')), '2026-12-31');
  assert.equal(parkingAt('90012'), 15);
  assert.equal(parkingAt('90043'), 0);
});

// --- Cultural Affairs (culture.lacity.gov) ----------------------------------------------------------
const page = ({ title = 'Community Green Days', tags = ['Free', 'Outdoor'], time = '9:00 am - 11:00 am', cost = '<p>Free, RSVP <a href="x">here</a></p>',
  months = [['January 2027', [['3rd', '9:00 AM']]]], street = '4814 Hollywood Blvd,', zip = '90027', later = '' } = {}) => `
  <h1 class="event__title">${title}</h1>
  <div class="event__categories">${tags.map(t => `<a class="tag" href="/events/category/x">${t}</a>`).join(' ')}</div>
  <div class="event__dates"><div class="event__date"><h2 class="event__meta-label">Date</h2> January 3 </div>
  <div class="event__date"><h2 class="event__meta-label">Time</h2> ${time} </div></div>
  <div class="event__cost"><h2 class="event__meta-label">Cost</h2> ${cost} </div>
  <div class="event__organizer"><h2 class="event__meta-label">Organizer's Site</h2> <a href="https://www.barnsdall.org/cleanup">x</a> </div>
  <div class="event__schedule"><div class="event-instances">${months.map(([m, days]) => `<div class="event-instances__month"> <h3 class="event-instances__month-name">${m}</h3> <ul class="event-instances__month-days">${days.map(([d, t]) => `<li class="event-instances__day"><span class="event-instances__day-name">Sunday</span> <span class="event-instances__day-number">${d}</span> <span class="event-instances__day-time">${t}</span></li>`).join('')}</ul> </div>`).join('')}</div></div>
  <div class="event__description"><p>Rake pine needles and keep the park safe. Coffee and donuts provided.</p></div>
  <div class="event__venue"><article><h3 class="venue-teaser__name"><a class="venue-teaser__link" href="/venue/b">Barnsdall Arts Center</a></h3>
  <p class="address">${street ? `<span class="address-line1">${street}</span><br> ` : ''}<span class="locality">Los Angeles</span>, <span class="administrative-area">CA</span> ${zip ? `<span class="postal-code">${zip}</span>` : ''}</p></article></div>
  ${later}`;
const at = { lat: 34.1, lng: -118.29, zip: '90027', approx: false };
const week = { from: '2026-12-31', to: '2027-01-08', where: at };

test('culture: site map links and page fields', () => {
  assert.deepEqual(eventLinks('<url><loc>https://culture.lacity.gov/event/a</loc></url><url><loc>https://culture.lacity.gov/venue/b</loc></url>'), ['https://culture.lacity.gov/event/a']);
  const p = parsePage(page());
  assert.equal(p.title, 'Community Green Days');
  assert.deepEqual(p.dates, ['2027-01-03']);
  assert.deepEqual(p.venue, { name: 'Barnsdall Arts Center', street: '4814 Hollywood Blvd', town: 'Los Angeles', zip: '90027' });
  assert.equal(p.organizer, 'https://www.barnsdall.org/cleanup');
  // A page without its own address must not pick up the next event's address further down.
  const none = parsePage(page({ street: '', zip: '', later: '<span class="address-line1">4800 Hollywood Blvd</span>' }));
  assert.equal(none.venue.street, '');
  assert.deepEqual(toEvents(none, 'u', week), []);
});

test('culture: times from the "Time" field, not the schedule (which showed 2 AM for a 2 PM class)', () => {
  const p = parsePage(page({ time: '2:00 pm - 4:00 pm', months: [['January 2027', [['3rd', '2:00 AM']]]] }));
  const [e] = toEvents(p, 'https://culture.lacity.gov/event/x', week);
  assert.equal(e.start, '2027-01-03T14:00'); assert.equal(e.end, '2027-01-03T16:00');
  assert.deepEqual(timesOf('7:00 pm'), ['19:00', '']);
  assert.deepEqual(timesOf('12:00 pm - 5:00pm'), ['12:00', '17:00']);
});

test('culture: prices from the Cost field; "Buy tickets here" is left out, "$0 - $7" is $7', () => {
  const free = toEvents(parsePage(page()), 'https://culture.lacity.gov/event/x', week)[0];
  assert.equal(free.p, 0); assert.match(free.note, /RSVP may be required/); assert.equal(free.c, 'Outdoors');
  assert.deepEqual(toEvents(parsePage(page({ cost: '<p>Buy tickets <a>here</a></p>' })), 'u', week), []);
  assert.deepEqual(toEvents(parsePage(page({ cost: '<p>Learn more <a>here</a></p>' })), 'u', week), []);
  assert.equal(toEvents(parsePage(page({ cost: '$0 - $7' })), 'u', week)[0].p, 7);
  assert.equal(toEvents(parsePage(page({ cost: 'Adults $12, children free' })), 'u', week)[0].p, 12);
});

test('culture: only listed dates; exhibits open most days show once; approximate locations say so', () => {
  assert.deepEqual(toEvents(parsePage(page({ months: [['May 2027', [['22nd', '1:00 PM']]]] })), 'u', week), []); // a run "Oct through May" listing only May 22
  const daily = parsePage(page({ title: 'Felipe Baeza: Anima', tags: ['Exhibition'], cost: 'Free', time: '11:00 am - 6:00 pm',
    months: [['January 2027', ['1st', '2nd', '3rd', '5th', '6th', '7th'].map(d => [d, '11:00 AM'])]] }));
  const shown = toEvents(daily, 'u', week);
  assert.equal(shown.length, 1); assert.match(shown[0].note, /Ongoing/); assert.equal(shown[0].end, ''); assert.equal(shown[0].c, 'Arts');
  const tours = parsePage(page({ title: 'House Tours', cost: '$7', months: [['January 2027', [['1st', '11:00 AM'], ['2nd', '11:00 AM'], ['7th', '11:00 AM']]]] }));
  assert.equal(toEvents(tours, 'u', week).length, 3); // three days a week: listed on each day
  const approx = toEvents(parsePage(page()), 'u', { ...week, where: { ...at, approx: true } })[0];
  assert.match(approx.note, /Location approximate/);
  assert.deepEqual(toEvents(parsePage(page()), 'u', { ...week, where: null }), []); // outside the LA area
});

// --- LA County farmers markets (locator.lacounty.gov/acwm) ----------------------------------------------
test('markets: every way the county writes hours', () => {
  assert.deepEqual(schedulesOf('Saturday, Year Round, 10:00 am - 3:00 pm'), [{ days: [6], weeks: [], months: null, hours: ['10:00', '15:00'] }]);
  assert.deepEqual(schedulesOf('Thursday, Apr - Oct, 5:00 pm -9:00 pm')[0].months, [4, 5, 6, 7, 8, 9, 10]);
  assert.deepEqual(schedulesOf('Tuesday, Sep-Dec, Jan-May, 10:00 am - 2:00 pm')[0].months, [1, 2, 3, 4, 5, 9, 10, 11, 12]);
  assert.deepEqual(schedulesOf('Wednesday, Aug-Dec Jan-Apr, 10:00am - 2:00pm')[0].months, [1, 2, 3, 4, 8, 9, 10, 11, 12]);
  assert.deepEqual(schedulesOf('4th Sunday, Year Round, 10:00 am - 2:00 pm')[0].weeks, [4]);
  const two = schedulesOf('Wednesday, Year Round, 1:00 pm - 5:00 pm Sunday, Year Round, 10:00 am - 2:00 pm');
  assert.deepEqual(two.map(s => [s.days[0], s.hours]), [[3, ['13:00', '17:00']], [0, ['10:00', '14:00']]]);
  assert.equal(schedulesOf('Saturday, Year Rpund, 8:00 am - 2:00 pm')[0].months, null); // typo of "Year Round"
  assert.deepEqual(schedulesOf('Saturday, Year Round, 9:00 am - 1:00 am')[0].hours, ['09:00', '']); // end before start: dropped
  assert.equal(monthsOf('July - Sept').join(), '7,8,9');
});

test('markets: names, pages and links', () => {
  assert.equal(marketName('Harbor City Certified Farmers&#39; Market Kaiser'), "Harbor City Farmers' Market Kaiser");
  assert.equal(marketName('Alhambra'), "Alhambra Farmers' Market");
  assert.equal(marketName('Cal Arts CFM (NEW)'), "Cal Arts Farmers' Market");
  const html = `<title>Crenshaw Certified Farmers&#39; Market</title><h1>x</h1> Address: 5730 Crenshaw Blvd. Los Angeles CA 90043 <br>Website: https://www.instagram.com/crenshawfm/ <br> Hours: Saturday, Year Round, 10:00 am - 3:00 pm <a>Visit Website</a>`;
  assert.deepEqual(parseMarket(html), { name: "Crenshaw Farmers' Market", address: '5730 Crenshaw Blvd. Los Angeles CA 90043', zip: '90043', website: 'https://www.instagram.com/crenshawfm/', hours: 'Saturday, Year Round, 10:00 am - 3:00 pm' });
  assert.deepEqual(marketLinks('<a href="/acwm/Location/1/a">1</a><a href="/acwm/Location/1/a">d</a><a href="/acwm/Location/2/b">2</a>'), ['/acwm/Location/1/a', '/acwm/Location/2/b']);
});

// --- USC (calendar.usc.edu, Localist) ---------------------------------------------------------------
test('USC: only events tagged for "Neighbors" (the public)', () => {
  const e = (aud) => ({ id: 1, title: 'Gia Carmenate: Mind the Gap', status: 'live', experience: 'inperson', free: true,
    location_name: 'Watt Hall', geo: { latitude: '34.0189', longitude: '-118.2886', zip: '90089' },
    filters: { event_audience: aud.map(name => ({ name })), event_types: [{ name: 'Arts' }] }, description_text: 'An exhibit.',
    event_instances: [{ event_instance: { id: 5, start: '2027-01-13T17:00:00-08:00', end: '2027-01-13T19:00:00-08:00', all_day: false } }] });
  assert.equal(localistEvents(e(['Students', 'Neighbors']), '2027-01-10', '2027-01-18', USC).length, 1);
  assert.equal(localistEvents(e(['Students']), '2027-01-10', '2027-01-18', USC).length, 0);
  assert.equal(localistEvents(e(['Students', 'Neighbors']), '2027-01-10', '2027-01-18', USC)[0].start, '2027-01-13T17:00');
});
