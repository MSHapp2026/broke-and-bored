# Broke & Bored: NYC events pipeline

Pulls New York City events, estimates what each one really costs, and writes the files the app reads:

- `data/events.json`: today plus the next 7 days, one event per line
- `data/meta.json`: when it ran and how many events each source gave
- `data/zips.json`: the center point of every NYC zip code (build once with `npm run zips`)

## Run it

Needs Node 18 or later. No packages to install.

```bash
cd pipeline
npm run zips     # once
npm run build    # daily
npm test         # checks prices, fees, parking, minimums, market hours, SeatGeek and duplicates
```

Safety nets in `build.mjs`: if a source that had at least 20 events last time comes back empty, its events from the last good build are kept and listed as `stale` in `data/meta.json` (the GitHub workflow then fails on purpose so you get an email). If fewer than 50 events come back in total, the build stops and leaves the data unchanged.

To include Ticketmaster, get a free key at developer.ticketmaster.com (My Apps, then Consumer Key) and run:

```bash
TICKETMASTER_API_KEY=your_key npm run build
```

To include SeatGeek, get a free client ID from SeatGeek's developer portal (developer.seatgeek.com; new accounts wait for approval) and run `SEATGEEK_CLIENT_ID=your_id npm run build`. Both keys can be set together.

Duplicates (`lib/dedupe.mjs`): exact repeats within one source are dropped. When two different sources list events that start at the same minute, within about 300 m, with mostly the same title words (for example "Knicks vs. Celtics" and "Boston Celtics at New York Knicks"), only the one with the cheaper known total is kept, with any missing venue or description filled in from the other.

Behind a corporate or cloud proxy, add `NODE_USE_ENV_PROXY=1` so Node's fetch uses it.

## Sources

| Source | Cost | What it adds |
|---|---|---|
| NYC Parks public events (NYC Open Data `w3wp-dpdi`) | Free, no key | About 450 events over 14 days: fitness, tours, arts, kids, nature. Mostly free. |
| NYC Farmers Markets (NYC Open Data `8vwk-6iz2`) | Free, no key | Year-round greenmarkets and farm stands on the days they're open: about 35 a week. Free to browse; most take SNAP/EBT. Uses the latest year in the dataset. |
| Ticketmaster Discovery API | Free key, 5,000 calls a day | Concerts, comedy, theater, sports. The build uses about 7–35 calls. |
| SeatGeek API (v2) | Free client ID, needs SeatGeek's approval | Concerts, comedy, theater, sports, often with resale prices (lowest ticket listed right now). The build uses about 5–15 calls. Built and tested with sample data; not yet run against the live API. |

To add a source, write `sources/<name>.mjs` that returns events in the shape below and add it to `SOURCES` in `build.mjs`.

## Event shape

| Field | Meaning |
|---|---|
| `id`, `src` | Unique id and source name |
| `t`, `v`, `borough`, `c` | Title, venue, borough, app category |
| `start`, `end` | New York local time, `YYYY-MM-DDTHH:MM` |
| `lat`, `lng` | Venue location |
| `p` | Ticket price per person in dollars; `0` is free, `null` is unknown (the app hides these) |
| `f` | Service fees per person, estimated at 25% (minimum $3) for Ticketmaster and SeatGeek |
| `m` | Food or drink minimum per person, read from the text; comedy defaults to $8 |
| `k` | Parking per car, estimated by borough: Manhattan $25, Brooklyn $12, Queens and Bronx $8, Staten Island $0 |
| `note`, `est` | Price notes, and whether any part of the price is a guess |
| `url`, `desc` | Event or registration page, and a short description |

The fee, minimum and parking figures are starting estimates in `lib/cost.mjs`. Tune them as you learn real prices.
