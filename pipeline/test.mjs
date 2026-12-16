// Tests for the price, fee, parking and opening-hours logic. Run:  npm test  (from pipeline/)
// The daily workflow runs these first, so a change that breaks prices never reaches the app.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clean, parsePrice, estimateFees, parkingFor, minimumFor, boroughFromParkId } from './lib/cost.mjs';
import { parseHours, weekdays, nthWeeks } from './sources/farmers.mjs';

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
