// Node tests for the bottom banner ad (App Store / Google Play builds) — Medibrisa rules 6 and 8 (no browser).
// Run: node tests/native-ads.test.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, 'public', f), 'utf8');
const ads = read('js/native-ads.js'), css = read('css/native-ads.css'), html = read('index.html'), sw = read('sw.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

// ---- rule 8: one banner at the bottom only
const allJs = fs.readdirSync(path.join(ROOT, 'public', 'js')).filter(f => f.endsWith('.js')).map(f => read('js/' + f)).join('\n');
ok(!/Interstitial|RewardVideo|Rewarded|AppOpen|showRewardInterstitial/i.test(allJs.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')), 'rule 8: no interstitial, rewarded, video or app-open ad calls anywhere in the app code');
ok((ads.match(/showBanner\(\{/g) || []).length === 1 && /position: 'BOTTOM_CENTER'/.test(ads), 'rule 8: exactly one banner, at the bottom');
ok(/npa: true/.test(ads), 'non-personalised ads only (npa)');
ok(/ios: 'ca-app-pub-4400728693104323\/9155615800'/.test(ads) && /android: 'ca-app-pub-3940256099942544\/6300978111'/.test(ads), "iPhone: the real MedBilling Logs unit; Android: Google's test unit until its AdMob app exists");
ok(/var TEST = \{ ios: false, android: true \};/.test(ads) && /initializeForTesting: TEST\[PLATFORM\] !== false/.test(ads) && /isTesting: TEST\[PLATFORM\] !== false/.test(ads), 'test mode is on exactly where the test unit is used');
// ---- rule 6: nothing under the banner
ok(/html\.native\.has-ad\{--adlift:calc\(var\(--ad-h\) \+ var\(--ad-b\)\)\}/.test(css), 'rule 6: --adlift = banner height + bottom safe-area inset');
ok(/html\{--ad-h:0px;--adlift:0px\}/.test(css), 'no ad: no reserved space');
ok(/\.tabs\.sptabs\{bottom:var\(--adlift\)!important/.test(css), 'the bottom tab bar sits above the banner');
ok(/body\{padding-bottom:calc\(var\(--bar\) \+ var\(--adlift\)\)!important\}/.test(css), 'scrolling screens are padded by the banner height');
ok(/\.snack\{bottom:calc\(var\(--bar\) \+ 10px \+ var\(--adlift\)\)!important\}/.test(css), 'the Undo snackbar sits above the banner');
ok(/dialog\[open\]:not\(\.fpk\)\{bottom:var\(--adlift\)/.test(css) && /dialog\.mandlg\[open\],html\.native\.has-ad dialog\.procdlg\[open\]\{height:calc\(100dvh - var\(--adlift\)\)/.test(css), 'dialogs and full-screen pages stop above the banner');
ok(/body\.locked \.lock\{padding-bottom:calc\(14px \+ var\(--adlift\)\)/.test(css), 'the lock screen keypad stays above the banner');
const app = read('js/app.js');
ok(/const ADL = \(\) => \(window\.MBAds && typeof MBAds\.lift === 'function' && MBAds\.lift\(\)\) \|\| 0;/.test(app), 'app.js asks MBAds.lift() for the banner space (0 on the web)');
ok((app.match(/ADL\(\)/g) || []).length >= 10, 'app.js keeps the grid, note sheet, facility picker, menus and the Next bar above the banner');
// ---- wiring
ok(/<link rel="stylesheet" href="css\/native-ads\.css">/.test(html), 'index.html loads native-ads.css');
ok(html.indexOf('js/native-sub.js') > -1 && html.indexOf('js/native-sub.js') < html.indexOf('js/native-ads.js') && html.indexOf('js/native-ads.js') < html.indexOf('js/app.js'), 'script order: native-sub, native-ads, app');
ok(/'css\/native-ads\.css'/.test(sw) && /'js\/native-ads\.js'/.test(sw), 'service worker caches the ad files');

// ---- web: does nothing
function fakeRoot() {
  const cls = new Set(), props = {};
  return { classList: { add: c => cls.add(c), remove: c => cls.delete(c), contains: c => cls.has(c), toggle: (c, on) => (on ? cls.add(c) : cls.delete(c)) },
    style: { setProperty: (k, v) => { props[k] = v; } }, props, cls, appendChild() {} };
}
{
  const r = fakeRoot();
  const g = { document: { documentElement: r, readyState: 'complete', addEventListener() {} }, innerHeight: 667, setTimeout, clearTimeout, dispatchEvent() {} };
  g.window = g; vm.runInNewContext(ads, g);
  ok(!!g.MBAds && g.MBAds.lift() === 0 && !r.cls.has('has-ad'), 'web / desktop: MBAds.lift() is 0, no banner, no reserved space');
  ok(g.MBAds.defaultHeight() === 90, 'default reserve before the first measurement is 15 % of the screen, 50-90 px (90 on a 667 px phone)');
}

// ---- native: banner shown when not ad-free, removed when the subscription / owner code turns ads off
(async () => {
  const r = fakeRoot(), calls = [];
  let free = false, now = 0; const listeners = {}, adEv = {}, win = {}; r.clientWidth = 320;
  const fire = (m, n, i) => (m[n] || []).forEach(fn => fn(i)), count = n => calls.filter(c => c[0] === n).length, wait = ms => new Promise(res => setTimeout(res, ms));
  const owner = { parentNode: { insertBefore() {} } };
  const doc = {
    documentElement: r, readyState: 'complete', body: { appendChild() {} },
    addEventListener(t, fn) { (listeners[t] = listeners[t] || []).push(fn); },
    getElementById: id => (id === 'ownerCard' ? owner : null),
    createElement: () => ({ style: {}, setAttribute() {}, appendChild() {}, addEventListener() {}, isConnected: true, offsetHeight: 0, set innerHTML(v) {}, set textContent(v) {} }),
    createTextNode: t => ({ t })
  };
  const AdMob = {
    initialize: async o => { calls.push(['initialize', o]); },
    showBanner: async o => { calls.push(['showBanner', o]); },
    removeBanner: async () => { calls.push(['removeBanner']); },
    getBannerSize: async () => ({ width: 320, height: 50 }),
    addListener(n, fn) { (adEv[n] = adEv[n] || []).push(fn); }
  };
  const MBSub = { entitled: () => free, subscribed: () => free, storeName: () => 'App Store', busy: () => false, current: () => null, live: () => true,
    cfg: { products: [], terms: 't', privacy: 'p' }, canRedeem: () => true, canManage: () => true, message: () => null, platform: 'ios', price: () => '' };
  const g = { document: doc, innerHeight: 667, Date: class extends Date { static now() { return Date.now() + now; } }, addEventListener: (t, fn) => { (win[t] = win[t] || []).push(fn); }, setTimeout, clearTimeout, setInterval: () => 0, dispatchEvent() {}, Event: class { constructor(t) { this.type = t; } },
    Capacitor: { isNativePlatform: () => true, getPlatform: () => 'ios', Plugins: { AdMob } }, MBSub };
  g.window = g; vm.runInNewContext(ads, g);
  await new Promise(res => setTimeout(res, 30));
  const sb = calls.find(c => c[0] === 'showBanner');
  ok(!!sb && sb[1].position === 'BOTTOM_CENTER' && sb[1].adSize === 'ADAPTIVE_BANNER' && sb[1].npa === true, 'native, not ad-free: one adaptive banner at the bottom, non-personalised');
  ok(r.cls.has('has-ad') && r.props['--ad-h'] === '50px', 'the reserved space follows the measured banner height (50 px)');
  free = true; (listeners['mbsub-change'] || []).forEach(fn => fn());
  await new Promise(res => setTimeout(res, 30));
  ok(calls.some(c => c[0] === 'removeBanner') && !r.cls.has('has-ad') && r.props['--ad-h'] === '0px', 'Remove ads / owner code: banner removed and no reserved space');
  // ---- 15 Dec 2026: late ad, rotation, no internet
  let n = count('removeBanner'); fire(adEv, 'bannerAdSizeChanged', { height: 50 }); fire(adEv, 'bannerAdLoaded', {}); await wait(20);
  ok(count('removeBanner') > n && !r.cls.has('has-ad'), 'an ad that was still loading when the subscription was confirmed is taken away again');
  free = false; fire(listeners, 'mbsub-change'); await wait(30); n = count('showBanner');
  fire(win, 'resize'); await wait(450); ok(count('showBanner') === n, 'same width (keyboard, pinch zoom, re-fit): the ad is not reloaded');
  r.clientWidth = 568; fire(win, 'resize'); await wait(450); ok(count('showBanner') === n + 1 && r.cls.has('has-ad'), 'turned sideways: a banner of the new width, its space kept');
  fire(adEv, 'bannerAdFailedToLoad', {}); ok(!r.cls.has('has-ad'), 'no ad could load: no reserved space');
  fire(win, 'online'); await wait(20); ok(count('showBanner') === n + 1, 'not retried at once'); now = 31000; fire(win, 'online'); await wait(20); ok(count('showBanner') === n + 2, 'tried again when back online');
  console.log(fails ? 'FAILS ' + fails : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
