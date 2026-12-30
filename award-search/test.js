// Checks the page parser against text copied from real Virgin result pages.
const assert = require('assert');
const { parseResults, dates } = require('./search');

const delta = `Atlanta to Lima
16 Nov
6h 45m  |  Direct
16 Nov
14:35
21:20
Flying with Delta Air Lines | DL151
ATL
LIM
Economy Classic
Not available
Premium Select
57,500
+US$21
Upper Class
Not available
One way for 1 person, inc. taxes, fees and carrier charges
Showing 1 of 1 flights`;

const latam = `Atlanta to Lima
29 Oct
5h 45m  |  Direct
29 Oct
23:15
05:00
Flying with LATAM Airlines | LA2483
ATL
LIM
Economy Classic
20,000
+US$56
Upper Class
50,000
+US$56
30 Oct
6h 45m  |  Direct
30 Oct
14:35
21:20
Flying with Delta Air Lines | DL151
ATL
LIM
Economy Classic
Not available
Upper Class
Not available
Showing 2 of 2 flights`;

let f = parseResults(delta);
assert.strictEqual(f.length, 1);
assert.strictEqual(f[0].flights, 'DL151');
assert.strictEqual(f[0].business, null);
assert.deepStrictEqual(f[0].premium, { points: 57500, taxes: 'US$21' });

f = parseResults(latam);
assert.strictEqual(f.length, 2);
assert.deepStrictEqual(f[0].business, { points: 50000, taxes: 'US$56' });
assert.strictEqual(f[0].depart, '23:15');
assert.strictEqual(f[1].business, null);

assert.deepStrictEqual(dates('2027-10-01', '2027-10-10', 4, null), ['2027-10-01', '2027-10-05', '2027-10-09']);
assert.deepStrictEqual(dates('2027-11-01', '2027-11-14', 1, [1]), ['2027-11-01', '2027-11-08']);

console.log('All parser tests passed.');
