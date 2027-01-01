// Los Angeles settings. Kept apart from NYC: nothing here is used by the live app yet.
// Shared code for every city is in ../lib (time, zip codes, text rules, the build itself).
import { localDay, localStamp as stamp } from '../../pipeline/lib/time.mjs';

export const CITY = {
  key: 'los-angeles',
  name: 'Los Angeles',
  state: 'CA',
  timeZone: 'America/Los_Angeles',
  center: [34.0537, -118.2428], // City Hall, downtown
  radius: 25,                   // miles, for Ticketmaster and SeatGeek
  zipRadius: 30                 // miles, for the zip codes people can type and for events we keep
                                // (takes in Long Beach, Pasadena, Santa Monica and the Valley)
};

export const DATA = new URL('./data/', import.meta.url);

// Los Angeles local time: today's date (YYYY-MM-DD) and a moment as "YYYY-MM-DDTHH:mm".
export const todayLocal = (now = new Date()) => localDay(now, CITY.timeZone);
export const localStamp = d => stamp(d, CITY.timeZone);

// Typical cost to park near an event, per car, in the areas where parking is usually paid (downtown,
// Hollywood, Westwood, around USC and Exposition Park, the beach cities' centers). Most other
// neighborhoods have free street parking or lots. Rough estimates, labelled as estimates in the app.
const PAID = {
  '90012': 15, '90013': 15, '90014': 15, '90015': 15, '90017': 15, '90071': 15, '90021': 10, // downtown
  '90028': 12, '90038': 10,                  // Hollywood
  '90024': 12, '90095': 15,                  // Westwood, UCLA
  '90007': 12, '90089': 12, '90037': 10,     // USC, Exposition Park
  '90036': 10,                               // Miracle Mile (LACMA)
  '90069': 10, '90046': 5, '90048': 5,       // West Hollywood
  '90401': 10, '90405': 5, '90291': 10,      // Santa Monica, Venice
  '90210': 5, '90212': 5,                    // Beverly Hills
  '91101': 8, '91106': 5,                    // Pasadena
  '90802': 10,                               // downtown Long Beach
  '90232': 5                                 // Culver City
};
export const parkingAt = zip => PAID[zip] ?? 0;
