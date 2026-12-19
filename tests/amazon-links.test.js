// Medibrisa rule 11 (Amazon Associates): one quiet "Shop on Amazon" list at the end of the Resources tab only.
// Every Amazon link is an amazon.ca search link with the medibrisa-20 tag, opened outside the app, with the disclosure
// right beside it; no Amazon link anywhere else (Today grid, History, Claims, entry window, Settings, Clinical Resources,
// any script), never part of the ad code, and shown to subscribers too (not an ad).
// Run: node tests/amazon-links.test.js
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
const root = path.join(__dirname, '..');
let fails = 0, n = 0; const ok = (c, m) => { n++; console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const A = require(path.join(root, 'scripts/build-amazon-links.js'));
const DISC = 'As an Amazon Associate, Medibrisa Software Ltd. earns from qualifying purchases. The price is the same for you.';
const LINK_RE = /^https:\/\/www\.amazon\.ca\/s\?k=[A-Za-z0-9%\-._~]+&tag=medibrisa-20$/;

// ---- link builder (as dive-app gear.js) ----
ok(A.AMAZON_TAGS_DEFAULT.ca === 'medibrisa-20', 'amazon.ca tag is medibrisa-20');
ok(JSON.stringify(Object.keys(A.AMAZON_STORES)) === '["ca"]' && A.AMAZON_STORES.ca === 'www.amazon.ca', 'amazon.ca only');
ok(A.AMAZON_DISCLOSURE === DISC, 'disclosure text exact');
const l1 = A.amazonLink('ICD-9 code book & guide');
ok(l1.tagged && l1.host === 'www.amazon.ca' && l1.url === 'https://www.amazon.ca/s?k=ICD-9%20code%20book%20%26%20guide&tag=medibrisa-20', 'builder: search link, words encoded, tag added ' + l1.url);
ok(LINK_RE.test(A.amazonLink('  medical   billing ').url) && A.amazonLink('  medical   billing ').url.includes('k=medical%20billing&'), 'builder: spaces tidied');
ok(!A.amazonLink('x', { tags: { ca: 'bad tag!' } }).tagged && !A.amazonLink('x', { tags: { ca: 'bad tag!' } }).url.includes('tag='), 'builder: an invalid tag is never sent');
ok(LINK_RE.test(A.amazonLink('').url), 'builder: empty words still give a tagged search link');
ok(A.AMAZON_ITEMS.length >= 3 && A.AMAZON_ITEMS.length <= 6, `a few items (${A.AMAZON_ITEMS.length})`);
ok(A.AMAZON_ITEMS.every(i => /billing|coding|code|terminology|ICD/i.test(i.name + ' ' + i.q)), 'items are billing and coding guides');
ok(A.AMAZON_ITEMS.every(i => LINK_RE.test(A.amazonLink(i.q).url)), 'every item link is https://www.amazon.ca/s?k=…&tag=medibrisa-20');

// ---- page ----
const r = spawnSync('node', [path.join(root, 'scripts/build-amazon-links.js'), '--check'], { encoding: 'utf8' });
ok(r.status === 0, 'index.html matches the builder ' + (r.stdout + r.stderr).trim());
const page = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');
const a = page.indexOf(A.START), b = page.indexOf(A.END);
ok(a > 0 && b > a && page.split(A.START).length === 2, 'exactly one Shop on Amazon block');
const block = page.slice(a, b);
const sec = (id) => { const s = page.indexOf(`<section id="${id}"`); return [s, page.indexOf('</section>', s)]; };
const [rs, re] = sec('tab-res');
ok(rs > 0 && a > rs && b < re, 'the block is inside the Resources tab');
ok(a > page.indexOf('<!-- clinical-resources:end'), 'after Clinical Resources and the billing sites (end of the tab)');
ok(/<summary><h3>Shop on Amazon<\/h3><\/summary>/.test(block), 'heading "Shop on Amazon"');
const un = s => s.replace(/&amp;/g, '&');
const hrefs = [...block.matchAll(/<a href="([^"]+)"([^>]*)>([^<]+)<\/a>/g)].map(m => ({ url: un(m[1]), attrs: m[2], name: m[3] }));
ok(hrefs.length === A.AMAZON_ITEMS.length, `one link per item (${hrefs.length})`);
ok(hrefs.every(h => LINK_RE.test(h.url)), 'every link on the page: https://www.amazon.ca/s?k=…&tag=medibrisa-20');
ok(hrefs.every(h => /target="_blank"/.test(h.attrs) && /noreferrer/.test(h.attrs) && /external/.test(h.attrs) && /referrerpolicy="no-referrer"/.test(h.attrs)), 'links open outside the app (browser / Amazon app), no referrer');
const card = block.slice(block.indexOf('<details'), block.indexOf('</details>') + 10);
ok(card.includes(`<p class="small muted amzdisc">${DISC}</p>`) && card.indexOf(DISC) > card.lastIndexOf('</a>') && card.indexOf('<ul>') > 0, 'disclosure right beside the links, in the same card');
ok(!/hidden|data-ad|adonly|ads-only|position:\s*fixed|<(iframe|img|script|embed|object|dialog)/i.test(block), 'quiet list: not hidden for subscribers, not an ad, no banner, pop-up or embed');
ok(!/uli|phn|patient|\$\{|name=|email/i.test(hrefs.map(h => h.url).join(' ')), 'nothing about the user or the log in a link');

// ---- nowhere else ----
const outside = page.slice(0, a) + page.slice(b);
ok(!/amazon\.[a-z.]+\//i.test(outside) && !/medibrisa-20/.test(outside), 'no Amazon link anywhere else in index.html (Today grid, History, Claims, entry window, Settings, manual)');
for (const id of ['tab-today', 'tab-fav', 'tab-history', 'tab-claims', 'tab-data']) {
  const [s, e] = sec(id);
  ok(s > 0 && !/amazon/i.test(page.slice(s, e)), `no Amazon in #${id}`);
}
const crEnd = page.indexOf('<!-- clinical-resources:end');
ok(!/amazon/i.test(page.slice(page.indexOf('<!-- clinical-resources:start'), crEnd)), 'no Amazon in the Clinical Resources list');
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(f => f.isDirectory() ? walk(path.join(d, f.name)) : [path.join(d, f.name)]);
const code = walk(path.join(root, 'public')).filter(f => /\.(js|css|json|webmanifest)$/.test(f) && !/vendor/.test(f));
const hits = code.filter(f => /amazon\.[a-z.]+\/|amzn\.|medibrisa-20|Amazon Associate/i.test(fs.readFileSync(f, 'utf8')));
ok(hits.length === 0, `no Amazon link in any script, style or data file (clinical, grid, claims, entry, ads code): ${hits.map(f => path.relative(root, f)).join(', ') || 'none'}`);
ok(!/amazon/i.test(fs.readFileSync(path.join(root, 'clinical-resources.json'), 'utf8')), 'no Amazon in the shared clinical-resources.json');

console.log(fails ? `FAILS ${fails} of ${n}` : `ALL PASS (${n})`); process.exit(fails ? 1 : 0);
