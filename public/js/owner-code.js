/* Medibrisa owner master code (Logs and Fee Desk share the same salt + hash).
   Verify ONLY by hash: SHA-256(salt + normalized code). Never store or embed the plaintext code.
   A match grants full, permanent owner access on this device (localStorage only; not the vault).
   It does not replace the app passcode and does not change data encryption. */
(function (g) {
  'use strict';
  var SALT = '8cbdc092dff936f7bbf5327b24381531';
  var HASH = '36a47458b18510ffdbe9835ba27ccc2a98e8587105fc4a72f3c7ea410fa98465';
  var KEY = 'mb.owner.v1';
  var PLACEHOLDER = 'MEDI-XXXX-XXXX-XXXX';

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
  function hasAccess(store) {
    try {
      var raw = (store || g.localStorage).getItem(KEY);
      var c = raw ? JSON.parse(raw) : null;
      return !!(c && c.granted === true);
    } catch (e) { return false; }
  }
  function persist(store) {
    var rec = { v: 1, granted: true, at: new Date().toISOString() };
    (store || g.localStorage).setItem(KEY, JSON.stringify(rec));
    return rec;
  }
  function redeem(code, opts) {
    opts = opts || {};
    return verify(code, opts).then(function (ok) {
      if (!ok) return { ok: false };
      persist(storeOf(opts));
      return { ok: true };
    });
  }
  function clearForTests(store) {
    try { (store || g.localStorage).removeItem(KEY); } catch (e) { /* ignore */ }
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
  function mountForm(root, opts) {
    opts = opts || {};
    if (!root) return null;
    var store = storeOf(opts);
    function done() { paintGranted(root); if (typeof opts.onGranted === 'function') opts.onGranted(); }
    if (hasAccess(store)) { done(); return root; }
    root.innerHTML = '';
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
      redeem(input.value, opts).then(function (r) {
        btn.disabled = false;
        if (r.ok) { input.value = ''; done(); }
        else msg.textContent = 'That code was not accepted.';
      }).catch(function () {
        btn.disabled = false;
        msg.textContent = 'That code could not be checked on this device.';
      });
    }
    btn.addEventListener('click', run);
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); run(); } });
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
    normalize: normalize, hashOf: hashOf, verify: verify,
    hasAccess: hasAccess, redeem: redeem, mountForm: mountForm, clearForTests: clearForTests
  };
  if (typeof document === 'undefined') return;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(typeof window !== 'undefined' ? window : globalThis);
