// Austin settings. Kept apart from NYC: nothing here is used by the live app yet.
// Shared code for every city is in ../lib (time, zip codes, text rules, the build itself).
import { localDay, localStamp as stamp } from '../../pipeline/lib/time.mjs';

export const CITY = {
  key: 'austin',
  name: 'Austin',
  state: 'TX',
  timeZone: 'America/Chicago',
  center: [30.2672, -97.7431], // downtown (Congress Ave at the river)
  radius: 25,                  // miles, for Ticketmaster and SeatGeek
  zipRadius: 35                // miles, for the zip codes people can type (takes in Georgetown, San Marcos, Bastrop)
};

export const DATA = new URL('./data/', import.meta.url);

// Austin local time: today's date (YYYY-MM-DD) and a moment as "YYYY-MM-DDTHH:mm".
export const todayLocal = (now = new Date()) => localDay(now, CITY.timeZone);
export const localStamp = d => stamp(d, CITY.timeZone);

// Typical cost to park near an event, per car. In Austin paid parking is mostly downtown and around UT;
// most other places have free lots or street parking. Rough estimates, labelled as estimates in the app.
const PAID = { '78701': 15, '78705': 10, '78712': 10, '78702': 5, '78703': 5, '78704': 5, '78751': 5, '78756': 3 };
export const parkingAt = zip => PAID[zip] ?? 0;
