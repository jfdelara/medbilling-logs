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
const SALT = '01598bf3f09091063e4f5e1b45eea433';
const HASH = 'dcaec346267add29868b1c4fd5cb41ec379dbaccc472ff4b4f4cfd7183ad787f';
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

  const TIMED_SALT_PROD = '7ae969122a2106b1f8968dac81ed3239';
  ok(O.TIMED_SALT === TIMED_SALT_PROD, 'timed salt is the published constant');
  ok(O.TIMED_KEY === 'mb.owner.timed.v1', 'timed grant is stored at mb.owner.timed.v1');
  ok(Array.isArray(O.TIMED_CODES) && O.TIMED_CODES.length === 50, 'production timed list has 50 hashes');
  ok(O.TIMED_CODES.filter(c => c.months === 6).length === 25, '25 six-month production hashes');
  ok(O.TIMED_CODES.filter(c => c.months === 12).length === 25, '25 twelve-month production hashes');
  const prodHs = O.TIMED_CODES.map(c => c.h);
  ok(new Set(prodHs).size === 50 && prodHs.every(h => /^[0-9a-f]{64}$/.test(h)), 'production timed hashes are unique 64-hex');
  ok(prodHs[0] === '1f91f34dc87fefaf5b911b52a848d34778a7ef7d1b46343d728579e80e3c4147', 'first 6-month hash matches the published list');
  ok(prodHs[24] === '30a57d00303691bc467c6ea8ae356464ac92be15b0d99971ec5137931a968515', 'last 6-month hash matches the published list');
  ok(prodHs[25] === '67963a3a22cf4ed126671ddd7f6a3f420e14a34c66981034d549bcef7e34ba71', 'first 12-month hash matches the published list');
  ok(prodHs[49] === 'de24f78da22722091aec07fba90918289fcb6f9d1b9e55ca6dca10e67da7e6e4', 'last 12-month hash matches the published list');

  const jan15 = new Date('2026-01-15T12:00:00.000Z');
  ok(O.addMonths(jan15, 6).toISOString() === '2026-07-15T12:00:00.000Z', 'addMonths 6 from 15 Jan 2026 is 15 Jul 2026');
  ok(O.addMonths(jan15, 12).toISOString() === '2027-01-15T12:00:00.000Z', 'addMonths 12 from 15 Jan 2026 is 15 Jan 2027');
  ok(O.addMonths(new Date('2026-01-31T00:00:00.000Z'), 1).toISOString() === '2026-02-28T00:00:00.000Z', 'addMonths clamps Jan 31 to last day of February');
  ok(O.fmtDate(new Date('2026-07-15T12:00:00.000Z')) === '15 Jul 2026', 'fmtDate is day Mon year in UTC');

  const tSalt = 'timed-code-unit-salt';
  const code6 = 'unit-six-month-vector';
  const code12 = 'unit-twelve-month-vector';
  const h6 = crypto.createHash('sha256').update(tSalt + code6.toUpperCase(), 'utf8').digest('hex');
  const h12 = crypto.createHash('sha256').update(tSalt + code12.toUpperCase(), 'utf8').digest('hex');
  const tList = [{ h: h6, months: 6 }, { h: h12, months: 12 }];
  const tOpts = (store, now) => ({ timedSalt: tSalt, timedCodes: tList, store, now });

  const s6 = memStore();
  const o6 = loadOwner(s6);
  const now6 = new Date('2026-01-15T12:00:00.000Z');
  const r6 = await o6.O.redeem('  ' + code6 + '  ', tOpts(s6, now6));
  ok(r6.ok && r6.kind === 'timed' && r6.months === 6, 'valid 6-month test code is accepted');
  ok(o6.O.hasAccess(s6, { now: now6 }), '6-month code unlocks at activation');
  const rec6 = JSON.parse(s6.getItem('mb.owner.timed.v1'));
  ok(rec6 && rec6.h === h6 && rec6.months === 6 && rec6.at === now6.toISOString() && rec6.exp === '2026-07-15T12:00:00.000Z', '6-month code stores hash, activation, and expiry 6 calendar months out');
  ok(o6.O.hasAccess(s6, { now: new Date('2026-07-15T11:59:59.000Z') }), '6-month code stays unlocked just before expiry');
  ok(!o6.O.hasAccess(s6, { now: new Date('2026-07-15T12:00:00.000Z') }), 'expired 6-month code relocks at expiry');
  const again6 = await o6.O.redeem(code6, tOpts(s6, new Date('2026-03-01T00:00:00.000Z')));
  const rec6b = JSON.parse(s6.getItem('mb.owner.timed.v1'));
  ok(again6.ok && rec6b.at === rec6.at && rec6b.exp === rec6.exp, 're-entering the same 6-month code keeps the original expiry');

  const s12 = memStore();
  const o12 = loadOwner(s12);
  const now12 = new Date('2026-03-20T08:00:00.000Z');
  const r12 = await o12.O.redeem(code12, tOpts(s12, now12));
  ok(r12.ok && r12.kind === 'timed' && r12.months === 12, 'valid 12-month test code is accepted');
  const rec12 = JSON.parse(s12.getItem('mb.owner.timed.v1'));
  ok(rec12 && rec12.exp === '2027-03-20T08:00:00.000Z', '12-month code computes an expiry 12 calendar months out');
  ok(o12.O.hasAccess(s12, { now: new Date('2027-03-19T08:00:00.000Z') }), '12-month code still unlocked 12 months later minus a day');
  ok(!o12.O.hasAccess(s12, { now: new Date('2027-03-20T08:00:00.000Z') }), 'expired 12-month code relocks');

  const sUnk = memStore();
  const oUnk = loadOwner(sUnk);
  const badTimed = await oUnk.O.redeem('unit-unknown-vector', tOpts(sUnk, now6));
  ok(!badTimed.ok && !oUnk.O.hasAccess(sUnk, { now: now6 }) && !sUnk.getItem('mb.owner.timed.v1'), 'unknown code is rejected and stores nothing');

  const sClock = memStore();
  const oClock = loadOwner(sClock);
  await oClock.O.redeem(code6, tOpts(sClock, new Date('2026-06-01T00:00:00.000Z')));
  ok(!oClock.O.hasAccess(sClock, { now: new Date('2026-05-01T00:00:00.000Z') }), 'device clock earlier than activation treats the code as expired');

  const sExp = memStore();
  const oExp = loadOwner(sExp);
  await oExp.O.redeem(code6, tOpts(sExp, new Date('2025-01-01T00:00:00.000Z')));
  const afterExp = new Date('2025-08-01T00:00:00.000Z');
  ok(!oExp.O.hasAccess(sExp, { now: afterExp }), 'expired code relocks');
  const reuse = await oExp.O.redeem(code6, tOpts(sExp, afterExp));
  const recExp = JSON.parse(sExp.getItem('mb.owner.timed.v1'));
  ok(!reuse.ok && reuse.expired && recExp.at === '2025-01-01T00:00:00.000Z', 're-entering an expired code on the same device does not reset the expiry');
  const other = await oExp.O.redeem(code12, tOpts(sExp, afterExp));
  ok(other.ok && oExp.O.hasAccess(sExp, { now: afterExp }), 'a different valid code after expiry starts a new period');

  const sPerm = memStore();
  const oPerm = loadOwner(sPerm);
  const perm = await oPerm.O.redeem('  ' + dummyCode + '  ', { salt: dummySalt, hash: dummyHash, store: sPerm, timedSalt: tSalt, timedCodes: tList });
  ok(perm.ok && perm.kind === 'permanent' && oPerm.O.hasAccess(sPerm), 'permanent owner code still works next to the timed list');
  ok(JSON.parse(sPerm.getItem('mb.owner.v1')).granted === true, 'permanent grant is still {v,granted,at} at mb.owner.v1');

  let prefWrites = 0;
  const prefStore = memStore();
  const gPref = {
    crypto: { subtle: crypto.webcrypto.subtle },
    TextEncoder, Date, console, URLSearchParams,
    localStorage: prefStore,
    Capacitor: { Plugins: { Preferences: { set() { prefWrites++; } } } }
  };
  vm.runInNewContext(src, gPref);
  await gPref.MBOwner.redeem(code6, tOpts(prefStore, now6));
  ok(prefWrites > 0 && prefStore.getItem('mb.owner.timed.v1'), 'timed grant dual-writes Capacitor Preferences when that plugin is present');

  ok(/Access code active until/.test(src) && /Access code expired on/.test(src), 'Owner access paints active-until and expired-on status lines');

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
  const timedLive = memStore({ 'mb.owner.timed.v1': JSON.stringify({ v: 1, h: 'abc', months: 6, at: '2026-12-01T00:00:00.000Z', exp: '2027-06-01T00:00:00.000Z' }) });
  const unfrozenTimed = loadPreview({ store: timedLive, search: '?wp_now=2027-05-25T12:00:00-06:00', pathname: '/web/' });
  ok(unfrozenTimed.O.hasAccess() && !unfrozenTimed.W.frozen(), 'an unexpired timed code unfreezes the web preview');
  const timedDead = memStore({ 'mb.owner.timed.v1': JSON.stringify({ v: 1, h: 'abc', months: 6, at: '2025-01-01T00:00:00.000Z', exp: '2025-07-01T00:00:00.000Z' }) });
  const frozenTimed = loadPreview({ store: timedDead, search: '?wp_now=2027-05-25T12:00:00-06:00', pathname: '/web/' });
  ok(!frozenTimed.O.hasAccess() && frozenTimed.W.frozen(), 'an expired timed code leaves the expired web preview frozen');

  console.log(fails ? 'FAILS ' + fails : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
