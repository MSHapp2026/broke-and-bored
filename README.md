# Broke & Bored

Find New York City events you can actually afford. Enter a budget, a zip code, when you're free and how many people are going, and the app shows nearby events whose real total cost (ticket, fees, drink minimums and parking) fits.

## What's here

| Path | What it is |
|---|---|
| `index.html` | The app: one page, shared by the website and the phone apps |
| `src/native.js` | Phone-only features: location, add to calendar, Friday reminder, in-app browser, status bar, splash |
| `android/`, `ios/` | The Android and iPhone projects (Capacitor 9) |
| `assets/` | Icon and splash sources for the phone apps (`npm run assets` regenerates every size) |
| `data/` | Events, zip code centers and build info that the app loads |
| `pipeline/` | The scripts that pull events and estimate costs ([details](pipeline/README.md)) |
| `.github/workflows/refresh.yml` | Runs the pipeline every morning and publishes the app to GitHub Pages |
| `.github/workflows/apps.yml` | Builds the Android test app and checks the iPhone app compiles |

## Live site

https://brokeandbored.app (served by GitHub Pages; the old mshapp2026.github.io/broke-and-bored address forwards here, and so does brokebored.com)

## How it runs on GitHub

- **Refresh events** runs every morning at 5:13 AM New York time (6:13 in summer): it pulls new events, saves them to `data/` and republishes the site. It also runs when the app, its pages or the pipeline change, and by hand from Actions > Refresh events > **Run workflow**.
- **Build apps** builds the Android test app (download it from the run's Artifacts) whenever app files change. Its iPhone check runs only by hand (Actions > Build apps > **Run workflow**), because GitHub hasn't been giving this account a Mac.
- **Dependabot** checks monthly whether the workflows' building blocks are out of date, and watches the app's code packages for security problems. Either way it opens a pull request with the fix.

Settings already in place: Pages source is GitHub Actions, custom domain brokeandbored.app with HTTPS enforced. To add concerts, comedy, theater and sports, add a `TICKETMASTER_API_KEY` secret under Settings > Secrets and variables > Actions.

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

The phone apps load fresh events from the live site's `data/` folder and fall back to the copy bundled at build time when offline or before the site is live.
