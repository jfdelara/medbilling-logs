// Medibrisa rule 6 (ads never cover content), App Store / Google Play builds: Playwright walk with a simulated AdMob
// banner (a red native-like strip painted on top of the page at the bottom, like the real plugin) on the smallest
// iPhone (375 x 667) and an iPad, portrait and landscape. On every screen (lock screen, Today grid, History, Claims,
// Resources, Settings, the user manual, the entry window, the billing-notes sheet, the cell Next bar) everything is
// scrolled to the end and no text, button or field may still sit under the banner; fixed bars must sit above it.
// Then "Remove ads" is bought: the banner and the reserved space go away.
// Run: cd /workspace/pwtest && URL=http://127.0.0.1:18971/medbilling-logs/ NATIVE_CLASSES=1 node tests/native-ads-layout.test.js
//   (NATIVE_CLASSES=1 when serving public/; omit it when serving the native www/ build, whose native.js sets them)
const { chromium } = require('./helpers/cr-welcome');
const URL0 = process.env.URL || 'http://127.0.0.1:18971/medbilling-logs/';
const PIN = '48203917';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const errors = [];

const FAKE = (addClasses) => `(() => {
  const L = {};
  const bannerH = () => (Math.min(innerWidth, innerHeight) >= 700 ? 90 : innerHeight < 500 ? 32 : 50);
  const fire = (t, d) => (L[t] || []).forEach(f => { try { f(d); } catch (e) {} });
  let bought = false;
  window.__ads = { bannerH, shown: () => !!document.getElementById('fakeBanner') };
  window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'ios', Plugins: {
    AdMob: {
      initialize: async () => {}, addListener: (t, f) => { (L[t] = L[t] || []).push(f); return { remove() {} }; },
      showBanner: async o => { if (o.position !== 'BOTTOM_CENTER') throw new Error('not bottom'); const b = document.createElement('div'); b.id = 'fakeBanner';
        b.style.cssText = 'position:fixed;left:0;right:0;bottom:0;background:rgba(220,0,0,.85);z-index:2147483647;pointer-events:none';
        b.style.height = bannerH() + 'px'; document.documentElement.appendChild(b);
        setTimeout(() => fire('bannerAdSizeChanged', { width: innerWidth, height: bannerH() }), 50); },
      getBannerSize: async () => ({ width: innerWidth, height: bannerH() }),
      removeBanner: async () => { const b = document.getElementById('fakeBanner'); if (b) b.remove(); fire('bannerAdSizeChanged', { width: 0, height: 0 }); }
    },
    NativePurchases: {
      getPurchases: async () => ({ purchases: bought ? [{ productIdentifier: 'ca.jfdelara.mblogs.yearly', isActive: true, expirationDate: new Date(Date.now() + 9e9).toISOString() }] : [] }),
      getProducts: async () => ({ products: [{ identifier: 'ca.jfdelara.mblogs.yearly', priceString: 'CA$129.99' }, { identifier: 'ca.jfdelara.mblogs.monthly', priceString: 'CA$14.99' }] }),
      purchaseProduct: async () => { bought = true; }, restorePurchases: async () => {}, manageSubscriptions: async () => {}, presentOfferCodeRedeemSheet: async () => {}
    }
  } };
  window.addEventListener('resize', () => { const b = document.getElementById('fakeBanner'); if (b) b.style.height = bannerH() + 'px'; });
  ${addClasses ? "(function add() { if (document.documentElement) document.documentElement.classList.add('native', 'native-ios'); else setTimeout(add, 0); })(); document.addEventListener('DOMContentLoaded', () => document.documentElement.classList.add('native', 'native-ios'));" : ''}
})();`;

