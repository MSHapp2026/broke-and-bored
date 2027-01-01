# Broke & Bored: Austin (not live yet)

Austin is built here, apart from the live NYC app. Nothing in this folder is published or read by the
app, and NYC's daily update doesn't run it. When we're ready for more cities, see **Plugging it in**.

Started Dec 31, 2026. First build: **105 events** in 8 days (Dec 31 to Jan 7, a quiet holiday week:
UT Austin is on break and the library is closed on New Year's Day).

## Sources (all official, all free)

| Source | What it gives | How | Notes |
|---|---|---|---|
| Austin Public Library | About 220 free events at its branches, two weeks ahead | The library's RSS feed (listed on the city's open data portal as 44yy-i6uq); branch locations from open data (tc36-hn4j) | The feed is cached for days; we always ask for a fresh copy. Online events and the mobile library are left out. |
| City of Austin | Parks events (hikes, ranger walks) and Arts, Culture & Entertainment events (MLK march, New Year's) | Reads austintexas.gov/parks/events and /ace/events, then each event's page | No feed exists, so we read pages politely (a few dozen requests a day). Times come from the listing: the event pages' built-in data showed 3 PM for a 9 AM hike. Locations come from the venue's address (US Census geocoder), or the zip code's center, marked approximate, when it can't be matched. Farmers market listings are skipped (they can show setup times). Races are "free to watch". |
| UT Austin | Public campus events: talks, concerts, exhibits | UT's calendar API (Localist, calendar.utexas.edu/api/2/events) | Only in-person events marked "General Public" with a known place. Exhibits open most days show once, marked "Ongoing". Ticketed events without a listed price are left out. Calendar notices ("Apply: ...") are skipped. |
| Farmers markets | Mueller (Sun 10–2), Sunset Valley (Sat 9–1), Bell in Cedar Park (Sat 9–1) | A short list in `sources/farmers.mjs`, checked on each organizer's own site | **Re-check every few months.** Each entry records the date checked and the wording it was based on. SFC's site lists only Sunset Valley now (no Downtown market). Locations from each market's address (US Census geocoder); Mueller's street isn't in the Census data yet, so it shows as approximate. |
| Ticketmaster, SeatGeek | Paid shows | The same code as NYC, pointed at Austin (25 miles around downtown) | Not included yet: needs the keys, and the storage change for their terms first (see TODO.md). |

Not used: the city's "ACE Events" open dataset (teth-r7k8) lists event **permits** with applicants'
names, not public listings.

## Same rules as NYC

Shared code, not copies (see [../README.md](../README.md)): the build and its safety nets, zip codes,
text rules, farmers markets and Localist calendars in `cities/lib/`; duplicate removal, price reading,
local time, Ticketmaster and SeatGeek in `pipeline/`. The build keeps a source's last good events if it
fails, and refuses to write fewer than 40 events. Prices we only assumed are free are marked
(`af`), so a real seller price wins over them.

Austin-specific: local time is America/Chicago; parking estimates are by zip code (paid mostly
downtown and around UT, free elsewhere); "borough" holds the town name (Austin, Cedar Park, Round Rock...).

## Files

```
cities/austin/
  city.mjs           Austin settings: time zone, center, zip range, parking
  build.mjs          the list of sources; the build itself is ../lib/build.mjs
  test.mjs           8 Austin tests, no network needed (shared rules: ../lib/test.mjs)
  sources/           library, cityevents (city-specific), utaustin and farmers (settings only)
  data/              zips.json and areas.json are saved; events.json and meta.json are built
                     fresh each run and not saved to GitHub (they'd go stale). zips.json has the
                     78 zip codes within 35 miles, from the US Census (npm run zips)
```

Run it:

```bash
cd cities/austin
node --test test.mjs
NODE_USE_ENV_PROXY=1 node build.mjs
```

GitHub runs the tests and a build every Monday and on changes (`.github/workflows/cities.yml`). It
publishes nothing; the built files are kept with each run for 14 days.

## Plugging it in (later)

The data is ready; the app needs to learn about cities:

1. **Data paths:** publish Austin's files at `data/austin/` (events, zips, meta) and have the app load
   the right city's files.
2. **Choosing a city:** a city picker, or pick it from the zip code typed (each city's zips.json says
   which zips it covers).
3. **Time zone:** the app works in New York time (`America/New_York`, and the `nowNY` and `nyEpoch`
   helpers, about a dozen uses); make it the chosen city's.
4. **Words:** "NYC" and "New York" appear about 20 times in the app ("All of NYC", headings, sharing
   text); make them the city's name.
5. **Daily update:** add the Austin build to the morning workflow, writing to `data/austin/`.
6. **Pages and stores:** support page sources, privacy policy (no change in what we collect), store
   listing and screenshots mention NYC.
7. **Before launch in Austin:** re-check the farmers market list; add exact coordinates for markets and
   city venues; consider showing UT exhibits on every day they're open.
