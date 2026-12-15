// Node tests for owner hash, compact chrome, pinch-zoom, and one-screen Settings.
// Never embeds or recovers the production plaintext owner code.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..');
const SALT = '01598bf3f09091063e4f5e1b45eea433';
const HASH = 'dcaec346267add29868b1c4fd5cb41ec379dbaccc472ff4b4f4cfd7183ad787f';
const OLD_SALT = '8cbdc092';
const OLD_HASH = '36a47458';
const PLACEHOLDER = 'MEDI-XXXX-XXXX-XXXX';
const REALISH = /MEDI-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}/g;
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
function read(rel) { return fs.readFileSync(path.join(ROOT, rel), 'utf8'); }
function walk(dir, acc) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === 'node_modules' || ent.name === '.git' || ent.name === 'site') continue;
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(p, acc);
    else if (/\.(js|css|html)$/.test(ent.name)) acc.push(p);
  }
  return acc;
}

const owner = read('public/js/owner-code.js');
const app = read('public/js/app.js');
const html = read('public/index.html');
const css = read('public/css/app.css');
const suite = read('public/css/shared/suite.css');
const sub = read('public/js/native-sub.js');
const sw = read('public/sw.js');
const cap = read('capacitor.config.json');
const land = read('site/index.html');

ok(owner.indexOf("SALT = '" + SALT + "'") > -1, 'public/js/owner-code.js has the new SALT');
ok(owner.indexOf("HASH = '" + HASH + "'") > -1, 'public/js/owner-code.js has the new HASH');
ok(owner.indexOf("TIMED_SALT = '7ae969122a2106b1f8968dac81ed3239'") > -1, 'owner-code.js has the published timed salt');
ok((owner.match(/months: 6/g) || []).length === 25, 'owner-code.js lists 25 six-month timed hashes');
ok((owner.match(/months: 12/g) || []).length === 25, 'owner-code.js lists 25 twelve-month timed hashes');
ok(!owner.includes(OLD_SALT) && !owner.includes(OLD_HASH), 'owner-code.js no longer has the old salt/hash prefix');

const files = walk(path.join(ROOT, 'public'), []).concat([
  path.join(ROOT, 'capacitor.config.json'),
  path.join(ROOT, 'tests', 'owner-code.test.js'),
  path.join(ROOT, 'tests', 'compact-zoom.test.js'),
  path.join(ROOT, 'tests', 'native-sub.test.js')
]);
for (const f of files) {
  const body = fs.readFileSync(f, 'utf8');
  const codes = (body.match(REALISH) || []).filter(c => c !== PLACEHOLDER);
  ok(codes.length === 0, path.relative(ROOT, f) + ' embeds no plaintext MEDI-**** owner code');
  if (!/compact-zoom\.test\.js$/.test(f)) {
    ok(!body.includes(OLD_SALT) && !body.includes(OLD_HASH), path.relative(ROOT, f) + ' has no old salt/hash prefix');
  }
}

const dummySalt = 'compact-zoom-unit-salt';
const dummyCode = 'throw-away-test-vector';
const dummyHash = crypto.createHash('sha256').update(dummySalt + dummyCode.toUpperCase(), 'utf8').digest('hex');
ok(/^[0-9a-f]{64}$/.test(dummyHash), 'throwaway vector hash is 64 hex chars');
ok(dummyHash !== HASH, 'throwaway vector hash is not the production hash');
ok(crypto.createHash('sha256').update(SALT + dummyCode.toUpperCase(), 'utf8').digest('hex') !== HASH, 'throwaway code does not match production hash under the published salt');

