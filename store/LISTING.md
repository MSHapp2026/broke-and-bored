# Broke & Bored: store listing kit

Draft text and answers for App Store Connect and Google Play Console. Copy each block into the field it names. Items in [BRACKETS] need your details.

This describes the launch version. Every feature it mentions is built, including your current location and add to calendar.

**Check before you submit:** the description and the Apple review notes below name Ticketmaster. That is only true once a ticket source (Ticketmaster or SeatGeek) is live in the app. If neither is live yet, use the "no ticket source yet" versions given under each.

## Names and short text

| Field | Limit | Text | Length |
|---|---|---|---|
| App name (both stores) | 30 | Broke & Bored | 13 |
| Apple subtitle | 30 | NYC events that fit your budget | 31: **too long**, use the next row |
| Apple subtitle (use this) | 30 | Fun in NYC on any budget | 24 |
| Google short description | 80 | Free and cheap NYC events that fit your budget, with fees and extras included. | 78 |
| Apple promotional text | 170 | Set a budget, enter your zip code and see what you can actually afford in NYC today or this weekend. Real totals include fees, drink minimums and parking. | 154 |

### Apple keywords (100 characters, commas, no spaces)

```
free,cheap,events,nyc,things to do,weekend,tonight,budget,concerts,comedy,parks,date,deals,new york
```

Apple already searches the app name and subtitle, so these words don't repeat "broke", "bored" or "fun".

## Description (both stores)

```
Broke & Bored finds things to do in New York City that you can actually afford.

Tell it your budget, from free to $100, your zip code and when you're free. It shows nearby events whose real total cost fits. That's the ticket plus service fees, drink or food minimums, and parking if you're driving. No more $10 shows that turn into $30 at checkout.

WHAT YOU GET
• Budget first: Free, $5, $10, $20 or any amount up to $100
• Real totals: fees, minimums and parking included, with estimates clearly marked
• Going with friends? Totals for 2, 3 or 4 people
• Today, this weekend or the whole week
• Distance from any NYC zip code, or your current location
• "Just over budget" picks when you could stretch a little
• Save events and searches for later, with no account, email or phone number
• Share an event or a search with friends in a tap, in any messaging app
• Add events to your calendar
• Optional Friday reminder with what's free near you that weekend
• Hundreds of free events: park tours, fitness classes, holiday markets, kids' programs, concerts and more

WHERE THE EVENTS COME FROM
NYC Parks public events, year-round farmers markets and Ticketmaster concerts, comedy, theater and sports, refreshed every morning. All five boroughs are covered.

PRIVATE BY DESIGN
No account, no ads, no tracking. Your settings and saved events stay on your phone.

Prices come from organizers and can change. Always check the event page before you go. Found a wrong price? Tell us at support@brokeandbored.app.
```

No ticket source yet? Replace the "WHERE THE EVENTS COME FROM" paragraph with:

```
NYC Parks public events and year-round farmers markets, refreshed every morning. All five boroughs are covered.
```

If SeatGeek is live instead of (or as well as) Ticketmaster, name the one(s) that are live.

## Categories

| Store | Primary | Secondary |
|---|---|---|
| Apple | Lifestyle | Entertainment |
| Google | Events | none |

## Links and contact

| Field | Value |
|---|---|
| Support URL | https://brokeandbored.app/support.html |
| Privacy policy URL | https://brokeandbored.app/privacy.html |
| Marketing URL (optional) | https://brokeandbored.app |
| Support email | support@brokeandbored.app (forwards to your Gmail) |
| Copyright (Apple) | © 2027 Mir Hossain |

## Apple: App Privacy ("nutrition label")

Answer **"No, we do not collect data from this app."** The result shows as **Data Not Collected**. This holds because:

- There are no accounts, analytics, ads or crash-reporting tools.
- Location is used only on the phone to work out distances and is never sent anywhere. Apple doesn't count data that stays on the device as collected.
- Settings and saved events are stored only on the device.

If you later add analytics, crash reporting, accounts or synced saves, these answers must be updated before that release.

## Google: Data safety form

| Question | Answer |
|---|---|
| Does your app collect or share any of the required user data types? | **No** |
| Is all of the user data collected by your app encrypted in transit? | Not applicable (no data collected); the app only downloads event lists over HTTPS |
| Do you provide a way for users to request that their data be deleted? | Not applicable; nothing is stored off the device |

Google also doesn't count data that's processed only on the device and never sent off it, so on-device location use isn't "collected".

## Location permission text (iPhone)

`NSLocationWhenInUseUsageDescription`:

```
Broke & Bored uses your location to show events near you. It stays on your phone and is never sent anywhere.
```

## Age rating

Both stores ask about content. The app shows real event listings, and some mention bars, drink minimums and 21+ shows.

| Question | Answer |
|---|---|
| Alcohol, tobacco or drug use or references | **Infrequent / mild** (event listings mention bars and drink minimums) |
| Violence, sexual content, profanity, horror, gambling, medical | None |
| User-generated content or chat | No |
| Unrestricted web access | No (event links open in the browser) |

Expect **Apple 13+** and **Google "Teen"** because of the alcohol references. If you'd rather target all ages, the app would need to hide 21+ and bar events, which removes a lot of comedy and nightlife.

## Screenshots needed

| Store | Size | How many |
|---|---|---|
| Apple, 6.9" iPhone | 1320 × 2868 px | 3 to 10 (aim for 5) |
| Google, phone | 1080 × 1920 px or larger, 9:16 | 2 to 8 (aim for 5) |
| Google, feature graphic | 1024 × 500 px | 1 |

### Planned screenshots, each with a caption above the phone

1. **"What can you do with $10?"** The home screen with the $10 budget and results.
2. **"The real total, before you go"** An event's cost breakdown: ticket, fees, minimum, parking.
3. **"Free things, all over NYC"** The Free filter with a long list of free events.
4. **"Bring your friends"** Totals for 3 people.
5. **"Save it for the weekend"** The Saved list.

Done: `store/screenshots/ios/` (1320 × 2868) and `store/screenshots/android/` (1080 × 1920), plus `store/feature-graphic.png`. Upload them in order 1 to 5. They are real captures of the app with real events; rebuild them any time with `node brand/scripts/screenshots.mjs` (dates in them come from the data on the day you run it).

## Review notes for Apple (App Review Information)

```
Broke & Bored needs no login. To test: enter NYC zip code 10001, set the budget to $10 and tap any event to see its cost breakdown. Event data comes from NYC Open Data and the Ticketmaster Discovery API and refreshes daily.
```

No ticket source yet? End it with "Event data comes from NYC Open Data and refreshes daily." instead.
