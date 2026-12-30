# Our week

A calendar for two people, with reminders that reach both phones. It runs as a web page on GitHub Pages and keeps its data in a Google Sheet of your own. There is no server to pay for.

## What it does

- **Calendar:** agenda, day, week and month. Every event is for one of you or for both, each in its own colour, which you can change.
- **Reminders** on each phone, up to two per event, a notice when the other one changes something you do together, and a morning brief. Each of you chooses what you get, and quiet hours.
- **Don't forget:** car service, renewals, subscriptions, birthdays, things with no date yet, and gift ideas. An idea for one of you stays hidden from that person's phone.
- **No signal?** It opens and saves anyway, and catches up later.
- **Moving in and out:** reads the export file from Google Calendar once, and saves everything as a calendar file whenever you like.
- **Two optional links** to other small apps, [Our places](https://github.com/MoHammoudCa/our-places) and [Money](https://github.com/MoHammoudCa/money). Leave their addresses empty in `src/config.js` if you don't have them.

## Adding in one line

The add button opens one text box. Type "dinner fri 8 with rimo" and the app shows what it understood before you save: the day, the time, who it's for and the place. A line with no day, like "fix the car mirror", goes to the list with no date yet.

The box follows plain rules, with no AI, so it's free and works offline. The rules are in `src/lib/quick.js`. They were built from 38 lines the two of us really typed, and `tests/quick.test.mjs` checks every one of them. A bare hour is the part it has to guess: 1 to 7 is the afternoon, 9:15 to 11 the morning, and for 8 and 9 it goes by the title and by what you picked for that title last time. The preview shows AM or PM with one tap to change it.

To make it yours, put your names and the short names of your places in `src/config.js`.

## How a notification gets to a phone

Phones accept notifications from a website through a standard called Web Push. The small script inside your Google Sheet does the sending itself: it seals the message so only that one phone can read it, signs it with a key it made for itself, and hands it to Google's or Apple's delivery service. No extra account or paid service is involved.

- **Android:** open the page in Chrome and press "Turn on notifications".
- **iPhone:** open the page in Safari, tap Share, choose "Add to Home Screen", then open the app from its new icon and press "Turn on notifications". Apple only allows notifications that way, on iOS 16.4 or later.

## Run it

```
npm install
npm run dev
```

Without a sheet connected, the page says so and stops. To connect one, follow the next section.

## Set up the sheet

1. Create a new Google Sheet.
2. Extensions > Apps Script. Make three script files named `Code`, `Push` and `Remind`, and paste the files with those names from this repo's `google` folder into them.
3. At the top of `Code`, put your two names in `PEOPLE`, your site's address in `SITE` and your time zone in `ZONE`.
4. Pick `setup` next to Run and press Run. Google asks you to allow three things: using the sheet, contacting other services (that is how a notification leaves), and running at a set time. Tick every box: with one missing, notifications fail.
5. Project Settings (the gear) > Script Properties > Add script property. Property: `password`. Value: one password the two of you share, 6 characters or more.
6. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone.
7. Copy the web app link (it ends in `/exec`) into `src/config.js`, and put your names there too.

"Anyone" only means the link can be reached without a Google login. The script answers nothing without the password. After 10 wrong tries it stops accepting sign-ins until the next hour. A phone that has signed in keeps a long token and not the password. Changing the password signs every phone out.

If you edit the script later, run `setup` again, then use Deploy > Manage deployments > Edit > New version, so the link stays the same.

## Deploy the site

Push to `main`. The workflow in `.github/workflows/deploy.yml` runs the checks, builds the site and publishes it. Once, in the repo: Settings > Pages > Source > GitHub Actions.

## Checks

`npm test` runs six files:

- `tests/push.test.mjs` compares the script's encryption and signing with Node's own, and has Node play the phone that opens a sealed message.
- `tests/script.test.mjs` runs the whole script against a sheet, a timer and a delivery service that exist only in memory.
- `tests/quick.test.mjs` reads the real lines through the one-line box and compares each with what it meant.
- `tests/events.test.mjs` covers what the script accepts and refuses as an event, repeating events, and two phones where one is offline.
- `tests/remind.test.mjs` runs the script's clock through days and weeks and reads what reaches each phone: reminders, notices, the brief, quiet hours, the clock change in March, and the Inbox.
- `tests/extras.test.mjs` covers Don't forget, calendar files in and out, and what the two links work out.

`npm run test:pages` builds the site and uses it in Chrome the way two phones do, on every page. Set `SHOTS` to a folder to keep a picture of each. Both run before anything is published.

## Adding events from a Claude chat

The sheet has an `Inbox` tab. A Claude chat that can write to the sheet adds one row per event, and the script turns it into an event when either phone opens the app, or within 15 minutes. It writes "added" or the reason it refused in `Status`.

| Column | What goes in it |
|---|---|
| Title | What it is |
| Who | One of the two names, or Together |
| Date | `2027-01-31`. Empty for something with no day yet |
| Start, End | `20:00` or `8:00 PM`. Empty for a whole day; without an end it lasts an hour |
| Repeat | Empty, `daily`, `weekly`, `weekly tue,thu`, `monthly` or `yearly` |
| Until | The last day of a repeating one, or empty |
| Place, Note | Optional |
| Status | Leave empty |

## What is kept where

- **In the sheet:** your events, each phone's address at the delivery service and the two keys that phone gave, and a list of tests with their times. Your notification choices and colours are there too. A deleted event stays as a marked row, so the other phone hears about it.
- **In the script's own settings:** the password and the script's signing key. Neither is in this repo, and neither is ever sent to a phone.
- **On the phone:** who you are, a sign-in token, and a copy of the calendar with any changes not yet sent. Signing out removes the copy.
