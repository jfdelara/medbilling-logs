// Medibrisa rule 7: the Resources tab opens with the shared Clinical Resources list (clinical-resources.json): same
// sections and order, plain https links that open outside the app, one access label each, nothing unconfirmed.
// Run: node tests/clinical-resources.test.js
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
const root = path.join(__dirname, '..');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const list = JSON.parse(fs.readFileSync(path.join(root, 'clinical-resources.json'), 'utf8'));
const page = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');
const r = spawnSync('python3', [path.join(root, 'scripts/build-clinical-resources.py'), '--check'], { encoding: 'utf8' });
ok(r.status === 0, 'index.html matches the shared list ' + (r.stdout + r.stderr).trim());
const block = page.slice(page.indexOf('<!-- clinical-resources:start'), page.indexOf('<!-- clinical-resources:end'));
ok(page.indexOf('id="tab-res"') < page.indexOf(block) && block.includes('>Clinical Resources</h2>'), 'Clinical Resources heading is in the Resources tab');
const un = s => s.replace(/&amp;/g, '&').replace(/&#x27;/g, "'");
const LABEL = { open: 'Free', subscription: 'Your subscription', 'ahs-staff': 'AHS staff sign-in' };
const shown = [...block.matchAll(/<li data-cr="([^"]+)"><a href="([^"]+)"([^>]*)>([^<]+)<\/a> <span class="cracc">([^<]+)<\/span><\/li>/g)].map(m => ({ id: m[1], url: un(m[2]), attrs: m[3], name: un(m[4]), label: m[5] }));
ok(shown.length === (block.match(/<li/g) || []).length && shown.length > 0, `every row is one plain link and one label (${shown.length})`);
const all = list.sections.flatMap(s => s.items), ids = new Set(shown.map(x => x.id));
ok(JSON.stringify(all.filter(i => ids.has(i.id)).map(i => [i.id, i.url, i.name, LABEL[i.access]])) === JSON.stringify(shown.map(x => [x.id, x.url, x.name, x.label])), 'names, addresses, labels and order are those of the shared list');
const missing = all.filter(i => !ids.has(i.id));
ok(missing.every(i => i.verify), 'only items still marked verify may be left out: ' + (missing.map(i => i.id).join(', ') || 'none'));
const heads = [...block.matchAll(/<h3>([^<]+)<\/h3>/g)].map(m => un(m[1]));
ok(JSON.stringify(heads) === JSON.stringify(list.sections.filter(s => s.items.some(i => ids.has(i.id))).map(s => s.title)), 'same sections, same order: ' + heads.join(' | '));
ok(shown.every(x => /target="_blank"/.test(x.attrs) && /noreferrer/.test(x.attrs) && /referrerpolicy="no-referrer"/.test(x.attrs) && x.url.startsWith('https://')), 'links open in the browser, https, no referrer');
ok(!/<(iframe|img|script|embed|object)/i.test(block), 'nothing embedded, no logos');
console.log(fails ? 'FAILS ' + fails : 'ALL PASS'); process.exit(fails ? 1 : 0);
