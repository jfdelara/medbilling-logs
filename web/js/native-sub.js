/* Subscription gate for the App Store / Google Play builds (shared by Medibrisa apps).
   Config is read from window.MB_SUB (set just before this script):
     { app, products: [{id, basePlan, label, per, fallbackPrice}], terms, privacy, color }
   - The gate switches on only once the store actually offers the subscription on this device (remembered from then on).
     Until then (TestFlight, before Apple approves the subscription) every feature stays open.
   - 3 months free for new subscribers (the introductory offer is set in App Store Connect / Google Play).
   - The answer is cached on the device, so a subscriber keeps working offline.
   - An owner master code or a time-limited access code (MEDI-XXXX-XXXX-XXXX), verified only by hash via
     js/owner-code.js, grants full access on this device (permanent, or until the timed code expires) and
     skips the trial / subscription gate. Same hashes as Fee Desk.
   - Your data never leaves the device; if a subscription ends, the data stays where it is and comes back when you resubscribe.
   Uses @capgo/native-purchases (MPL-2.0, unmodified). No network requests of its own. */
(function () {
  'use strict';
  var C = window.Capacitor, CFG = window.MB_SUB;
  if (!C || !C.isNativePlatform || !C.isNativePlatform() || !CFG) return;
  var P = C.Plugins || {}, NP = P.NativePurchases, PLATFORM = C.getPlatform();
  var KEY = 'mbsub.' + CFG.app, LIVE = 'mbsub.live.' + CFG.app, GRACE = 7 * 864e5;
  var products = {}, busy = false, gate = null;

  function get(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function put(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } }
  function ownerOk() { return !!(window.MBOwner && window.MBOwner.hasAccess && window.MBOwner.hasAccess()); }
  function entitled() {
    if (ownerOk()) return true;
    var c = get(KEY); if (!c) return false;
    if (c.expires) return c.expires > Date.now();
    return Date.now() - (c.checkedAt || 0) < GRACE;
  }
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
    return 'The store could not finish: ' + (m || 'unknown error');
  }
  async function act(fn) {
    if (busy) return; busy = true; render();
    var msg = null;
    try { await fn(); await checkStore(); } catch (err) { msg = storeError(err); }
    busy = false; apply(msg);
  }
  function buy(p) {
    return act(function () {
      var o = { productIdentifier: p.id, productType: 'subs' };
      if (PLATFORM === 'android') { o.planIdentifier = p.basePlan; var x = products[p.id]; if (x && x.offerToken) o.offerToken = x.offerToken; }
      return NP.purchaseProduct(o);
    });
  }

  function el(tag, attrs, kids) {
    var e = document.createElement(tag); attrs = attrs || {};
    Object.keys(attrs).forEach(function (k) { if (k === 'onclick') e.addEventListener('click', attrs[k]); else if (k === 'text') e.textContent = attrs[k]; else e.setAttribute(k, attrs[k]); });
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  function link(href, text) { var a = el('a', { href: href, text: text }); a.addEventListener('click', function (ev) { ev.preventDefault(); if (P.Browser) P.Browser.open({ url: href }).catch(function () {}); }); return a; }
  function render(msg) {
    if (!gate) return;
    gate.innerHTML = '';
    var box = el('div', { class: 'mbsub-box' });
    box.appendChild(el('h2', { text: CFG.title || 'Subscribe to continue' }));
    box.appendChild(el('p', { text: CFG.pitch || '' }));
    if (CFG.features) box.appendChild(el('ul', {}, CFG.features.map(function (f) { return el('li', { text: f }); })));
    CFG.products.forEach(function (p) {
      var x = products[p.id], price = (x && x.priceString) || p.fallbackPrice;
      var b = el('button', { class: 'mbsub-plan', type: 'button', onclick: function () { buy(p); } },
        [el('b', { text: p.label + ': 3 months free' }), el('span', { text: 'then ' + price + ' per ' + p.per })]);
      b.disabled = busy; box.appendChild(b);
    });
    var row = el('div', { class: 'mbsub-row' });
    var r1 = el('button', { type: 'button', text: 'Restore purchases', onclick: function () { act(function () { return NP.restorePurchases(); }); } }); r1.disabled = busy; row.appendChild(r1);
    if (PLATFORM === 'ios' && NP && NP.presentOfferCodeRedeemSheet) row.appendChild(el('button', { type: 'button', text: 'Redeem a code', onclick: function () { NP.presentOfferCodeRedeemSheet().then(function () { return act(function () {}); }).catch(function () {}); } }));
    box.appendChild(row);
    if (msg) box.appendChild(el('p', { class: 'mbsub-msg', text: msg }));
    var ownerWrap = el('div', { class: 'mbsub-owner', id: 'mbsubOwnerForm' });
    ownerWrap.hidden = true;
    var codeBtn = el('button', { type: 'button', class: 'mbsub-code', text: 'Enter owner or access code', onclick: function () {
      ownerWrap.hidden = false;
      codeBtn.hidden = true;
      if (window.MBOwner && window.MBOwner.mountForm) {
        window.MBOwner.mountForm(ownerWrap, { inputId: 'mbsubOwnerCode', label: 'Owner or access code', button: 'Redeem', onGranted: function () { apply(); } });
        var inp = document.getElementById('mbsubOwnerCode');
        if (inp && inp.focus) inp.focus();
      } else {
        ownerWrap.innerHTML = '';
        ownerWrap.appendChild(el('p', { class: 'mbsub-msg', text: 'Code entry is not available on this build. Update the app, then try again.' }));
      }
    } });
    box.appendChild(codeBtn);
    box.appendChild(ownerWrap);
    box.appendChild(el('p', { class: 'mbsub-fine', text: 'Payment is charged to your ' + (PLATFORM === 'android' ? 'Google' : 'Apple') + ' account when the 3 free months end, unless you cancel at least 24 hours before. ' +
      'The subscription renews automatically at the same price each month or year until you cancel in your ' + storeName() + ' account settings. The free trial is offered once per account. Your data stays on this device either way.' }));
    box.appendChild(el('p', { class: 'mbsub-fine' }, [link(CFG.terms, 'Terms of use'), ' \u00b7 ', link(CFG.privacy, 'Privacy policy'), ' \u00b7 Medibrisa Software Ltd.']));
    gate.appendChild(box);
  }
  function apply(msg) {
    var need = live() && !entitled();
    if (need && !gate) {
      gate = el('div', { class: 'mbsub-gate', role: 'dialog', 'aria-modal': 'true' });
      document.body.appendChild(gate);
    }
    if (!need && gate) { gate.remove(); gate = null; }
    render(msg);
  }

  // Styles live in css/native-sub.css (the apps' Content-Security-Policy allows no inline styles).

  // "Manage subscription" for Settings screens: window.mbSubManage()
  window.mbSubManage = function () { if (NP && NP.manageSubscriptions) NP.manageSubscriptions().catch(function () {}); };
  window.mbSubRestore = function () { return act(function () { return NP.restorePurchases(); }); };
  window.mbSubEntitled = entitled;

  function start() {
    apply();
    Promise.resolve().then(checkStore).then(function () { apply(); }).catch(function () {});
    Promise.resolve().then(loadProducts).then(function () { apply(); }).catch(function () {});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  if (P.App && P.App.addListener) P.App.addListener('resume', function () { checkStore().then(function () { apply(); }).catch(function () {}); });
})();
