// Node tests for the native subscription gate + owner-code wiring (no browser).
// Run: node tests/native-sub.test.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const sub = fs.readFileSync(path.join(ROOT, 'public', 'js', 'native-sub.js'), 'utf8');
const cfg = fs.readFileSync(path.join(ROOT, 'public', 'js', 'mbsub-config.js'), 'utf8');
const css = fs.readFileSync(path.join(ROOT, 'public', 'css', 'native-sub.css'), 'utf8');
const html = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(ROOT, 'public', 'sw.js'), 'utf8');
const PLACEHOLDER = 'MEDI-XXXX-XXXX-XXXX';
function plaintextCodes(s) {
  return (String(s).match(/MEDI-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}/g) || []).filter(c => c !== PLACEHOLDER);
}
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

ok(/if \(!C \|\| !C\.isNativePlatform \|\| !C\.isNativePlatform\(\) \|\| !CFG\) return/.test(sub), 'native-sub.js no-ops unless Capacitor is native');
ok(/function ownerOk\(\)/.test(sub) && /if \(ownerOk\(\)\) return true/.test(sub), 'entitled() is true when MBOwner.hasAccess() (permanent or unexpired timed)');
ok(/mbsubOwnerForm/.test(sub) && /mountForm/.test(sub) && /Enter owner or access code/.test(sub), 'paywall exposes Enter owner or access code under Restore/Redeem');
ok(/mbsub-code/.test(sub) && /mbsub-code/.test(css), 'code-entry control is a full-width paywall button');
ok(/Medibrisa Software Ltd/.test(sub), 'paywall names Medibrisa Software Ltd');
ok(/js\/owner-code\.js/.test(sub), 'native-sub.js points at hash-only owner-code.js');
ok(plaintextCodes(sub).length === 0 && plaintextCodes(cfg).length === 0, 'native-sub sources embed no plaintext owner code');
ok(/ca\.jfdelara\.mblogs\.yearly/.test(cfg) && /ca\.jfdelara\.mblogs\.monthly/.test(cfg), 'mbsub-config.js has yearly and monthly product ids');
ok(/CA\$129\.99/.test(cfg) && /CA\$14\.99/.test(cfg), 'fallback prices are CA$129.99 / CA$14.99');
ok(/\.mbsub-gate/.test(css) && /\.mbsub-owner/.test(css), 'native-sub.css styles the gate and owner form');
ok(/css\/native-sub\.css/.test(html) && /js\/mbsub-config\.js/.test(html) && /js\/native-sub\.js/.test(html), 'index.html loads native-sub css/config/js');
ok(html.indexOf('js/owner-code.js') < html.indexOf('js/mbsub-config.js') && html.indexOf('js/mbsub-config.js') < html.indexOf('js/native-sub.js'), 'script order is owner-code, mbsub-config, native-sub');
ok(/css\/native-sub\.css/.test(sw) && /js\/native-sub\.js/.test(sw) && /js\/mbsub-config\.js/.test(sw), 'service worker caches native-sub assets');

const g = { window: null, document: { readyState: 'complete', addEventListener() {} }, localStorage: { getItem() { return null; }, setItem() {} } };
g.window = g;
vm.runInNewContext(cfg + '\n' + sub, g);
ok(g.MB_SUB && g.MB_SUB.app === 'mblogs', 'mbsub-config.js sets window.MB_SUB');
ok(typeof g.mbSubEntitled !== 'function', 'without Capacitor the gate does not install mbSubEntitled (web/desktop stay free)');

const ownerSrc = fs.readFileSync(path.join(ROOT, 'public', 'js', 'owner-code.js'), 'utf8');
const crypto = require('crypto');
const dummySalt = 'owner-code-unit-salt';
const dummyCode = 'unit-vector-not-a-store-code';
const dummyHash = crypto.createHash('sha256').update(dummySalt + dummyCode.toUpperCase(), 'utf8').digest('hex');

