#!/usr/bin/env node
// Virgin Atlantic Flying Club reward-seat finder (business / "Upper Class").
// Runs on your own computer in a real Chrome window, logged in to YOUR
// Flying Club account. It searches route x date combinations one at a time,
// slowly, and writes every business-class hit to results.csv.
//
// Usage:
//   node search.js                     # uses routes and dates from config.json
//   node search.js --pax 1             # 1 passenger instead of 2
//   node search.js --routes ATL-LIM,LIM-ATL --from 2027-10-01 --to 2027-11-26 --every 3
//
// First run opens a Chrome window: log in to Flying Club there, then press
// Enter in the terminal. The login is remembered in ./chrome-profile.

const fs = require('fs');
const path = require('path');
const readline = require('readline');

const HERE = __dirname;
const RESULTS = path.join(HERE, 'results.csv');
const LOG = path.join(HERE, 'all-searches.csv');

function args() {
  const a = process.argv.slice(2);
  const get = (k) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : undefined; };
  const cfg = JSON.parse(fs.readFileSync(path.join(HERE, 'config.json'), 'utf8'));
  return {
    routes: (get('--routes') || cfg.routes.join(',')).split(',').map((r) => r.trim()).filter(Boolean),
    from: get('--from') || cfg.from,
    to: get('--to') || cfg.to,
    every: Number(get('--every') || cfg.everyNDays || 1),
    weekdays: get('--weekdays') ? get('--weekdays').split(',').map(Number) : cfg.weekdays || null,
    pax: Number(get('--pax') || cfg.passengers || 2),
    minWait: Number(cfg.minSecondsBetweenSearches || 10),
    maxWait: Number(cfg.maxSecondsBetweenSearches || 20),
    stopAfterHits: Number(get('--stop-after') || cfg.stopAfterHits || 0),
  };
}

