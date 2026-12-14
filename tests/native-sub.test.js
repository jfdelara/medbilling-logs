// Node tests for the native "Remove ads" subscription (no paywall since 13 Dec 2026: free with one bottom banner,
// Jose 6 Dec 2026) + owner-code wiring (no browser).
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
ok(/function ownerOk\(\)/.test(sub) && /return ownerOk\(\) \|\| subscribed\(\)/.test(sub), 'entitled() (ads off) is true for MBOwner.hasAccess() or an active Remove-ads subscription');
ok(!/mbsub-gate/.test(sub) && !/aria-modal/.test(sub), 'no paywall: native-sub.js never builds a blocking subscription gate (free with banner, Jose 6 Dec 2026)');
ok(/mbsub-change/.test(sub) && /window\.MBSub = /.test(sub), 'native-sub.js exposes window.MBSub and fires mbsub-change for js/native-ads.js');
ok(/Medibrisa Software Ltd/.test(sub), 'native-sub.js names Medibrisa Software Ltd');
ok(/js\/owner-code\.js/.test(sub), 'native-sub.js points at hash-only owner-code.js');
ok(plaintextCodes(sub).length === 0 && plaintextCodes(cfg).length === 0, 'native-sub sources embed no plaintext owner code');
ok(/ca\.jfdelara\.mblogs\.yearly/.test(cfg) && /ca\.jfdelara\.mblogs\.monthly/.test(cfg), 'mbsub-config.js has yearly and monthly product ids');
ok(/CA\$129\.99/.test(cfg) && /CA\$14\.99/.test(cfg), 'fallback prices are CA$129.99 / CA$14.99');
ok(/\.mbowner-row/.test(css) && /\.mbowner-msg/.test(css), 'native-sub.css styles the owner-code form (Settings > Owner access)');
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
  let changes = 0;
  doc.addEventListener = function () {};
  doc.dispatchEvent = function (ev) { if (ev && ev.type === 'mbsub-change') changes++; return true; };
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
    TextEncoder, Date, console, URLSearchParams, Event: class { constructor(t) { this.type = t; } },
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
  ok(typeof sandbox.mbSubEntitled === 'function' && !!sandbox.MBSub, 'native Capacitor + NativePurchases installs the Remove-ads API (mbSubEntitled, MBSub)');
  ok(sandbox.mbSubEntitled() === false, 'with live products and no purchase, entitled() is false (ads show)');
  ok(sandbox.MBSub.live() === true && sandbox.MBSub.price(sandbox.MB_SUB.products[0]) === 'CA$129.99', 'store price is read for the yearly plan');
  ok(!walk(body, []).some(x => /mbsub-gate/.test(x.className || x.getAttribute('class') || '')), 'no paywall modal is ever attached: every feature stays open');
  ok(changes > 0, 'mbsub-change fires after the store check');

  const origRedeem = sandbox.MBOwner.redeem.bind(sandbox.MBOwner);
  sandbox.MBOwner.redeem = function (code, opts) {
    return origRedeem(code, Object.assign({}, opts, { salt: dummySalt, hash: dummyHash }));
  };
  const r0 = await sandbox.MBOwner.redeem('nope', {});
  ok(!(r0 && r0.ok) && sandbox.mbSubEntitled() === false, 'a wrong owner code changes nothing');
  const r1 = await sandbox.MBOwner.redeem(dummyCode, {});
  ok(r1 && r1.ok && sandbox.MBOwner.hasAccess(store), 'valid owner code grants access');
  ok(sandbox.mbSubEntitled() === true, 'valid owner code makes entitled() true (ads off on this device)');

  sandbox.MBOwner.clearForTests(store);
  ok(!sandbox.MBOwner.hasAccess(store) && sandbox.mbSubEntitled() === false, 'without the owner code and without a subscription the ads show again');
  store.setItem('mbsub.mblogs', JSON.stringify({ productId: 'ca.jfdelara.mblogs.monthly', expires: Date.now() + 864e5, checkedAt: Date.now() }));
  ok(sandbox.MBSub.subscribed() === true && sandbox.mbSubEntitled() === true, 'an active monthly subscription turns the ads off');
  store.setItem('mbsub.mblogs', JSON.stringify({ productId: 'ca.jfdelara.mblogs.monthly', expires: Date.now() - 1000, checkedAt: Date.now() }));
  ok(sandbox.MBSub.subscribed() === false, 'an expired subscription shows ads again');

  console.log(fails ? 'FAILS ' + fails : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
