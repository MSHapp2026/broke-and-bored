// USC's public events calendar (calendar.usc.edu), which runs on Localist. USC tags events open to the
// public with the "Neighbors" audience; only those are kept. The rules are in ../../lib/localist.mjs.
import { fetchLocalist } from '../../lib/localist.mjs';
import { CITY } from '../city.mjs';

const forNeighbors = e => (e.filters?.event_audience || []).some(a => /neighbors/i.test(a.name));
export const USC = { api: 'https://calendar.usc.edu/api/2/events', src: 'USC', idPrefix: 'usc', town: 'Los Angeles', timeZone: CITY.timeZone, isPublic: forNeighbors };
export const fetchUsc = opts => fetchLocalist(USC, opts);