function memStore(seed) {
  const d = Object.assign({}, seed || {});
  return {
    getItem(k) { return Object.prototype.hasOwnProperty.call(d, k) ? d[k] : null; },
    setItem(k, v) { d[k] = String(v); },
    removeItem(k) { delete d[k]; }
  };
}
function node(tag) {
  const n = {
    tagName: String(tag || 'div').toUpperCase(),
    children: [],
    listeners: {},
    attrs: {},
    parent: null,
    className: '',
    id: '',
    textContent: '',
    value: '',
    hidden: false,
    disabled: false,
    style: {},
    setAttribute(k, v) {
      this.attrs[k] = String(v);
      if (k === 'id') this.id = String(v);
      if (k === 'class') this.className = String(v);
    },
    getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; },
    appendChild(c) {
      if (typeof c === 'string') c = node('#text'), c.textContent = arguments[0];
      c.parent = this;
      this.children.push(c);
      return c;
    },
    remove() {
      if (!this.parent) return;
      this.parent.children = this.parent.children.filter(x => x !== this);
      this.parent = null;
    },
    addEventListener(t, fn) { (this.listeners[t] = this.listeners[t] || []).push(fn); },
    click() { (this.listeners.click || []).forEach(fn => fn({ preventDefault() {} })); },
    focus() { n._focused = this; },
    querySelector(sel) { return query(this, sel)[0] || null; },
    querySelectorAll(sel) { return query(this, sel); }
  };
  Object.defineProperty(n, 'innerHTML', {
    set(v) {
      if (v === '') { this.children.forEach(c => { c.parent = null; }); this.children = []; }
    },
    get() { return this.children.map(c => c.id || c.tagName).join(','); }
  });
  return n;
}
function walk(n, acc) {
  acc.push(n);
  (n.children || []).forEach(c => walk(c, acc));
  return acc;
}
function query(root, sel) {
  const all = walk(root, []);
  if (sel.charAt(0) === '#') return all.filter(x => x.id === sel.slice(1));
  if (sel.charAt(0) === '.') return all.filter(x => (' ' + (x.className || '') + ' ').indexOf(' ' + sel.slice(1) + ' ') > -1);
  const tag = sel.toUpperCase();
  return all.filter(x => x.tagName === tag);
}
function byText(root, text) {
  return walk(root, []).find(x => x.textContent === text);
}
function flush(ms) {
  return new Promise(function (resolve) { setTimeout(resolve, ms == null ? 40 : ms); });
}

(async () => {
  const store = memStore({ 'mbsub.live.mblogs': 'true' });
  const body = node('body');
  const doc = node('#document');
  doc.body = body;
  doc.readyState = 'complete';
  doc.addEventListener = function () {};
  doc.createElement = function (tag) { return node(tag); };
  doc.createTextNode = function (t) { const x = node('#text'); x.textContent = t; return x; };
  doc.getElementById = function (id) { return walk(body, []).find(x => x.id === id) || null; };
  const NP = {
    getPurchases: async () => ({ purchases: [] }),
    getProducts: async () => ({ products: [{ identifier: 'ca.jfdelara.mblogs.yearly', priceString: 'CA$129.99' }] }),
    restorePurchases: async () => {},
    presentOfferCodeRedeemSheet: async () => {}
  };
  const sandbox = {
    crypto: { subtle: crypto.webcrypto.subtle },
    TextEncoder, Date, console, URLSearchParams,
    localStorage: store,
    document: doc,
    window: null,
    Capacitor: {
      isNativePlatform: () => true,
      getPlatform: () => 'ios',
      Plugins: { NativePurchases: NP }
    }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.runInNewContext(ownerSrc + '\n' + cfg + '\n' + sub, sandbox);
  await flush();
  ok(typeof sandbox.mbSubEntitled === 'function', 'native Capacitor + NativePurchases installs the paywall (mbSubEntitled)');
  ok(sandbox.mbSubEntitled() === false, 'with live products and no purchase, entitled() is false');
  const gate = body.children.find(x => (x.className || x.attrs.class) === 'mbsub-gate' || x.getAttribute('class') === 'mbsub-gate');
  ok(!!gate, 'paywall modal is attached when live() && !entitled()');
  const openBtn = gate && byText(gate, 'Enter owner or access code');
  ok(!!openBtn && openBtn.getAttribute('class') === 'mbsub-code', 'paywall shows a full-width Enter owner or access code button');
  ok(!!byText(gate, 'Restore purchases'), 'Restore purchases stays on the paywall');
  ok(!!byText(gate, 'Redeem a code'), 'iOS Apple offer-code Redeem a code stays distinct from owner entry');

  openBtn.click();
  const input = doc.getElementById('mbsubOwnerCode');
  const redeemBtn = gate && byText(gate, 'Redeem');
  ok(!!input && input.getAttribute('placeholder') === 'MEDI-XXXX-XXXX-XXXX', 'button opens an owner/access code input with the MEDI placeholder');
  ok(input.getAttribute('autocapitalize') === 'characters', 'code input autocapitalizes');
  ok(!!redeemBtn, 'opened form has a Redeem button');

  const origRedeem = sandbox.MBOwner.redeem.bind(sandbox.MBOwner);
  sandbox.MBOwner.redeem = function (code, opts) {
    return origRedeem(code, Object.assign({}, opts, { salt: dummySalt, hash: dummyHash }));
  };

  input.value = 'nope';
  redeemBtn.click();
  await flush();
  const err = walk(gate, []).find(x => x.className === 'mbowner-msg');
  ok(err && err.textContent === 'That code was not accepted.', 'wrong code shows an inline error and leaves the paywall up');
  ok(body.children.indexOf(gate) > -1, 'paywall stays after a rejected code');

  input.value = dummyCode;
  redeemBtn.click();
  await flush();
  ok(sandbox.MBOwner.hasAccess(store), 'valid owner code grants access');
  ok(sandbox.mbSubEntitled() === true, 'valid owner code makes entitled() true');
  ok(body.children.indexOf(gate) < 0, 'valid owner code dismisses the paywall immediately');

  console.log(fails ? 'FAILS ' + fails : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