// everything visible that sits under the banner after scrolling every scroller to its end
const UNDER = () => {
  const b = document.getElementById('fakeBanner'); if (!b) return [];
  const top = b.getBoundingClientRect().top, out = [];
  const vis = el => { const s = getComputedStyle(el), d = el.closest('details:not([open])'); return s.visibility !== 'hidden' && s.display !== 'none' && parseFloat(s.opacity) > 0.05 && !el.closest('[hidden],[aria-hidden="true"]') && !(d && !el.closest('summary')); };   // a closed <details> keeps a layout box for its content but paints only its summary
  const openDlg = [...document.querySelectorAll('dialog[open]')].pop();
  const scope = openDlg || document.body;
  scope.querySelectorAll('button, input, select, textarea, a, label, h1, h2, h3, h4, p, li, td, th, summary, dt, dd, .gc, span, b').forEach(el => {
    if (el.id === 'fakeBanner' || el.closest('#fakeBanner') || el.id === 'adLiftProbe' || el.id === 'sabProbe') return;
    const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || r.bottom <= top + 1 || r.top >= innerHeight) return;
    if (r.right < 0 || r.left > innerWidth) return;
    if (!vis(el)) return;
    // only leaves with text or controls
    const ctl = /^(BUTTON|INPUT|SELECT|TEXTAREA|A|SUMMARY)$/.test(el.tagName) || el.classList.contains('gc');
    if (!ctl && !(el.childElementCount === 0 && el.textContent.trim())) return;
    // clipped by an ancestor scroller that ends above the banner?
    let a = el.parentElement, clipped = false;
    while (a && a !== document.body) { const s = getComputedStyle(a); if (/(auto|scroll|hidden)/.test(s.overflowY + s.overflow)) { const ar = a.getBoundingClientRect(); if (ar.bottom <= top + 1 || r.top >= ar.bottom - 1) { clipped = true; break; } } a = a.parentElement; }
    if (clipped) return;
    out.push((el.id ? '#' + el.id : el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.split(' ')[0] : '')) + ' "' + (el.textContent || el.value || '').trim().slice(0, 30) + '" ' + Math.round(r.top) + '-' + Math.round(r.bottom) + ' (banner from ' + Math.round(top) + ')');
  });
  return out.slice(0, 6);
};
const TO_END = () => {
  const els = [document.scrollingElement, ...document.querySelectorAll('*')].filter(e => e && e.scrollHeight > e.clientHeight + 2 && /(auto|scroll)/.test(getComputedStyle(e).overflowY + (e === document.scrollingElement ? 'auto' : '')));
  els.forEach(e => { e.scrollTop = e.scrollHeight; });
};
async function settle(p) { await p.waitForTimeout(250); await p.evaluate(TO_END); await p.waitForTimeout(250); await p.evaluate(TO_END); await p.waitForTimeout(200); }
async function check(p, L, what) {
  await settle(p);
  const u = await p.evaluate(UNDER);
  ok(u.length === 0, `${L}: ${what}: nothing under the banner${u.length ? ' — ' + u.join(' | ') : ''}`);
}

