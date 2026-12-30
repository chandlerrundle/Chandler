# Virgin Atlantic business-class finder

Searches Virgin Atlantic Flying Club reward seats on many route and date
combinations and records every **Upper Class (business)** result. It covers
Delta and LATAM flights between the US and South America, booked with Virgin
points.

It runs **on your own computer**, in a real Chrome window, logged in to **your**
Flying Club account. Virgin only shows reward seats to logged-in members, so the
script can't run in the cloud.

## Setup (once)

You need Node.js 18+ and Google Chrome.

```bash
cd award-search
npm install
```

The script uses your installed Chrome (`channel: 'chrome'`), so there's no
separate browser download.

## Run

```bash
node search.js
```

1. A Chrome window opens on Flying Club. Log in there, then press **Enter** in
   the terminal. The login is saved in `award-search/chrome-profile/`, so later
   runs usually skip this step.
2. The script searches each route and date, one at a time, waiting 10–20
   seconds between searches.
3. Each search prints a line. Business hits look like:
   `BUSINESS: LA2483 23:15-05:00 50,000 + US$56`

Output files:
- `results.csv`: every business-class flight found
- `all-searches.csv`: every search, with its outcome (`results`, `none`,
  `timeout`, `login`)

### Options

```bash
node search.js --routes ATL-LIM,LIM-ATL          # only these routes
node search.js --from 2027-10-01 --to 2027-11-26 # date range
node search.js --every 2                         # every 2nd day
node search.js --weekdays 1,6                    # only Mondays and Saturdays (0=Sun)
node search.js --pax 1                           # 1 passenger instead of 2
node search.js --stop-after 3                    # stop after 3 business hits
```

Defaults are in `config.json`: 20 routes (ATL, JFK and MIA to and from Lima,
Santiago, Buenos Aires and São Paulo), Sep 1 – Nov 26, 2027, every 4th day,
2 passengers. That's about 440 searches, roughly 2 hours. For a quick first
pass, try:

```bash
node search.js --routes ATL-LIM,LIM-ATL,ATL-SCL,ATL-EZE --every 7
```

Virgin opens dates about 331 days ahead, so a date further out than that
always shows nothing.

## Using it from Claude Code

Open Claude Code **on your computer** in the repository folder and paste:

> Run the Virgin Atlantic award finder in `award-search/`. Run `npm install`
> if `node_modules` is missing, then run `node search.js --routes
> ATL-LIM,LIM-ATL,ATL-SCL,SCL-ATL,ATL-EZE,EZE-ATL --every 3`. When it asks me
> to log in, tell me and wait for me to say I'm done, then press Enter for me.
> When it finishes, read `results.csv` and `all-searches.csv` and tell me:
> which routes have business class for 2 people, on which dates, what it
> costs in points and taxes, and which weekdays come up most. If `results.csv`
> is empty, rerun with `--pax 1` on the routes that had results, and say
> whether single seats exist.

## Notes and limits

- **Searches are slow on purpose.** Hundreds of rapid searches can get your
  Flying Club account flagged or temporarily blocked. Keep the default waits.
  Automated searching may also go against Virgin's website terms, so keep runs
  modest.
- **The page text can change.** The parser reads the visible results page
  (`Flying with … | LA2483` … `Upper Class` … `50,000`). If Virgin redesigns
  the page and every search says `results` but finds 0 flights, the parser
  needs updating. `node test.js` checks it against saved page text.
- **Mixed cabins:** on connecting flights, Virgin shows one Upper Class price
  for the whole trip. Check a hit on the website before transferring points.
- **Seats change fast.** A hit means seats existed at that moment. Book quickly
  or recheck.
