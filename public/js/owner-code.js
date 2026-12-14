/* Medibrisa owner master code and time-limited access codes (Logs and Fee Desk share the same hashes).
   Verify ONLY by hash: SHA-256(salt + normalized code). Never store or embed the plaintext code.
   Permanent match: SHA-256(SALT + code) === HASH → full owner access on this device.
   Timed match: SHA-256(TIMED_SALT + code) is in TIMED_CODES → access until activation + N calendar months.
   Persist a grant in localStorage only; not the vault; optional Capacitor Preferences mirror if that plugin is present.
   It does not replace the app passcode and does not change data encryption. */
(function (g) {
  'use strict';
  var SALT = '01598bf3f09091063e4f5e1b45eea433';
  var HASH = 'dcaec346267add29868b1c4fd5cb41ec379dbaccc472ff4b4f4cfd7183ad787f';
  var KEY = 'mb.owner.v1';
  var TIMED_SALT = '7ae969122a2106b1f8968dac81ed3239';
  var TIMED_KEY = 'mb.owner.timed.v1';
  var PLACEHOLDER = 'MEDI-XXXX-XXXX-XXXX';
  var TIMED_CODES = [
    { h: '1f91f34dc87fefaf5b911b52a848d34778a7ef7d1b46343d728579e80e3c4147', months: 6 },
    { h: '2b3b37645421fc65c2cfdfd670944250fe1f95e7d29e6a6c422557626798ee93', months: 6 },
    { h: 'cb5a1b3320c122be8a6d8a78ba2011f46709a5aa917afcc8ce4f57fd40697f04', months: 6 },
    { h: '2d75349901e426a4715b8b8fe9adda4cdc505e54e201bc70b466faa18e2b3dcf', months: 6 },
    { h: '258a64662cc55d22e0259ea720334225515a0b1981a243a95c29a3388b06fc65', months: 6 },
    { h: 'a5a882f7453efe4d65c222ca94f20e1d579bff2578c49fc221b8365c1f4b903c', months: 6 },
    { h: 'ea24a5e004510db7055ec48b3393c77707a671d735018276c4fdbc4a3426bb36', months: 6 },
    { h: '3c043f68fd93b579ceb6f419ffdf7b371d0193664b820917f1d1da85860a27d6', months: 6 },
    { h: '5d64134737479169e5a66ae9a63c602c1481a06a1a8cd325788f604de8f40026', months: 6 },
    { h: '6e195dc1b85e3a5bd384971344be31506f16053f129b2a952d731daea9243732', months: 6 },
    { h: 'cacbeefc034816c1e8ee4432a1d4b4da491672e27435b513bd50aab62bb35a28', months: 6 },
    { h: '69d8b0c817a59376c146269dac75f6554ee6648d2417cb5ed77282fc0e409dda', months: 6 },
    { h: 'a5f95264d089dc36f4460c544178d213689576c84c24bdb6cd9631fcee9d3e75', months: 6 },
    { h: 'f5dbcf1a1a07c83e2f0803800bf76f2fb2e21ce252516b8c7a8447a5dc879816', months: 6 },
    { h: '1fc6ac527d811e61083a0271e48328c2f3dbdafe9a8ccfa802dc713903211455', months: 6 },
    { h: '29c5977d68d56548ae0ab648deda938fe4515706a0e4ad700258ecc82f13efeb', months: 6 },
    { h: '7f0760e0c77ff81f3845d7ada413d9b6db55c1a57f7eeea4cf42a33606ec70c3', months: 6 },
    { h: 'a67408e6cd55de0164a116ba76eb8fe18a036bcd69abdb31700c54e98f3d6ecd', months: 6 },
    { h: '15e16fb4cc48c66afa685215f2367a7da0f1adb6fb32a1b823306842d2b23075', months: 6 },
    { h: '5e16955ac40af099ce61603901bf6a731c904f849c9d751e3e04e0186aee9fff', months: 6 },
    { h: 'ee219f5203b2d8e6703c22b1ba8969cb1b1e4bc70f363c4d38d29265d33c944f', months: 6 },
    { h: '67bb2fb00a8741a8f8f559dae5467265c0bb54534d69d5e9a942c19f1ff6ae13', months: 6 },
    { h: '42efcdaa9dfaf0fd9498053ed8119d20b0a40a9e1090abd785363263d6908cb2', months: 6 },
    { h: 'bc6f0f883bdb97b7bff838c7650096e82a795cd739eed0b98c755e6b1279fb9e', months: 6 },
    { h: '30a57d00303691bc467c6ea8ae356464ac92be15b0d99971ec5137931a968515', months: 6 },
    { h: '67963a3a22cf4ed126671ddd7f6a3f420e14a34c66981034d549bcef7e34ba71', months: 12 },
    { h: 'e4b1448d063d38f7f0e760605f4c40a1baefd62a637948c0b3af50394d81c981', months: 12 },
    { h: '598879a8643dc75fe57c0fabc5d8c5d28dcc341011de12abab2d36c89d8c76a2', months: 12 },
    { h: '8ff0f804e1b84ef2557786d8fda6af6795ab1767d05092a42239d7fd222d88a5', months: 12 },
    { h: '1db76f3afdc7ee6708b55730a6f2aff22e0b426e040edd76c31c5322f5b4e271', months: 12 },
    { h: 'e1a9aadf763a54f9e75f1dfdc256821a14e60b290af972f3417cde2495e24b19', months: 12 },
    { h: '4ff7287305919cb4bb1d8040caf578e79ad04201d6b9c18440db143ea3c1315b', months: 12 },
    { h: 'd1e16b6a40300a17dd5c09cdfe099c2396bd8291ce5fa56ef5f5dc18f7aa23f3', months: 12 },
    { h: '95920ef3275a9f4fbf8bd14257b2d14d96142da0593a3c03f4706fa010ef5d7c', months: 12 },
    { h: '5e1e5079cb91df17d737dfff9f3d833568287bdddf46b51dbff652b2ecff2436', months: 12 },
    { h: '67fa37f331cf022c1e3fe17e3a9f893e81f24e0fbf21f8ed38e0db256cad0179', months: 12 },
    { h: '6ffec54bac2b6787553c2045679be8d341f143d086536cfbdce029a72d959723', months: 12 },
    { h: '6a96ec90da01d7d53851372fd4065cc46ed4dbec39c421e5a915db5fd7114794', months: 12 },
    { h: '47bd9520d5e1ca5fdba5974abb23a36fefd693aec7e2c9bbfb44a37cf9b1cb1c', months: 12 },
    { h: 'c11c7304cf84bda79b27d94e3384b238fd52cf495163f5c3ed077c1d46ff8252', months: 12 },
    { h: '4688d0a9d48f7040674e536b7af1cfc0fba9b3247166a1e01ab77eda21d4f8ef', months: 12 },
    { h: '7dff4ab594da18f9aa093868d5e0e28154a78dc8e0ad9083bbd73c9e98f3795b', months: 12 },
    { h: '3015186268a895c327da06bd0d3785a64724ae26f4c3c90845bf75df9a96829f', months: 12 },
    { h: 'a3af6c4d4b955bcbac7a8782d78ec8ebedaf5b489406d613c504bb08ee3685ce', months: 12 },
    { h: '6387c2392b62a635154f259f2383f7a23f2dd5e54f4792a48e620cf4367e0f30', months: 12 },
    { h: '2b38b226b5a1cdefe9c1370d611d9851dbd0c76c90a79676c013b35c6e9853fe', months: 12 },
    { h: '4042e276fc6f1bd9a0b6baab6d31b6c011bfd2eadb9bc793a10a1b6d34a7aef0', months: 12 },
    { h: '4c829ed0a3b382120421aa6531a250ae9b4db811cfbf622b22345b644225e20e', months: 12 },
    { h: '6a9c83aa5f1ed9c41be31a6c751c513774332c2e693b3f51a3f6cfb23ff4f763', months: 12 },
    { h: 'de24f78da22722091aec07fba90918289fcb6f9d1b9e55ca6dca10e67da7e6e4', months: 12 }
  ];
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function normalize(s) { return String(s == null ? '' : s).trim().toUpperCase(); }

  function hexOf(bytes) {
    var o = '', i, b;
    for (i = 0; i < bytes.length; i++) { b = bytes[i].toString(16); o += b.length === 1 ? '0' + b : b; }
    return o;
  }
  function eqHex(a, b) {
    a = String(a).toLowerCase(); b = String(b).toLowerCase();
    if (a.length !== b.length) return false;
    var x = 0, i;
    for (i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return x === 0;
  }
  function sha256hex(str) {
    if (g.crypto && g.crypto.subtle && typeof TextEncoder === 'function') {
      return g.crypto.subtle.digest('SHA-256', new TextEncoder().encode(str)).then(function (buf) {
        return hexOf(new Uint8Array(buf));
      });
    }
    var crypto;
    try { crypto = require('crypto'); } catch (e) { return Promise.reject(new Error('SHA-256 is not available')); }
    return Promise.resolve(crypto.createHash('sha256').update(str, 'utf8').digest('hex'));
  }
  function hashOf(code, salt) {
    return sha256hex((salt != null ? salt : SALT) + normalize(code));
  }
  function verify(code, opts) {
    opts = opts || {};
    return hashOf(code, opts.salt).then(function (got) {
      return eqHex(got, opts.hash != null ? opts.hash : HASH);
    });
  }

  function storeOf(opts) { return (opts && opts.store) || g.localStorage; }
  function nowOf(opts) {
    if (opts && opts.now != null) {
      var n = opts.now instanceof Date ? opts.now : new Date(opts.now);
      if (!isNaN(n.getTime())) return n;
    }
    return new Date();
  }
  function addMonths(d, n) {
    var x = new Date(d.getTime());
    var y = x.getUTCFullYear(), m = x.getUTCMonth() + n, day = x.getUTCDate();
    y += Math.floor(m / 12);
    m = ((m % 12) + 12) % 12;
    var last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    if (day > last) day = last;
    return new Date(Date.UTC(y, m, day, x.getUTCHours(), x.getUTCMinutes(), x.getUTCSeconds(), x.getUTCMilliseconds()));
  }
  function fmtDate(d) {
    return d.getUTCDate() + ' ' + MON[d.getUTCMonth()] + ' ' + d.getUTCFullYear();
  }
  function prefsSet(key, val) {
    try {
      var P = g.Capacitor && g.Capacitor.Plugins && g.Capacitor.Plugins.Preferences;
      if (P && typeof P.set === 'function') P.set({ key: key, value: val });
    } catch (e) { /* plugin not present */ }
  }
  function lsGet(store, key) {
    try { return store.getItem(key); } catch (e) { return null; }
  }
  function lsSet(store, key, val) {
    store.setItem(key, val);
    prefsSet(key, val);
  }
  function lsDel(store, key) {
    try { store.removeItem(key); } catch (e) { /* ignore */ }
    try {
      var P = g.Capacitor && g.Capacitor.Plugins && g.Capacitor.Plugins.Preferences;
      if (P && typeof P.remove === 'function') P.remove({ key: key });
    } catch (e) { /* ignore */ }
  }
  function readJson(store, key) {
    try {
      var raw = lsGet(store, key);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }
  function lookupTimed(hex, list) {
    list = list || TIMED_CODES;
    var i;
    for (i = 0; i < list.length; i++) {
      if (eqHex(list[i].h, hex)) return list[i];
    }
    return null;
  }
  function timedRecord(store) { return readJson(store || g.localStorage, TIMED_KEY); }
  function timedState(store, opts) {
    var rec = timedRecord(store);
    if (!rec || !rec.at || !rec.exp) return { kind: 'none' };
    var now = nowOf(opts).getTime();
    var at = Date.parse(rec.at), exp = Date.parse(rec.exp);
    if (!isFinite(at) || !isFinite(exp)) return { kind: 'none' };
    if (now < at || now >= exp) return { kind: 'expired', rec: rec, expiredOn: new Date(exp) };
    return { kind: 'timed', rec: rec, until: new Date(exp) };
  }
  function hasPermanent(store) {
    try {
      var c = readJson(store || g.localStorage, KEY);
      return !!(c && c.granted === true);
    } catch (e) { return false; }
  }
  function hasAccess(store, opts) {
    if (hasPermanent(store)) return true;
    return timedState(store || g.localStorage, opts).kind === 'timed';
  }
  function persistPermanent(store) {
    var rec = { v: 1, granted: true, at: new Date().toISOString() };
    lsSet(store || g.localStorage, KEY, JSON.stringify(rec));
    return rec;
  }
  function persistTimed(store, hex, months, now) {
    store = store || g.localStorage;
    var existing = timedRecord(store);
    if (existing && eqHex(existing.h, hex) && existing.at && existing.exp) return existing;
    var at = now;
    var exp = addMonths(at, months);
    var rec = { v: 1, h: String(hex).toLowerCase(), months: months, at: at.toISOString(), exp: exp.toISOString() };
    lsSet(store, TIMED_KEY, JSON.stringify(rec));
    return rec;
  }
  function redeem(code, opts) {
    opts = opts || {};
    var store = storeOf(opts);
    var now = nowOf(opts);
    var timedSalt = opts.timedSalt != null ? opts.timedSalt : TIMED_SALT;
    var timedCodes = opts.timedCodes || TIMED_CODES;
    return verify(code, opts).then(function (permOk) {
      if (permOk) {
        persistPermanent(store);
        return { ok: true, kind: 'permanent' };
      }
      return hashOf(code, timedSalt).then(function (hex) {
        var hit = lookupTimed(hex, timedCodes);
        if (!hit) return { ok: false };
        var rec = persistTimed(store, hex, hit.months, now);
        var st = timedState(store, opts);
        if (st.kind === 'timed') return { ok: true, kind: 'timed', months: rec.months, rec: rec };
        return { ok: false, expired: true, rec: rec };
      });
    });
  }
  function clearForTests(store) {
    store = store || g.localStorage;
    lsDel(store, KEY);
    lsDel(store, TIMED_KEY);
  }

  function el(tag, attrs, kids) {
    var n = document.createElement(tag), k;
    attrs = attrs || {};
    for (k in attrs) {
      if (!Object.prototype.hasOwnProperty.call(attrs, k)) continue;
      if (k === 'text') n.textContent = attrs[k];
      else if (k === 'className') n.className = attrs[k];
      else n.setAttribute(k, attrs[k]);
    }
    (kids || []).forEach(function (c) { if (c) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }
  function paintGranted(root) {
    root.innerHTML = '';
    root.appendChild(el('p', { className: 'mbowner-ok', text: 'This device has owner access. All features are available; no subscription or trial is needed.' }));
  }
  function paintTimed(root, until) {
    root.innerHTML = '';
    root.appendChild(el('p', { className: 'mbowner-ok', text: 'Access code active until ' + fmtDate(until) + '.' }));
  }
  function paintForm(root, opts, expiredOn) {
    root.innerHTML = '';
    if (expiredOn) {
      root.appendChild(el('p', { className: 'mbowner-exp', text: 'Access code expired on ' + fmtDate(expiredOn) + '.' }));
    }
    var lab = el('label', { className: 'mbowner-lab', text: opts.label || 'Owner code' });
    lab.setAttribute('for', opts.inputId || 'mbOwnerCode');
    var input = el('input', { id: opts.inputId || 'mbOwnerCode', type: 'text', name: 'owner-code', autocomplete: 'off', spellcheck: 'false', maxlength: '24', placeholder: PLACEHOLDER, 'aria-label': 'Owner code' });
    input.setAttribute('autocapitalize', 'characters');
    var btn = el('button', { type: 'button', className: 'mbowner-go', text: opts.button || 'Redeem' });
    var msg = el('p', { className: 'mbowner-msg', role: 'status' });
    var row = el('div', { className: 'mbowner-row' }, [input, btn]);
    root.appendChild(lab); root.appendChild(row); root.appendChild(msg);
    function run() {
      msg.textContent = '';
      btn.disabled = true;
      var go = (g.MBOwner && typeof g.MBOwner.redeem === 'function') ? g.MBOwner.redeem : redeem;
      go(input.value, opts).then(function (r) {
        btn.disabled = false;
        if (r.ok) { input.value = ''; paintStatus(root, opts); if (typeof opts.onGranted === 'function') opts.onGranted();
          try { if (g.document && g.document.dispatchEvent && typeof Event === 'function') g.document.dispatchEvent(new Event('mb-owner-unlock')); } catch (e) { /* no DOM */ } }   // store builds: ads off at once
        else if (r.expired && r.rec && r.rec.exp) {
          input.value = '';
          paintForm(root, opts, new Date(r.rec.exp));
        } else msg.textContent = 'That code was not accepted.';
      }).catch(function () {
        btn.disabled = false;
        msg.textContent = 'That code could not be checked on this device.';
      });
    }
    btn.addEventListener('click', run);
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); run(); } });
  }
  function paintStatus(root, opts) {
    opts = opts || {};
    var store = storeOf(opts);
    if (hasPermanent(store)) { paintGranted(root); return; }
    var st = timedState(store, opts);
    if (st.kind === 'timed') { paintTimed(root, st.until); return; }
    paintForm(root, opts, st.kind === 'expired' ? st.expiredOn : null);
  }
  function mountForm(root, opts) {
    opts = opts || {};
    if (!root) return null;
    paintStatus(root, opts);
    return root;
  }
  function boot() {
    if (typeof document === 'undefined') return;
    ['ownerForm', 'landOwnerForm', 'wpOwnerForm'].forEach(function (id) {
      var n = document.getElementById(id);
      if (n) mountForm(n, id === 'landOwnerForm' ? { onGranted: function () {
        var go = document.getElementById('landOwnerGo'); if (go) go.hidden = false;
      } } : null);
    });
  }

  g.MBOwner = {
    SALT: SALT, HASH: HASH, KEY: KEY, PLACEHOLDER: PLACEHOLDER,
    TIMED_SALT: TIMED_SALT, TIMED_KEY: TIMED_KEY, TIMED_CODES: TIMED_CODES,
    normalize: normalize, hashOf: hashOf, verify: verify, addMonths: addMonths, fmtDate: fmtDate,
    hasAccess: hasAccess, redeem: redeem, mountForm: mountForm, clearForTests: clearForTests,
    timedState: timedState
  };
  if (typeof document === 'undefined') return;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(typeof window !== 'undefined' ? window : globalThis);
