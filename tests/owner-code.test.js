// Node tests for public/js/owner-code.js (no browser). Run: node tests/owner-code.test.js
// Verifies hash-only owner redeem. Never embeds or recovers the production plaintext code.
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'public', 'js', 'owner-code.js'), 'utf8');
const wpSrc = fs.readFileSync(path.join(ROOT, 'public', 'js', 'web-preview.js'), 'utf8');
const html = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
const land = fs.readFileSync(path.join(ROOT, 'site', 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(ROOT, 'public', 'sw.js'), 'utf8');
const PLACEHOLDER = 'MEDI-XXXX-XXXX-XXXX';
const SALT = '8cbdc092dff936f7bbf5327b24381531';
const HASH = '36a47458b18510ffdbe9835ba27ccc2a98e8587105fc4a72f3c7ea410fa98465';
const REALISH = /MEDI-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}/g;
function plaintextCodes(s) {
  return (String(s).match(REALISH) || []).filter(c => c !== PLACEHOLDER);
}
function memStore(seed) {
  const d = Object.assign({}, seed || {});
  return {
    getItem(k) { return Object.prototype.hasOwnProperty.call(d, k) ? d[k] : null; },
    setItem(k, v) { d[k] = String(v); },
    removeItem(k) { delete d[k]; },
    _d: d
  };
}
function loadOwner(store) {
  const g = {
    crypto: { subtle: crypto.webcrypto.subtle },
    TextEncoder, Date, console, URLSearchParams,
    localStorage: store || memStore()
  };
  vm.runInNewContext(src, g);
  return { g, O: g.MBOwner, store: g.localStorage };
}
function loadPreview(opts) {
  opts = opts || {};
  const store = opts.store || memStore();
  const g = {
    crypto: { subtle: crypto.webcrypto.subtle },
    TextEncoder, Date, console, URLSearchParams,
    localStorage: store,
    location: { pathname: opts.pathname || '/web/', search: opts.search || '' }
  };
  vm.runInNewContext(src, g);
  vm.runInNewContext(wpSrc, g);
  return { g, O: g.MBOwner, W: g.MBWebPreview, store };
}
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  const { O } = loadOwner();
  ok(!!O, 'MBOwner is exported');
  ok(O.SALT === SALT, 'salt is the published constant');
  ok(O.HASH === HASH, 'hash is the published constant');
  ok(O.KEY === 'mb.owner.v1', 'owner grant is stored at mb.owner.v1');
  ok(O.PLACEHOLDER === PLACEHOLDER, 'placeholder is MEDI-XXXX-XXXX-XXXX');
  ok(O.normalize('  medi-xxxx-xxxx-xxxx  ') === PLACEHOLDER, 'normalize trims and uppercases');
  ok(O.normalize(null) === '', 'normalize of null is empty');

  ok(!(await O.verify('')), 'empty code is rejected');
  ok(!(await O.verify(PLACEHOLDER)), 'placeholder is rejected against the production hash');
  ok(!(await O.verify('not-a-code')), 'unrelated string is rejected');
  ok(!(await O.verify('medi-0000-0000-0000')), 'a well-formed dummy code is rejected against the production hash');

  const dummySalt = 'owner-code-unit-salt';
  const dummyCode = 'unit-vector-not-a-store-code';
  const dummyHash = crypto.createHash('sha256').update(dummySalt + dummyCode.toUpperCase(), 'utf8').digest('hex');
  ok(await O.verify('  ' + dummyCode + '  ', { salt: dummySalt, hash: dummyHash }), 'injectable salt+hash accepts a trimmed/uppercased vector');
  ok(!(await O.verify('unit-vector-wrong', { salt: dummySalt, hash: dummyHash })), 'injectable salt+hash rejects a mismatch');

  const hex = await O.hashOf('  abc  ', 's');
  const expectHex = crypto.createHash('sha256').update('sABC', 'utf8').digest('hex');
  ok(hex === expectHex, 'hashOf is SHA-256 of salt + normalized code');

  const store = memStore();
  const loaded = loadOwner(store);
  ok(!loaded.O.hasAccess(store), 'no grant before redeem');
  const bad = await loaded.O.redeem('nope', { salt: dummySalt, hash: dummyHash, store });
  ok(!bad.ok && !loaded.O.hasAccess(store), 'failed redeem does not persist');
  const good = await loaded.O.redeem('  ' + dummyCode + '  ', { salt: dummySalt, hash: dummyHash, store });
  ok(good.ok && loaded.O.hasAccess(store), 'successful redeem grants access on that store');
  const rec = JSON.parse(store.getItem('mb.owner.v1'));
  ok(rec && rec.v === 1 && rec.granted === true && typeof rec.at === 'string', 'persisted record is {v,granted,at}');
  ok(loaded.O.hasAccess(store), 'hasAccess stays true after redeem (permanent on this device)');
  loaded.O.clearForTests(store);
  ok(!loaded.O.hasAccess(store), 'clearForTests removes the grant (tests only)');

  const prodFiles = [
    'public/js/owner-code.js', 'public/js/native-sub.js', 'public/js/web-preview.js',
    'public/js/mbsub-config.js', 'public/index.html', 'site/index.html', 'public/sw.js'
  ];
  for (const f of prodFiles) {
    const body = fs.readFileSync(path.join(ROOT, f), 'utf8');
    ok(plaintextCodes(body).length === 0, f + ' embeds no plaintext MEDI-**** owner code');
  }
  ok(/Verify ONLY by hash/.test(src), 'source says verify only by hash');
  ok(/localStorage only; not the vault/.test(src), 'owner grant is not the vault');
  ok(!/Vault\.|openBackup|aes-gcm/i.test(src), 'owner-code.js does not touch encryption/vault APIs');

  ok(html.indexOf('js/owner-code.js') < html.indexOf('js/web-preview.js'), 'index.html loads owner-code.js before web-preview.js');
  ok(html.indexOf('js/owner-code.js') < html.indexOf('js/native-sub.js'), 'index.html loads owner-code.js before native-sub.js');
  ok(/id="ownerForm"/.test(html) && /id="ownerCard"/.test(html), 'Settings has an owner redeem form');
  ok(/does not replace your passcode/.test(html) && /does not change encryption/.test(html), 'Settings says owner code does not replace passcode or encryption');
  ok(/Medibrisa Software Ltd/.test(html), 'Settings owner card names Medibrisa Software Ltd');
  ok(/href="web\/"/.test(land) && /landOwnerForm/.test(land) && /web\/js\/owner-code\.js/.test(land), 'landing has owner redeem and loads owner-code.js');
  ok(/Free web preview until May 23, 2027/.test(land) && /No subscription is needed in the browser until then/.test(land), 'landing says the browser preview is free until May 23, 2027');
  ok(/script-src 'self'/.test(land), 'landing CSP allows the owner-code script');
  ok(/js\/owner-code\.js/.test(sw) && /url-switch/.test(sw), 'service worker caches owner-code.js and keeps the url-switch token');

  const dead = loadPreview({ search: '?wp_now=2027-05-25T12:00:00-06:00', pathname: '/web/' });
  ok(dead.W.expired(), 'wp_now after May 23 2027 is expired');
  ok(dead.W.frozen(), 'expired /web/ without owner access is frozen');
  const granted = memStore({ 'mb.owner.v1': JSON.stringify({ v: 1, granted: true, at: '2026-12-01T00:00:00Z' }) });
  const live = loadPreview({ store: granted, search: '?wp_now=2027-05-25T12:00:00-06:00', pathname: '/web/' });
  ok(live.O.hasAccess(), 'seeded grant is visible to MBOwner');
  ok(!live.W.frozen(), 'owner access unfreezes the expired web preview');
  const now = loadPreview({ pathname: '/web/', search: '' });
  ok(!now.W.expired(), 'as of this test run the web preview is not expired (free until May 23, 2027)');
  ok(!now.W.frozen(), 'current /web/ is not frozen');

  console.log(fails ? 'FAILS ' + fails : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