function dates(from, to, every, weekdays) {
  const out = [];
  const d = new Date(from + 'T12:00:00Z');
  const end = new Date(to + 'T12:00:00Z');
  for (let i = 0; d <= end; i++, d.setUTCDate(d.getUTCDate() + 1)) {
    if (weekdays && !weekdays.includes(d.getUTCDay())) continue;
    if (!weekdays && i % every !== 0) continue;
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

// Turn the results page text into flights. Each flight block on Virgin's page
// reads like:
//   14:35 ... 21:20  Flying with Delta Air Lines | DL151  ...
//   Economy Classic  Not available  Premium Select  57,500  +US$21  Upper Class  Not available
function parseResults(text) {
  const flights = [];
  const blocks = text.split(/\n(?=\d{1,2} \w{3}\n\d+h \d+m)/);
  for (const b of blocks) {
    const carriers = [...b.matchAll(/Flying with ([^|\n]+?)\s*\|\s*([A-Z0-9]{2}\s?\d{1,4})/g)];
    if (!carriers.length) continue;
    const head = b.slice(0, b.indexOf('Flying with'));
    const clock = head.match(/\b\d{1,2}:\d{2}\b/g) || [];
    const times = clock.length >= 2 ? [null, clock[0], clock[clock.length - 1]] : null;
    const stops = (b.match(/\d+h \d+m\s*\|\s*([^\n]+)/) || [])[1] || '';
    const cabin = (name) => {
      const m = b.match(new RegExp(name + '\\n([^\\n]+)(?:\\n(\\+[^\\n]+))?'));
      if (!m || /not available/i.test(m[1])) return null;
      const pts = m[1].replace(/[^\d]/g, '');
      return pts ? { points: Number(pts), taxes: (m[2] || '').replace(/^\+/, '') } : null;
    };
    flights.push({
      flights: carriers.map((c) => c[2].replace(/\s/g, '')).join('+'),
      airlines: [...new Set(carriers.map((c) => c[1].trim()))].join(' + '),
      depart: times ? times[1] : '',
      arrive: times ? times[2] : '',
      stops: stops.trim(),
      business: cabin('Upper Class'),
      premium: cabin('Premium Select') || cabin('Premium'),
    });
  }
  return flights;
}

async function waitForResults(page) {
  for (let i = 0; i < 45; i++) {
    const t = await page.evaluate(() => document.body.innerText).catch(() => '');
    if (/Password/.test(t) && /Log in/.test(t)) return { state: 'login', text: t };
    if (/Upper Class|Showing \d+ of \d+ flights/.test(t)) return { state: 'results', text: t };
    if (/no flights|there('|’)s a problem|something went wrong|sorry/i.test(t) && i > 5) return { state: 'none', text: t };
    await page.waitForTimeout(1000);
  }
  return { state: 'timeout', text: '' };
}

const ask = (q) => new Promise((res) => {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  rl.question(q, () => { rl.close(); res(); });
});
const csv = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;

async function main() {
  const o = args();
  const { chromium } = require('playwright');
  const ctx = await chromium.launchPersistentContext(path.join(HERE, 'chrome-profile'), {
    channel: 'chrome', headless: false, viewport: { width: 1300, height: 900 },
  });
  const page = ctx.pages()[0] || (await ctx.newPage());

  await page.goto('https://www.virginatlantic.com/en-US/flying-club', { waitUntil: 'domcontentloaded' });
  await ask('\nLog in to Flying Club in the Chrome window if you are not already, then press Enter here... ');

  if (!fs.existsSync(RESULTS)) fs.writeFileSync(RESULTS, 'found_at,route,date,passengers,flights,airlines,depart,arrive,stops,business_points,business_taxes\n');
  if (!fs.existsSync(LOG)) fs.writeFileSync(LOG, 'searched_at,route,date,passengers,outcome,flights_seen,business_flights\n');

  const ds = dates(o.from, o.to, o.every, o.weekdays);
  const total = o.routes.length * ds.length;
  console.log(`\nSearching ${o.routes.length} routes x ${ds.length} dates = ${total} searches, ${o.pax} passenger(s).\n`);
  let n = 0, hits = 0;

  for (const route of o.routes) {
    const [from, to] = route.split('-');
    for (const date of ds) {
      n++;
      const url = `https://www.virginatlantic.com/en-US/flights/search/slice?awardSearch=true&origin=${from}&destination=${to}&departing=${date}&passengers=a${o.pax}t0c0i0`;
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {});
      let r = await waitForResults(page);
      if (r.state === 'login') {
        await ask('Virgin wants you to log in again. Log in in the Chrome window, then press Enter... ');
        await page.goto(url, { waitUntil: 'domcontentloaded' }).catch(() => {});
        r = await waitForResults(page);
      }
      const flights = r.state === 'results' ? parseResults(r.text) : [];
      const biz = flights.filter((f) => f.business);
      const now = new Date().toISOString();
      fs.appendFileSync(LOG, [now, route, date, o.pax, r.state, flights.length, biz.length].map(csv).join(',') + '\n');
      for (const f of biz) {
        hits++;
        fs.appendFileSync(RESULTS, [now, route, date, o.pax, f.flights, f.airlines, f.depart, f.arrive, f.stops, f.business.points, f.business.taxes].map(csv).join(',') + '\n');
      }
      const line = biz.length
        ? `BUSINESS: ${biz.map((f) => `${f.flights} ${f.depart}-${f.arrive} ${f.business.points.toLocaleString()} + ${f.business.taxes}`).join(' | ')}`
        : `${r.state}${flights.length ? `, ${flights.length} flight(s), no business` : ''}`;
      console.log(`[${n}/${total}] ${route} ${date}: ${line}`);
      if (o.stopAfterHits && hits >= o.stopAfterHits) { console.log('\nStopping: hit limit reached.'); n = total; break; }
      const wait = (o.minWait + Math.random() * (o.maxWait - o.minWait)) * 1000;
      await page.waitForTimeout(wait);
    }
    if (o.stopAfterHits && hits >= o.stopAfterHits) break;
  }

  console.log(`\nDone. ${hits} business-class result(s). See ${RESULTS} (hits) and ${LOG} (every search).`);
  await ctx.close();
}

module.exports = { parseResults, dates };
if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