ok(/zoomEnabled["']?\s*:\s*true/.test(cap) && /"android"[\s\S]*zoomEnabled/.test(cap) && /"ios"[\s\S]*zoomEnabled/.test(cap), 'capacitor.config.json enables pinch-zoom on iOS and Android');
ok(/"webDir": "public"/.test(cap), 'Capacitor webDir is public (source of truth for native shells)');

const vp = html.match(/<meta name="viewport" content="([^"]+)"/);
ok(vp && !/maximum-scale/i.test(vp[1]) && !/user-scalable\s*=\s*no/i.test(vp[1]) && !/minimum-scale/i.test(vp[1]), 'index.html viewport has no scale lock (' + (vp && vp[1]) + ')');
ok(!/maximum-scale/i.test(land), 'landing viewport has no maximum-scale lock');
ok(!/maximum-scale/.test(app), 'app.js does not inject maximum-scale=1');
ok(!/user-scalable\s*=\s*no/i.test(css + suite + html + app), 'no user-scalable=no in app chrome');
ok(!/touch-action\s*:\s*none/.test(css + suite), 'no touch-action:none that would block pinch');
ok(!/gesturestart|gesturechange|gestureend/.test(app + sub), 'no gesture preventDefault handlers');

ok(/--tbh:44px/.test(suite), 'suite.css tab chrome height is 44px (Fee Desk 1.3.3)');
ok(/\.tabs\.sptabs button\{[^}]*min-height:\s*36px/.test(suite), 'tab buttons are 36px');
ok(/font:14px\/1\.35/.test(suite) || /font:14px\/1\.35/.test(css), '14px settings / body text');
ok(/body\{font-size:calc\(14px \* var\(--app-k\)\)\}/.test(css.replace(/\s+/g, ' ')) || /font-size:calc\(14px \* var\(--app-k\)\)/.test(css), 'body text is 14px × display scale');
ok(/input,select,textarea\{font-size:16px\}/.test(css.replace(/\s+/g, '')), 'form controls are 16px so Safari does not auto-zoom');
ok(/\.ewin \.ewi\{[^}]*font-size:\s*16px/.test(css), 'entry-window inputs are 16px');
ok(/\.sptb,\.tb\{min-height:22px/.test(css.replace(/\s+/g, '')), 'phone toolbar buttons are compact (22px)');
ok(/header\.top\{min-height:calc\(32px/.test(css.replace(/\s+/g, '')), 'phone header is compact (32px)');

ok(/class="card fold"/.test(html) && html.includes('<details class="card fold"'), 'Settings/Resources use collapsible cards');
ok((html.match(/<details class="card[^"]*fold/g) || []).length >= 16, 'enough secondary cards fold so Settings fits a phone screen');
ok(/id="dispCard"/.test(html) && !/id="dispCard"><summary/.test(html.replace(/\s+/g, '')), 'Display stays expanded');
ok(/id="ownerCard"/.test(html) && html.indexOf('id="ownerCard"') < html.indexOf('Owner access'), 'Owner access stays expanded');
ok(/id="spSettings"/.test(html), 'shared Settings block stays expanded');
ok(/id="rFrom"/.test(html) && /<details class="card fold">[\s\S]*id="rFrom"/.test(html), 'History report is a folded secondary section');

ok(/function ownerOk\(\)/.test(sub) && /return ownerOk\(\) \|\| subscribed\(\)/.test(sub), 'native entitled() (ads off) is true for an owner-code match');
ok(/mb-owner-unlock/.test(sub) && /mbsub-change/.test(sub), 'an owner code re-checks the ads (mbsub-change)');
ok(!/mbsub-gate/.test(sub), 'no pay-or-redeem screen at all: the app is free with a bottom banner (Jose, 6 Dec 2026)');

ok(/bl-v13-20261214-url-switch-timed-codes-banner-ads-clinical-resources/.test(sw) && /bl-v13-20261214-url-switch-timed-codes-banner-ads-clinical-resources/.test(app), 'cache/version string bumped');
ok(/js\/owner-code\.js/.test(sw), 'service worker caches owner-code.js');

console.log(fails ? 'FAILS ' + fails : 'ALL PASS');
process.exit(fails ? 1 : 0);
