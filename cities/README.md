# More cities (not live yet)

Each city here is built apart from the live NYC app: nothing in `cities/` is published or read by the
app, and NYC's daily update doesn't run it. When we're ready to add cities, see the plug-in steps in
each city's README.

| City | Folder | Status |
|---|---|---|
| Austin | [austin/](austin/README.md) | Built Dec 31, 2026 |
| Los Angeles | [los-angeles/](los-angeles/README.md) | Built Jan 1, 2027 |

## How a city is organized

```
cities/
  lib/                 code every city shares (tested in lib/test.mjs)
    build.mjs          the build: sources, safety nets, parking, town names, duplicates, minimums
    zips.mjs           zip codes and town names from the US Census (same files for every city)
    text.mjs           reading event text: sign-up wording, categories, prices, entities
    markets.mjs        farmers markets from a hand-checked list
    localist.mjs       university and civic calendars on Localist (UT Austin, USC, ...)
    geo.mjs            distances and nearest zip code
    geocode.mjs        exact locations from street addresses (US Census geocoder)
    http.mjs           polite fetching: who we are, pauses, retries on network errors
  <city>/
    city.mjs           settings: time zone, center, ticket-seller radius, zip range, parking
    build.mjs          the list of sources
    sources/           what only this city has (its library, parks, campuses, markets)
    test.mjs           tests for this city's sources
    README.md          sources, what's special, and the plug-in steps
    data/              zips.json and areas.json (saved); events.json and meta.json (built, not saved)
```

Shared with NYC, in `pipeline/`: duplicate removal (`lib/dedupe.mjs`), prices and fees (`lib/cost.mjs`),
local time (`lib/time.mjs`), Ticketmaster and SeatGeek (`sources/`).

## Rules every city follows

These come from mistakes we found and fixed, and each has a test:

- **Official sources only**, free to use, and nothing with people's personal details (Austin's permit
  dataset listed applicants' names, so it isn't used). Sites that block automated reading are left
  alone (LA Public Library).
- **Prices from the price field** when a source has one ("Buy tickets here" is not a price); "$0 – $7"
  is $7 and "adults $20, children free" is $20.
- **Never guess a price.** No price found means "assumed free" (`af`) only where events are nearly
  always free (libraries, parks, campus events open to the public); a ticket seller's real price wins.
  Fines, parking and vendor fees on a page are never read as ticket prices.
- **Whole words** for categories ("start" is not "art", "transportation" is not "sport").
- **Local time from the time zone**, never a fixed offset from UTC; times from the field a source
  shows people, not hidden page data or schedule lists that disagreed with it. Only dates a source
  actually lists; nothing is guessed.
- **Sign-up notes only when sign-up is needed** ("no reservation required" is not a sign-up).
- **Show something once**: exhibits open most days appear once, marked "Ongoing"; repeat showings of
  an event aren't doubled; farmers markets come from one list, not also from city calendars.
- **Fresh data**: ask feeds for a fresh copy, and don't save built events to GitHub.
- **Exact locations** from addresses where we can (US Census geocoder); otherwise say the location is
  approximate (the center of its zip code). Events outside the city's area are left out.
- **Safety nets**: a failed source reuses its last good events; too few events keeps the old data.
- **Docs match what's built**: counts and claims in each README are checked against a real build.

## Run

```bash
cd cities/lib && npm test
cd cities/austin && npm test && npm run zips && npm run build
```

The "Cities (not live yet)" workflow tests every city and builds it every Monday and on changes. It
publishes nothing; each city's built files are kept with the run for 14 days.
