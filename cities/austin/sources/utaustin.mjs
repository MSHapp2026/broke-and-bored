// UT Austin's public events calendar (calendar.utexas.edu, "Texas Today"), which runs on Localist.
// Only events UT tags for the "General Public" are kept; the rules are in ../../lib/localist.mjs.
import { fetchLocalist } from '../../lib/localist.mjs';
import { CITY } from '../city.mjs';

export const UT = { api: 'https://calendar.utexas.edu/api/2/events', src: 'UT Austin', idPrefix: 'ut', town: 'Austin', timeZone: CITY.timeZone };
export const fetchUtAustin = opts => fetchLocalist(UT, opts);
