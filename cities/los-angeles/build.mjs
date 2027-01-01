// Los Angeles build: node build.mjs  (writes data/events.json and data/meta.json; see ../lib/build.mjs).
import { runBuild } from '../lib/build.mjs';
import { CITY, DATA, parkingAt } from './city.mjs';
import { fetchCulture } from './sources/culture.mjs';
import { laMarkets } from './sources/markets.mjs';
import { fetchUsc } from './sources/usc.mjs';

await runBuild({
  CITY, DATA, parkingAt,
  sources: [
    ['LA Cultural Affairs', ({ from, to, locate }) => fetchCulture({ from, to, locate })],
    ['LA County Farmers Markets', ctx => laMarkets(ctx)],
    ['USC', ({ from, to, days }) => fetchUsc({ from, to, days })]
  ]
});
