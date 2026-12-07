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
ok(/function ownerOk\(\)/.test(sub) && /if \(ownerOk\(\)\) return true/.test(sub), 'entitled() is true when MBOwner.hasAccess()');
ok(/mbsubOwnerForm/.test(sub) && /mountForm/.test(sub) && /Or enter an owner code/.test(sub), 'paywall mounts an owner redeem form');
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

console.log(fails ? 'FAILS ' + fails : 'ALL PASS');
process.exit(fails ? 1 : 0);
