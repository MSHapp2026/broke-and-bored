# Broke & Bored: Los Angeles (not live yet)

Los Angeles is built here, apart from the live NYC app, on the code every city shares
([../README.md](../README.md)). Nothing here is published or read by the app yet.

Started Jan 1, 2027. First build: **153 events** in 8 days (Dec 31 to Jan 7): 32 from Cultural Affairs
and 121 farmers market days. USC had none that week (winter break; its public events start Jan 13).

## Sources (all official, all free)

| Source | What it gives | How | Notes |
|---|---|---|---|
| LA Cultural Affairs (culture.lacity.gov) | The city's cultural centers and partner museums, theaters and festivals: exhibits, tours, classes, concerts | The site map lists every event page (about 400); each page is read one at a time | No feed exists; the site's crawler rules allow event pages. **Time comes from the page's Time field**: the schedule list showed 2:00 AM for a 2 PM class. **Only listed dates are used**: a run "October through May" that lists only May 22 shows only May 22. **Price only from the Cost field**: "Buy tickets here" isn't a price, so those events are left out; "$0 – $7" shows as $7. Venues outside the area (the DCA lists some in Riverside) are left out. |
| LA County farmers markets | About 140 certified markets with their days and hours | The county Agricultural Commissioner's directory (locator.lacounty.gov/acwm), read fresh each build | The county certifies every market, so this list is official and current: no hand-made list to go stale. Handles seasonal markets (Apr–Oct), campus markets (off in summer), monthly ones (4th Sunday), two-day markets, and typos ("Year Rpund", an end time before the start). SNAP isn't listed by the county, so we don't claim it. |
| USC (calendar.usc.edu) | Public talks, exhibits and performances on campus | USC's Localist calendar API (shared code) | Only events USC tags for **"Neighbors"** (the public). One of USC's servers sends an incomplete certificate chain; the shared fetch retries, and GitHub's build uses the system's certificate list. |
| Ticketmaster, SeatGeek | Paid shows | The same code as NYC, 25 miles around City Hall | Not included yet: needs the keys and the storage change for their terms (see TODO.md). |

**Exact locations:** venue and market addresses are placed with the US Census geocoder (shared code), so
the map and distances are right. When an address can't be matched, the zip code's center is used and
the event says "Location approximate" (2 of 121 market days in the first build).

### Checked and not used

- **LA Public Library (lapl.org):** its website blocks automated reading (a "checking your browser"
  page), so it's left alone. To do: ask LAPL whether they offer an events feed.
- **City Calendar (calendar.lacity.org):** its "Free" feed hasn't had a new event since December 2025.
- **LA County Library:** no events feed found yet.
- **LA City Recreation and Parks (laparks.org):** its events page now lives on another site
  (recreation.parks.lacity.gov), not checked yet.

## What's specific to LA

- Local time is America/Los_Angeles.
- Zip codes: the 314 within 30 miles of City Hall (from the Census). That reaches parts of Orange
  County (Anaheim, Garden Grove); people there can search, though our LA sources don't cover
  Orange County itself.
- "Borough" holds the town (Long Beach, Pasadena, Santa Monica...). Inside the City of Los Angeles it
  says "Los Angeles" for now: Census files don't name neighborhoods. A later step could name them
  (Hollywood, Silver Lake, Venice).
- Parking estimates by zip code: paid mostly downtown, Hollywood, Westwood, around USC and the beach
  cities' centers (`city.mjs`).
- A build takes about 9 minutes: it reads every DCA and county market page politely, with pauses.

## Files

```
cities/los-angeles/
  city.mjs           settings: time zone, center, ticket-seller radius, zip range, parking
  build.mjs          the list of sources (the build itself is ../lib/build.mjs)
  test.mjs           8 tests with the real cases above, no network needed
  sources/           culture (Cultural Affairs), markets (county directory), usc (settings only)
  data/              zips.json and areas.json (saved); events.json and meta.json (built, not saved)
```

```bash
cd cities/los-angeles
npm test
npm run build
```

## Plugging it in (later)

The same steps as Austin ([../austin/README.md](../austin/README.md#plugging-it-in-later)): the app
needs a city choice, the city's time zone and name in its wording, the daily update needs the LA
build, and the store and support pages need to mention LA. Before launch: ask LAPL about a feed, and
consider neighborhood names.
