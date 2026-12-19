/* "Remove ads" subscription for the App Store / Google Play builds (shared by Medibrisa apps; Medibrisa Software Ltd.).
   Business model (Jose, 6 Dec 2026): the app is free to use with one small banner ad at the bottom of the screen
   (js/native-ads.js). A monthly or yearly subscription removes the ads: 3 months free for new subscribers (the
   introductory offer is set in App Store Connect / Google Play), then the price already set. Nothing is ever locked:
   there is no paywall, every feature works with or without a subscription.
   Config is read from window.MB_SUB (set just before this script):
     { app, products: [{id, basePlan, label, per, fallbackPrice}], terms, privacy }
   - The answer is cached on the device, so a subscriber stays ad-free offline.
   - An owner master code or a time-limited access code (MEDI-XXXX-XXXX-XXXX), verified only by hash via
     js/owner-code.js, also turns the ads off on this device (Settings > Owner access). Same hashes as Fee Desk.
   - Your data never leaves the device.
   Uses @capgo/native-purchases (MPL-2.0, unmodified). No network requests of its own.
   API for js/native-ads.js and Settings: window.MBSub, window.mbSubEntitled(), mbSubManage(), mbSubRestore();
   every change fires the document event "mbsub-change". */
(function () {
  'use strict';
  var C = window.Capacitor, CFG = window.MB_SUB;
  if (!C || !C.isNativePlatform || !C.isNativePlatform() || !CFG) return;
  var P = C.Plugins || {}, NP = P.NativePurchases, PLATFORM = C.getPlatform();
  var KEY = 'mbsub.' + CFG.app, LIVE = 'mbsub.live.' + CFG.app, GRACE = 7 * 864e5;
  var products = {}, busy = false, lastMsg = null;

  function get(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function put(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } }
  function ownerOk() { return !!(window.MBOwner && window.MBOwner.hasAccess && window.MBOwner.hasAccess()); }
  function subscribed() {
    var c = get(KEY); if (!c) return false;
    if (c.expires) return c.expires > Date.now();
    return Date.now() - (c.checkedAt || 0) < GRACE;
  }
  function entitled() { return ownerOk() || subscribed(); }
  function live() { return get(LIVE) === true; }
  var IDS = CFG.products.map(function (p) { return p.id; });

  function entitlement(list) {
    var best = null, now = Date.now();
    (list || []).forEach(function (t) {
      if (IDS.indexOf(t.productIdentifier) < 0 || t.revocationDate) return;
      if (t.subscriptionState === 'expired' || t.subscriptionState === 'revoked') return;
      var exp = t.expirationDate ? Date.parse(t.expirationDate) : NaN;
      var ok = t.isActive === true || t.subscriptionState === 'subscribed' || t.subscriptionState === 'inGracePeriod' ||
        (isFinite(exp) && exp > now) || t.purchaseState === 'PURCHASED' || t.purchaseState === '1';
      if (!ok || (isFinite(exp) && exp <= now && t.subscriptionState !== 'inGracePeriod')) return;
      var e = { productId: t.productIdentifier, expires: isFinite(exp) ? exp : null, trial: !!(t.isTrialPeriod || t.isInIntroPricePeriod) };
      if (!best || (e.expires || Infinity) > (best.expires || Infinity)) best = e;
    });
    return best;
  }
  async function checkStore() {
    if (!NP) return;
    var r = await NP.getPurchases(PLATFORM === 'ios' ? { onlyCurrentEntitlements: true } : { productType: 'subs' });
    var e = entitlement(r && r.purchases);
    put(KEY, e ? { productId: e.productId, expires: e.expires, trial: e.trial, checkedAt: Date.now() } : null);
  }
  async function loadProducts() {
    if (!NP) return;
    var r = await NP.getProducts({ productIdentifiers: IDS, productType: 'subs' });
    (r && r.products || []).forEach(function (p) { products[p.identifier] = p; if (p.planIdentifier) products[p.planIdentifier] = p; });
    if (IDS.some(function (id) { return products[id]; })) put(LIVE, true);
  }
  function storeName() { return PLATFORM === 'android' ? 'Google Play' : 'App Store'; }
  function storeError(err) {
    var m = String((err && err.message) || err || '');
    if (/cancel/i.test(m)) return null;
    if (/network|offline|internet/i.test(m)) return 'No internet connection. Connect to subscribe or restore.';
    if (/storefront|unavailable|not available|invalid product/i.test(m)) return 'Remove ads is not available yet. Please try again later.';
    return 'The store could not finish: ' + (m || 'unknown error');
  }
  function changed() {
    try { document.dispatchEvent(new Event('mbsub-change')); } catch (e) { /* very old WebView */ }
  }
  async function act(fn) {
    if (busy) return; busy = true; lastMsg = null; changed();
    try { await fn(); await checkStore(); } catch (err) { lastMsg = storeError(err); }
    busy = false; changed();
  }
  function buy(p) {
    if (typeof p === 'string') p = CFG.products.filter(function (x) { return x.id === p; })[0];
    if (!p || !NP) return Promise.resolve();
    return act(function () {
      var o = { productIdentifier: p.id, productType: 'subs' };
      if (PLATFORM === 'android') { o.planIdentifier = p.basePlan; var x = products[p.id]; if (x && x.offerToken) o.offerToken = x.offerToken; }
      return NP.purchaseProduct(o);
    });
  }
  function restore() { return act(function () { return NP && NP.restorePurchases(); }); }
  function manage() { if (NP && NP.manageSubscriptions) NP.manageSubscriptions().catch(function () {}); }
  // iPhone/iPad: Apple's offer-code sheet. Android: Google Play's own redeem page (promo codes).
  function redeem() {
    if (PLATFORM === 'android') { window.open('https://play.google.com/redeem', '_blank'); return Promise.resolve(); }
    if (!(PLATFORM === 'ios' && NP && NP.presentOfferCodeRedeemSheet)) return Promise.resolve();
    return NP.presentOfferCodeRedeemSheet().then(function () { return act(function () {}); }).catch(function () {});
  }
  function price(p) { var x = products[p.id]; return (x && x.priceString) || p.fallbackPrice; }

  window.MBSub = {
    cfg: CFG, platform: PLATFORM, storeName: storeName,
    entitled: entitled, subscribed: subscribed, owner: ownerOk, live: live,
    busy: function () { return busy; }, message: function () { return lastMsg; },
    current: function () { return get(KEY); }, price: price,
    canRedeem: function () { return PLATFORM === 'android' || !!(PLATFORM === 'ios' && NP && NP.presentOfferCodeRedeemSheet); },
    canManage: function () { return !!(NP && NP.manageSubscriptions); },
    buy: buy, restore: restore, manage: manage, redeem: redeem
  };
  window.mbSubManage = manage;
  window.mbSubRestore = restore;
  window.mbSubEntitled = entitled;

  function start() {
    changed();
    Promise.resolve().then(checkStore).then(changed).catch(function () {});
    Promise.resolve().then(loadProducts).then(changed).catch(function () {});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  if (P.App && P.App.addListener) P.App.addListener('resume', function () { checkStore().then(changed).catch(function () {}); });
  document.addEventListener('mb-owner-unlock', changed);
  document.addEventListener('mb-owner-lock', changed);
})();
