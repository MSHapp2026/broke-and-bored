# Broke & Bored

Find New York City events you can actually afford. Enter a budget, a zip code, when you're free and how many people are going, and the app shows nearby events whose real total cost (ticket, fees, drink minimums and parking) fits.

## What's here

| Path | What it is |
|---|---|
| `index.html` | The app: one page, shared by the website and the phone apps |
| `src/native.js` | Phone-only features: location, add to calendar, in-app browser, status bar, splash |
| `android/`, `ios/` | The Android and iPhone projects (Capacitor 9) |
| `assets/` | Icon and splash sources for the phone apps (`npm run assets` regenerates every size) |
| `data/` | Events, zip code centers and build info that the app loads |
| `pipeline/` | The scripts that pull events and estimate costs ([details](pipeline/README.md)) |
| `.github/workflows/refresh.yml` | Runs the pipeline every morning and publishes the app to GitHub Pages |
| `.github/workflows/apps.yml` | Builds the Android test app and checks the iPhone app compiles |

## Setup on GitHub

1. Settings > Pages > Source: choose **GitHub Actions**.
2. Optional: add a `TICKETMASTER_API_KEY` secret under Settings > Secrets and variables > Actions to include concerts, comedy, theater and sports.
3. Actions > Refresh events > **Run workflow** to publish the first time. After that it runs every morning.

## Run locally

```bash
cd pipeline && npm run build && cd .. && python3 -m http.server 8000
```

Then open http://localhost:8000.

## Phone apps

Needs Node 24 or later.

```bash
npm install
npm run sync      # copy the web app into android/ and ios/
npm run android   # open in Android Studio
npm run ios       # open in Xcode (Mac only)
```

The phone apps load fresh events from https://brokeandbored.app/data/ and fall back to the copy bundled at build time when offline or before the site is live.