(async () => {
  const br = await chromium.launch();
  const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1';
  const IPAD = 'Mozilla/5.0 (iPad; CPU OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1';
  const runs = [['iPhone SE portrait 375x667', 375, 667, IPHONE], ['iPhone SE landscape 667x375', 667, 375, IPHONE],
    ['iPad portrait 768x1024', 768, 1024, IPAD], ['iPad landscape 1024x768', 1024, 768, IPAD]];
  for (const [L, w, h, ua] of runs) {
    const ctx = await br.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, userAgent: ua, timezoneId: 'America/Edmonton' });
    await ctx.addInitScript(FAKE(!!process.env.NATIVE_CLASSES));
    const p = await ctx.newPage();
    p.on('pageerror', e => errors.push(L + ': ' + e.message));
    await p.goto(URL0); await p.waitForSelector('#setupForm:not([hidden])');
    await p.waitForTimeout(400);
    ok(await p.evaluate(() => window.__ads.shown() && document.documentElement.classList.contains('has-ad')), `${L}: one banner at the bottom, space reserved`);
    await check(p, L, 'first-run passcode screen');
    await p.check('input[name=sKind][value=pin]'); await p.fill('#sPass', PIN); await p.fill('#sPass2', PIN); await p.check('#sAck'); await p.check('#sResp'); await p.click('#sBtn');
    await p.waitForFunction(() => !document.body.classList.contains('locked')); await p.waitForTimeout(600);
    // Today grid
    await check(p, L, 'Today grid scrolled to the end');
    const tb = await p.evaluate(() => { const t = document.getElementById('tabs'), b = document.getElementById('fakeBanner'); return t && b ? Math.round(t.getBoundingClientRect().bottom - b.getBoundingClientRect().top) : null; });
    ok(tb !== null && tb <= 0, `${L}: bottom tab bar sits above the banner (${tb})`);
    // a cell with the Next bar (touch)
    const cell = await p.$('#todayList tbody .gc[data-c="name"]');
    if (cell) { await cell.tap().catch(() => {}); await p.waitForTimeout(400);
      const nav = await p.evaluate(() => { const n = document.getElementById('gNav'), b = document.getElementById('fakeBanner'); return n && !n.hidden ? Math.round(n.getBoundingClientRect().bottom - b.getBoundingClientRect().top) : 'hidden'; });
      ok(nav === 'hidden' || nav <= 0, `${L}: cell Next bar above the banner (${nav})`);
      await p.keyboard.press('Escape').catch(() => {}); }
    for (const t of ['history', 'claims', 'res', 'data', 'fav']) {
      await p.click(`#tabs [data-tab="${t}"]`); await p.waitForTimeout(500);
      if (t === 'data' || t === 'res') await p.evaluate(t => document.querySelectorAll('#tab-' + t + ' details').forEach(d => { d.open = true; }), t);
      await check(p, L, `${t} tab`);
    }
    // Settings > Ads card
    await p.click('#tabs [data-tab="data"]'); await p.waitForTimeout(300);
    const card = await p.evaluate(() => { const c = document.getElementById('adCard'); return c ? c.textContent : ''; });
    ok(/Remove ads, yearly: 3 months free/.test(card) && /CA\$129\.99/.test(card) && /CA\$14\.99/.test(card) && /Restore purchases/.test(card) && /Nothing is locked/.test(card), `${L}: Settings > Ads offers Remove ads (yearly CA$129.99 / monthly CA$14.99, 3 months free) and Restore`);
    // user manual (full screen)
    await p.evaluate(() => document.querySelector('.manlink').click()); await p.waitForTimeout(400);
    await check(p, L, 'user manual'); await p.evaluate(() => { const d = document.querySelector('dialog[open]'); if (d) d.close(); });
    // lock screen
    await p.evaluate(() => document.getElementById('lockNow').click()); await p.waitForSelector('#unlockForm:not([hidden])'); await p.waitForTimeout(300);
    await check(p, L, 'lock screen (unlock form)');
    await p.fill('#uPass', PIN); await p.click('#uBtn'); await p.waitForFunction(() => !document.body.classList.contains('locked')); await p.waitForTimeout(500);
    // entry window
    await p.click('#tabs [data-tab="today"]'); await p.waitForTimeout(400);
    const rn = await p.$('#todayList tbody tr:first-child th.rn');
    if (rn) { await rn.tap().catch(() => {}); await p.waitForTimeout(500);
      if (await p.$('#ewDlg[open]')) { await check(p, L, 'entry window'); await p.evaluate(() => document.getElementById('ewDlg').close()); } }
    // billing-notes sheet / popover
    const nc = await p.$('#todayList tbody tr:first-child td.c-note');
    if (nc) { await nc.tap().catch(() => {}); await p.waitForTimeout(300); await p.keyboard.press('Enter').catch(() => {}); await p.waitForTimeout(400);
      const ned = await p.evaluate(() => { const n = document.getElementById('noteEd'), b = document.getElementById('fakeBanner'); if (!n || n.hidden) return 'closed'; return Math.round(document.getElementById('nedBox').getBoundingClientRect().bottom - b.getBoundingClientRect().top); });
      ok(ned === 'closed' || ned <= 0, `${L}: billing-notes editor above the banner (${ned})`);
      await p.keyboard.press('Escape').catch(() => {}); }
    // buy Remove ads -> no banner, no reserved space
    await p.click('#tabs [data-tab="data"]'); await p.waitForTimeout(300);
    await p.evaluate(() => [...document.querySelectorAll('#adCard button')].find(b => /yearly/.test(b.textContent)).click()); await p.waitForTimeout(600);
    const after = await p.evaluate(() => ({ shown: window.__ads.shown(), has: document.documentElement.classList.contains('has-ad'), lift: window.MBAds.lift(), txt: document.getElementById('adCard').textContent }));
    ok(!after.shown && !after.has && after.lift === 0 && /Ads are off/.test(after.txt), `${L}: after Remove ads: no banner, no reserved space, Settings says ads are off`);
    await ctx.close();
  }
  await br.close();
  const errs = errors.filter(e => !/Refused to apply|favicon/.test(e));
  ok(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  console.log(fails ? 'FAILS ' + fails : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
