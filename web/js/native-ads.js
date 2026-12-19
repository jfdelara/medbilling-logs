/* Medibrisa MedBilling Logs: one banner ad at the bottom of the screen (App Store / Google Play builds only).
   Medibrisa rules 6 and 8 (Jose, 10 and 13 Dec 2026):
   - ONE banner at the bottom only. No interstitial (full-screen), video, rewarded, app-open or pop-up ads.
   - The banner never covers content: the page reserves the banner's measured height plus the home-indicator /
     navigation-bar inset (--adlift) under every scrolling screen and above every fixed bottom bar. JS that positions
     things near the bottom asks MBAds.lift() for the same number.
   - Subscribers ("Remove ads", js/native-sub.js) and owner / access codes see no ads and no reserved space.
   Google AdMob (@capacitor-community/admob), non-personalised ads only (npa), no tracking prompt. Nothing about
   entries, patients, codes or settings is ever sent to the ad network; the banner is a native view above the app.
   On the web (no Capacitor) this file only defines window.MBAds with lift() = 0 and does nothing else. */
(function (g) {
  'use strict';
  var DEFAULT_MIN = 50, DEFAULT_MAX = 90;
  // iPhone and iPad: the real Medibrisa unit (AdMob account ca-app-pub-4400728693104323, made 15 Dec 2026).
  // Android: Google's published TEST unit until an Android AdMob app exists (then change its id here, its app id in
  // AndroidManifest.xml and TEST.android together).
  // The iPhone project (on the Mac) must carry the matching app id in Info.plist: ca-app-pub-4400728693104323~6450570574.
  var UNITS = { ios: 'ca-app-pub-4400728693104323/9155615800', android: 'ca-app-pub-3940256099942544/6300978111' };
  var TEST = { ios: false, android: true };

  function defaultHeight() {
    var h = 0;
    try { h = Number(g.innerHeight || 0) || 0; } catch (e) { h = 0; }
    if (!h) h = 800;
    return Math.min(DEFAULT_MAX, Math.max(DEFAULT_MIN, Math.round(h * 0.15)));
  }
  function heightOf(info) {
    if (info == null) return 0;
    var h = info.height;
    if (h == null && info.size) h = info.size.height;
    if (h == null && info.adSize) { h = info.adSize.height; if (h == null && info.adSize.size) h = info.adSize.size.height; }
    if (typeof h === 'string') h = parseFloat(h);
    h = Number(h);
    if (!isFinite(h) || h <= 0) return 0;
    return Math.round(h);
  }
  function root() { return (typeof document !== 'undefined') && document.documentElement; }
  function applyHeight(px) {
    var n = Math.max(0, Math.round(Number(px) || 0)), r = root();
    if (r && r.style) {
      r.style.setProperty('--ad-h', n + 'px');
      if (n > 0) r.classList.add('has-ad'); else r.classList.remove('has-ad');
    }
    notify();
    return n;
  }
  // The space the banner takes at the bottom right now (banner + safe-area inset), in CSS px. 0 on the web, when
  // ad-free, and while the iPhone keyboard is up (the keyboard covers the banner then).
  var probe = null;
  function lift() {
    var r = root();
    if (!r || !r.classList || !r.classList.contains('has-ad') || r.classList.contains('ad-kb')) return 0;
    if (!probe || !probe.isConnected) {
      probe = document.createElement('div'); probe.id = 'adLiftProbe'; probe.setAttribute('aria-hidden', 'true');
      (document.body || r).appendChild(probe);
    }
    return probe.offsetHeight || 0;
  }
  var nt = null;
  function notify() {   // let the app re-fit its grid and bottom bars after the reserved space changes
    clearTimeout(nt);
    nt = setTimeout(function () { try { g.dispatchEvent(new Event('resize')); } catch (e) { /* old WebView */ } }, 30);
  }

  var api = { heightOf: heightOf, defaultHeight: defaultHeight, applyHeight: applyHeight, lift: lift, units: UNITS, test: TEST,
    DEFAULT_MIN: DEFAULT_MIN, DEFAULT_MAX: DEFAULT_MAX };
  g.MBAds = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  var C = g.Capacitor;
  if (!C || !C.isNativePlatform || !C.isNativePlatform()) return;
  var P = C.Plugins || {};
  var PLATFORM = C.getPlatform();
  var AD_UNIT = UNITS[PLATFORM];
  var shown = false, starting = false, listening = false, bannerW = 0, lastTry = 0;

  function adFree() { return !!(g.MBSub && g.MBSub.entitled && g.MBSub.entitled()); }

  // ---- banner ---------------------------------------------------------------------------------------
  // The ad arrives after showBanner() has already answered. If the store confirmed a subscription in between (every
  // renewal does this at launch), removeBanner() found no banner to remove yet and the iPhone plugin still adds the
  // late one: take it away here, so a subscriber never sees an ad.
  function late() { if (!adFree()) return false; hideBanner(true); return true; }
  function onSize(info) {
    var h = heightOf(info);
    if (h > 0 && !late()) { shown = true; applyHeight(h); }   // a 0 during load keeps the reserve
  }
  function listen(A) {
    if (listening || !A || !A.addListener) return;
    listening = true;
    A.addListener('bannerAdSizeChanged', onSize);
    A.addListener('bannerAdLoaded', function (info) { if (late()) return; onSize(info); if (A.getBannerSize) A.getBannerSize().then(onSize).catch(function () {}); });
    A.addListener('bannerAdFailedToLoad', function () { shown = false; applyHeight(0); });
  }
  async function showBanner() {
    var A = P.AdMob; if (!A || shown || starting || adFree() || !AD_UNIT) return;
    starting = true; lastTry = Date.now(); bannerW = width();
    try {
      await A.initialize({ initializeForTesting: TEST[PLATFORM] !== false });
      listen(A);
      applyHeight(defaultHeight());   // reserve before the banner paints, so it can never cover anything
      await A.showBanner({ adId: AD_UNIT, adSize: 'ADAPTIVE_BANNER', position: 'BOTTOM_CENTER', margin: 0, npa: true, isTesting: TEST[PLATFORM] !== false });
      shown = true;
      if (A.getBannerSize) A.getBannerSize().then(onSize).catch(function () {});
    } catch (e) { shown = false; applyHeight(0); }
    starting = false;
    if (adFree()) hideBanner();   // subscribed while it was loading
  }
  async function hideBanner(force) {
    var A = P.AdMob, had = shown || force === true;
    shown = false;
    applyHeight(0);
    try { if (A && had) await A.removeBanner(); } catch (e) { /* already gone */ }
  }
  // The plugin sizes the banner once, for the width it was created at. After the device is turned (or an iPad window is
  // resized) ask for a new one; the space stays reserved meanwhile. Layout width, so pinch zoom, the keyboard and the
  // synthetic "resize" of notify() never reload the ad.
  function width() { var r = root(); return Math.round((r && r.clientWidth) || Number(g.innerWidth) || 0); }
  var turnTimer = null;
  function onTurn() {
    if (width() === bannerW) return;
    clearTimeout(turnTimer);
    turnTimer = setTimeout(async function () {
      if (starting) { onTurn(); return; }
      if (!shown || adFree() || width() === bannerW) return;
      try { await P.AdMob.removeBanner(); } catch (e) { /* already gone */ }
      shown = false;
      showBanner();
    }, 400);
  }
  // Back online or back in the app: a banner that could not load gets another try, at most every 30 seconds.
  function retry() {
    if (document.visibilityState === 'hidden') return;
    if (!shown && !starting && !adFree() && Date.now() - lastTry > 30000) showBanner();
  }
  if (g.addEventListener) { g.addEventListener('resize', onTurn); g.addEventListener('online', retry); }
  document.addEventListener('visibilitychange', retry);
  function apply() { if (adFree()) hideBanner(); else showBanner(); render(); }

  // iPhone/iPad on-screen keyboard: it covers the banner, so bottom sheets sit on the keyboard instead of above an
  // ad that is not visible. (Android resizes the app above the keyboard and the banner with it: nothing changes.)
  function kb() {
    var vv = g.visualViewport, r = root(); if (!vv || !r) return;
    var up = PLATFORM === 'ios' && g.innerHeight - vv.height >= 120;
    if (up !== r.classList.contains('ad-kb')) { r.classList.toggle('ad-kb', up); notify(); }
  }
  if (g.visualViewport) g.visualViewport.addEventListener('resize', kb);

  // ---- "Ads" card in Settings (above Owner access) --------------------------------------------------
  var panel = null;
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function button(label, cls, fn, off) { var b = el('button', cls, label); b.type = 'button'; b.disabled = !!off; b.addEventListener('click', fn); return b; }
  function render() {
    if (!panel) return;
    var S = g.MBSub; panel.innerHTML = '';
    panel.appendChild(el('h3', null, 'Ads'));
    if (!S) { panel.appendChild(el('p', 'small muted', 'Medibrisa MedBilling Logs is free with one small ad at the bottom of the screen.')); return; }
    var store = S.storeName(), busy = S.busy(), c = S.current();
    if (S.entitled()) {
      var until = c && c.expires ? new Date(c.expires).toISOString().slice(0, 10) : '';
      panel.appendChild(el('p', 'small', S.subscribed()
        ? 'Ads are off: Remove ads is active' + (c && c.trial ? ' (free trial)' : '') + (until ? ', renews or ends ' + until : '') + '. Thank you for supporting Medibrisa MedBilling Logs.'
        : 'Ads are off on this device (owner or access code).'));
      var r1 = el('div', 'rowbtns adrow');
      if (S.subscribed() && S.canManage()) r1.appendChild(button('Manage or cancel', 'ghost', S.manage));
      r1.appendChild(button('Restore purchases', 'ghost', S.restore, busy));
      panel.appendChild(r1);
    } else {
      panel.appendChild(el('p', 'small', 'Medibrisa MedBilling Logs is free to use, with one small ad at the bottom of the screen. Nothing is locked. ' +
        'Remove ads with a subscription: 3 months free, then the price below. Ads never see your entries; the ads are not personalised.'));
      var row = el('div', 'rowbtns adrow');
      if (S.live()) {
        S.cfg.products.forEach(function (p) {
          var b = button('', 'primary adplan', function () { S.buy(p); }, busy);
          b.appendChild(el('b', null, 'Remove ads, ' + p.label.toLowerCase() + ': 3 months free'));
          b.appendChild(el('span', null, 'then ' + S.price(p) + ' per ' + p.per));
          row.appendChild(b);
        });
      } else {
        panel.appendChild(el('p', 'small muted', 'Remove ads will be offered here as soon as the ' + store + ' makes the subscription available.'));
      }
      row.appendChild(button('Restore purchases', 'ghost', S.restore, busy));
      if (S.canRedeem()) row.appendChild(button('Redeem a code', 'ghost', S.redeem, busy));
      panel.appendChild(row);
      if (S.live()) panel.appendChild(el('p', 'small muted', 'Payment is charged to your ' + (S.platform === 'android' ? 'Google' : 'Apple') +
        ' account when the 3 free months end, unless you cancel at least 24 hours before. It renews at the same price each month or year until you cancel in your ' +
        store + ' account settings. The free trial is offered once per account. Your data stays on this device either way.'));
    }
    var msg = S.message(); if (msg) panel.appendChild(el('p', 'small adsmsg', msg));
    var fine = el('p', 'small muted');
    var t = el('a', null, 'Terms of use'); t.href = S.cfg.terms; t.target = '_blank'; t.rel = 'noopener';
    var pv = el('a', null, 'Privacy policy'); pv.href = S.cfg.privacy; pv.target = '_blank'; pv.rel = 'noopener';
    fine.appendChild(t); fine.appendChild(document.createTextNode(' · ')); fine.appendChild(pv); fine.appendChild(document.createTextNode(' · Medibrisa Software Ltd.'));
    panel.appendChild(fine);
  }
  function mountPanel() {
    if (panel) return;
    var owner = document.getElementById('ownerCard');
    if (!owner || !owner.parentNode) return;
    panel = el('div', 'card adcard'); panel.id = 'adCard';
    owner.parentNode.insertBefore(panel, owner);
    render();
  }

  var last = null;
  function recheck() { var now = adFree(); if (now !== last) { last = now; apply(); } else render(); }
  function start() {
    mountPanel(); last = adFree(); apply();
    setInterval(function () { if (adFree() !== last) recheck(); }, 4000);   // owner code entered in Settings
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  document.addEventListener('mbsub-change', recheck);
  if (P.App && P.App.addListener) P.App.addListener('resume', recheck);
})(typeof window !== 'undefined' ? window : globalThis);
