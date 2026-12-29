# Broke & Bored: launch checklist

Status as of Dec 19, 2026. ✅ done · 🟡 in progress · ⏳ waiting on you · ⬜ not started

## Done

| # | Item | Notes |
|---|---|---|
| ✅ | Market research | No app is built around "enter your budget, see what fits, all costs included". Closest: Eventbrite and Shindig (price filters), The Skint and forfree.nyc (NYC free event lists), YourNightOut (budget-based night plans). |
| ✅ | Prototype | Working app with budget, zip code, dates, party size, fees, minimums, parking, saved events. |
| ✅ | Real NYC event data | Daily pipeline: NYC Parks (about 300 events a week, mostly free) and year-round farmers markets (about 35 a week) plus prices, fee estimates and NYC zip code distances. |
| ✅ | 3.1 Name | **Broke & Bored.** No app or trademark conflicts found. Out for Ten ruled out (sounds like the Outta-ten app). |
| ✅ | Rename | App, code and READMEs say Broke & Bored. |
| ✅ | 10. Privacy policy and support pages | Live at brokeandbored.app/privacy.html and /support.html. Run by Mir Hossain (individual). Covers location, calendar and the Friday reminder. Still to fill in on launch day: [DATE OF LAUNCH]. Not legal advice: have someone review if you form a company. |
| ✅ | 9. Icon and colors | **Bored coin** on Tomato & Lemon. Exported in `brand/icon/`: App Store 1024, Google Play 512, Android adaptive layers, web icons. Source and export script: `brand/scripts/icon.mjs`. In the app header, browser tab and iPhone home screen. |
| ✅ | 3.2 Domains and email | **brokeandbored.app** (main) and **brokebored.com** (forwards to it), registered at Cloudflare. Locked, owner details private, DNSSEC on, Cloudflare two-factor sign-in on. Website records point to GitHub Pages (grey cloud, DNS only). Email: hello@ and support@brokeandbored.app forward to your Gmail (receive only); SPF, DKIM and DMARC "reject" block fake senders. brokebored.com: 301 redirect to the same page on brokeandbored.app, TLS 1.2 minimum, marked as sending no email. Checked Dec 16, 2026. |
| ⏳ | Renew the domains | **Auto-renew is off (your choice).** Both expire **Dec 15, 2027**. Renew by hand in Cloudflare > Domain Registration > Manage Domains before then (aim for Nov 2027), or turn auto-renew on. If brokeandbored.app lapses, the website, the apps' daily events and the support email all stop. |
| ✅ | 4. Account type | **Individual** for now (decided Dec 15). Your legal name shows as the seller. Form an LLC later if the app makes money; Apple can convert, Google needs a new account and an app transfer. |
| ✅ | Friday reminder | Opt-in setting in the phone apps: every Friday at 4 PM, "54 free things near 11211 this weekend". Scheduled on the phone itself (no server, nothing collected, store privacy answers unchanged). Tapping it opens this weekend's list. |
| ✅ | 8. Native apps (first build) | Capacitor 9 iPhone and Android projects. Use my location, add to calendar (phone's own calendar screen), ticket pages in an in-app browser, coin icon and splash in every size, permission texts. Android test APK built and checked. iPhone build checked Dec 17, 2026: builds cleanly on GitHub's Mac (simulator build, no signing yet). |
| ✅ | 12. Screenshots and feature graphic | 5 iPhone (1320 × 2868) and 5 Android (1080 × 1920) screenshots in `store/screenshots/`, Google feature graphic `store/feature-graphic.png`. Built from the real app by `brand/scripts/screenshots.mjs`. |
| ✅ | 1. GitHub | Repo **MSHapp2026/broke-and-bored** (public, all rights reserved via LICENSE). Your account: two-factor sign-in on, email alerts for failed workflows. Repo: About box, topics and social preview set; Wiki and Projects tabs off; `main` protected from deletion and force pushes. Website live at https://brokeandbored.app (custom domain, HTTPS enforced) with link previews and a 404 page. **Refresh events** runs daily at 5:13 AM NY: runs 21 tests (prices, fees, hours, SeatGeek, duplicates), rebuilds events, keeps a source's last good events if it comes back empty (and fails so you get an email), then publishes. **Build apps**: Android on every app change (cached downloads); iPhone by hand only. Dependabot: monthly workflow updates plus security alerts and fixes; secret scanning and push protection on. Checked Dec 16, 2026. |
| ✅ | Marketing plan | `store/MARKETING.md`: college first (3 pilot campuses), aimed at the late-January spring semester, about $155–255 for 3 months. |
| ✅ | Full review (Dec 19) | Rechecked all code, pages and docs. Fixed: fonts now served from our own site (no requests to Google, matching the privacy policy); a farmers market rule that read "of each month" as Monday; markets shown as open on Christmas and New Year's Day; NYC Parks listings that end "before" they start; three rare price-reading mistakes; outdated statements about event sources. |
| ✅ | Saved searches and sharing (Dec 29) | Save a search on the phone (no account, email or phone number); tap it to get back to it. Share an event, a search or the app itself through the phone's share sheet; the link opens the same event or search for the friend. The app never reads contacts. Privacy policy, support page and store text updated. Also fixed: an NYC Parks show listed its $35 price on one date only, so the other dates showed as free. |
| ✅ | 11–13. Store listing kit | `store/LISTING.md`: name, subtitle, keywords, description, categories, App Privacy and Data safety answers, age rating, screenshot plan, review notes. |

## Waiting on you

| # | Item | What to do | Cost |
|---|---|---|---|
| ⏳ | 2. Ticketmaster key | Sign up at developer.ticketmaster.com with **hello@brokeandbored.app** (they refuse Gmail). Company: Broke & Bored, website https://brokeandbored.app, leave affiliate ID blank. **Status Dec 16:** sign-up never sent a verification email (Cloudflare log shows nothing from Ticketmaster; Cloudflare checked and fine). Wrote to developer support (contact form / devportalinquiry@ticketmaster.com) from Gmail; waiting for a reply (about 24 hours). **Dec 17:** signing up again says the email "already exists", but password resets send nothing either, so their emails are failing on their side; sent a follow-up asking them to activate it by hand. **SeatGeek (backup):** account created Dec 17 with hello@ (their verification email arrived fine), now pending SeatGeek's approval; once approved, register the app and save its Client ID as `SEATGEEK_CLIENT_ID`. **Our side is built (Dec 17):** SeatGeek source, cross-source duplicate check (keeps the cheaper listing), workflow secret wiring, 6 new tests (18 total). Then add the Consumer Key as repo secret `TICKETMASTER_API_KEY` (GitHub > Settings > Secrets and variables > Actions). Backup or addition: SeatGeek (`SEATGEEK_CLIENT_ID`). | Free |
| ⏳ | Social handles | Grab @brokeandbored on Instagram and TikTok (first step of `store/MARKETING.md`). | Free |
| ⏳ | 5. Apple Developer Program | developer.apple.com/programs | $99/yr |
| ⏳ | 6. Google Play Console | play.google.com/console. Line up 12 testers for the required 14-day closed test. | $25 once |
| ⏳ | 7. Cloud iPhone builds | You're on Windows, so iPhone builds run in the cloud. **GitHub's Mac now works:** the iPhone test build passed on Dec 17, 2026 in about 3 minutes (run it by hand: Actions > Build apps > Run workflow). Once your Apple account is approved: add signing and send builds to TestFlight from the same workflow. Fallback if GitHub's Macs get stuck again: codemagic.io (free, 500 Mac minutes a month). | Free tier |

## Claude does next, once unblocked

| # | Item | Blocked on |
|---|---|---|
| ⬜ | Test Ticketmaster and/or SeatGeek with the real key, tune prices | 2. Key |
| ⬜ | When SeatGeek goes live: first live run (check SeatGeek's price includes or excludes fees, so fees aren't counted twice; check the duplicate matching on real listings), then name SeatGeek in support.html, privacy.html and store/LISTING.md | SeatGeek approval |
| ⬜ | 14. Tax and banking | Only if you charge money |
| ⬜ | Release signing: Android upload key, iPhone certificates | 5, 6 |
| ⬜ | 15. Beta: TestFlight and Google closed test | 5, 6 |
| ⬜ | 16. Submit for review | 15 |

## Later (after launch)

| # | Item | Notes |
|---|---|---|
| ⬜ | Email you can send from | hello@ and support@ only receive (Cloudflare forwarding). Before launch, or when users start writing in, add a mailbox that can send as support@brokeandbored.app: Zoho Mail (free plan, 1 user) or Google Workspace (about $7/month). Either works alongside the Cloudflare setup; its DNS records must be added next to the existing ones. |
| ⬜ | Hosting if the app grows | GitHub Pages has a soft limit of about 100 GB a month (roughly 600,000 app opens, at about 150 KB of event data each). If traffic approaches that, or you want the code private, move hosting to Cloudflare Pages (free, same domain). |
| ⬜ | Affiliate ticket links | **Plan:** earn a commission when someone buys tickets through the app's "Get tickets" button. The app already sends people to ticket pages, so the change is adding the affiliate tracking to those links. **Ticketmaster:** affiliate program (runs through an affiliate network such as Impact). Apply once the app is live with some users, since they review traffic. Check that its terms allow use inside an app alongside the Discovery API. **Eventbrite:** check its current partner or affiliate options, and whether events can be pulled in at all (its public event search API was shut down years ago). **Rules to follow:** say plainly that the app may earn from ticket links (FTC disclosure, in the app and the store text); update the privacy policy to mention partner links; prices shown must stay the same with or without the affiliate link. **Apple and Google:** allowed, because the tickets are for real-world events, so no in-app payment rules apply. **Money:** paid by the affiliate network, which asks for a tax form (W-9) and bank details, not the app stores. |
| ⬜ | Campus events (plan: January, before spring semester) | **Checked Dec 17, 2026.** **NYU** (events.nyu.edu RSS, LiveWhale): works and is the best by far, about 400 events tagged "Open to the Public" through May, many also tagged "Free"; needs filtering (drop exam periods, deadlines, all-day notices) and a location for the many events with no map point. **Brooklyn College** (brooklyn.edu/events iCal): works; a few public concerts and performances a month mixed with admin and online sessions, so filter by category. **Baruch** (baruch.event.cuny.edu/ical/upcoming.ics, Coursedog): works, but 66 of 70 entries are academic-calendar dates; recheck once the spring semester starts. **Hunter**: refuses automated access (HTTP 403); ask its web team for a feed. **The New School**: bot protection blocks automated access; skip. The daily build runs on GitHub's servers, so each feed must also be tested from there. |
| ⬜ | More free events: libraries | NYPL, Brooklyn and Queens libraries run thousands of free programs but publish no data feed. After launch, email each one's communications team and ask for an events feed (more reliable than reading their web pages). |
| ⬜ | Museum free hours | Many NYC museums have free or pay-what-you-wish times. Guides disagree, so add only after checking each museum's own site, and recheck every few months. |
