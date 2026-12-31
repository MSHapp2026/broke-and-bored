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
    ['City of Austin', ({ zips, from, to }) => fetchCityEvents({ zips, from, to })],
    ['UT Austin', ({ from, to, days }) => fetchUtAustin({ from, to, days })],
    ['Austin Farmers Markets', async ({ from, days, zips, areas }) => austinMarkets({ from, days, zips, areas })]
  ],
  // The city's two listings carry their section as src; count them under one source.
  sourceOf: e => e.src.startsWith('City of Austin') ? 'City of Austin' : e.src
});
