// Statutory (GR 1.2) and designated (GR 1.3) holidays December 2026 - December 2027 match the dates in the AMA Billing Tip
// "After-hours work over statutory holidays: December 2026 - December 2027"
// (https://www.albertadoctors.org/news/publications/billing-tips/after-hours-work-over-statutory-holidays-december-2026-december-2027/).
// Plain Node, no browser. Run: node tests/holidays-ama-2027.test.js
global.window = globalThis;
require('../public/js/report.js');
const R = globalThis.BLR;
let n = 0, fails = 0;
const ok = (c, m) => { n++; if (c) console.log('ok   ' + m); else { fails++; console.log('FAIL ' + m); } };
const AMA = [   // date, day as in the tip, 07:00-22:00 03.01AA modifier in the tip
  ['2026-12-25', 'Christmas Day', 'TST'], ['2026-12-26', 'Boxing Day', 'TST'], ['2026-12-28', 'Designated holiday for Boxing Day', 'TDES'],
  ['2027-01-01', "New Year's Day", 'TST'], ['2027-02-15', 'Family Day', 'TST'], ['2027-03-26', 'Good Friday', 'TST'],
  ['2027-05-24', 'Victoria Day', 'TST'], ['2027-07-01', 'Canada Day', 'TST'], ['2027-08-02', 'Alberta Heritage Day', 'TST'],
  ['2027-09-06', 'Labour Day', 'TST'], ['2027-10-11', 'Thanksgiving Day', 'TST'], ['2027-11-11', 'Remembrance Day', 'TST'],
  ['2027-12-25', 'Christmas Day', 'TST'], ['2027-12-26', 'Boxing Day', 'TST'], ['2027-12-27', 'Designated holiday for Christmas Day', 'TDES'],
  ['2027-12-28', 'Designated holiday for Boxing Day', 'TDES']];
const all = R.holidaysOf(2026).concat(R.holidaysOf(2027)).filter(h => h.date >= '2026-12-01' && h.date <= '2027-12-31');
ok(JSON.stringify(all.map(h => h.date)) === JSON.stringify(AMA.map(a => a[0])), `same ${AMA.length} dates as the AMA table (${all.map(h => h.date).join(', ')})`);
const at = s => R.premCode(Date.parse(s + ':00-06:00'));
for (const [d, name, mod] of AMA) {
  const h = all.find(x => x.date === d);
  ok(h && h.name === name, `${d} is ${name} (${h && h.name})`);
  ok(at(d + 'T07:00') === mod && at(d + 'T21:59') === mod, `${d} 07:00-21:59 → ${mod}`);
  ok(at(d + 'T06:59') === 'TNTA' && at(d + 'T22:00') === 'TNTP', `${d} 00:00-06:59 TNTA, 22:00-23:59 TNTP`);
  if (mod === 'TDES') ok(/December 2026 - December 2027/.test(h.seen || ''), `${d} designation marked as seen in the AMA table`);
}
console.log(fails ? `${fails} of ${n} FAILED` : `ALL PASS (${n})`); process.exit(fails ? 1 : 0);
