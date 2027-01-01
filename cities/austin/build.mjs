// Austin build: node build.mjs  (writes data/events.json and data/meta.json; see ../lib/build.mjs).
import { runBuild } from '../lib/build.mjs';
import { CITY, DATA, parkingAt } from './city.mjs';
import { fetchLibrary } from './sources/library.mjs';
import { fetchCityEvents } from './sources/cityevents.mjs';
import { fetchUtAustin } from './sources/utaustin.mjs';
import { austinMarkets } from './sources/farmers.mjs';

await runBuild({
  CITY, DATA, parkingAt,
  sources: [
    ['Austin Public Library', () => fetchLibrary()],
    ['City of Austin', ({ from, to, locate }) => fetchCityEvents({ from, to, locate })],
    ['UT Austin', ({ from, to, days }) => fetchUtAustin({ from, to, days })],
    ['Austin Farmers Markets', ({ from, days, zips, areas, locate }) => austinMarkets({ from, days, zips, areas, locate })]
  ],
  // The city's two listings carry their section as src; count them under one source.
  sourceOf: e => e.src.startsWith('City of Austin') ? 'City of Austin' : e.src
});
