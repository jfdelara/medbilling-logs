#!/usr/bin/env node
// Medibrisa rule 11 (Amazon Associates, Jose 18 Dec 2026): one quiet "Shop on Amazon" list at the end of the Resources
// tab, written into public/index.html from AMAZON_ITEMS below. Search links on amazon.ca with Medibrisa's Associates tag
// (nothing about the user or the log in a link), opened in the device's browser / Amazon app, and the disclosure right
// beside the links. Never on the Today grid, Claims, entry window or any other screen; never a banner or pop-up.
// Same link builder as dive-app apps/tec-planner-web/gear.js (amazonLink, AMAZON_TAGS_DEFAULT, AMAZON_DISCLOSURE).
// Usage: node scripts/build-amazon-links.js [--check]     (--check: exit 1 if index.html is out of date)
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), PAGE = path.join(ROOT, 'public', 'index.html');
const START = '<!-- amazon-links:start (scripts/build-amazon-links.js; do not edit by hand) -->', END = '<!-- amazon-links:end -->';

const AMAZON_STORES = Object.freeze({ ca: 'www.amazon.ca' });                // rule 11: amazon.ca only
const AMAZON_TAGS_DEFAULT = Object.freeze({ ca: 'medibrisa-20' });          // Medibrisa Software Ltd. Amazon.ca Associates Store ID
const AMAZON_DISCLOSURE = 'As an Amazon Associate, Medibrisa Software Ltd. earns from qualifying purchases. The price is the same for you.';
// Billing and coding guides only (rule 11: MedBilling Logs). Search words, never anything from the log.
const AMAZON_ITEMS = Object.freeze([
  { id: 'billing-coding', name: 'Medical billing and coding guides', q: 'medical billing and coding guide' },
  { id: 'icd9-book', name: 'ICD-9-CM diagnosis code books', q: 'ICD-9-CM code book' },
  { id: 'icd10-book', name: 'ICD-10 coding guides', q: 'ICD-10 coding guide' },
  { id: 'coding-exam', name: 'Medical coding study guides', q: 'medical coding study guide' },
  { id: 'terminology', name: 'Medical terminology for billing', q: 'medical terminology for billing and coding' },
]);
const TAG_RE = /^[A-Za-z0-9-]{3,40}$/;

/** Amazon search link for some words on amazon.ca, with the Associates tag. */
function amazonLink(words, { store = 'ca', tags = AMAZON_TAGS_DEFAULT } = {}) {
  const host = AMAZON_STORES[store] ?? AMAZON_STORES.ca;
  const tag = TAG_RE.test(tags?.[store] ?? '') ? tags[store] : '';
  const q = String(words || '').replace(/\s+/g, ' ').trim() || 'medical billing and coding guide';
  return { url: `https://${host}/s?k=${encodeURIComponent(q)}${tag ? `&tag=${encodeURIComponent(tag)}` : ''}`, host, tagged: !!tag };
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function build() {
  const rows = AMAZON_ITEMS.map((i) => `<li data-amz="${esc(i.id)}"><a href="${esc(amazonLink(i.q).url)}" target="_blank" rel="noopener noreferrer external sponsored" referrerpolicy="no-referrer">${esc(i.name)}</a></li>`);
  return START + '\n'
    + '    <details class="card res fold amzsec" id="amzCard"><summary><h3>Shop on Amazon</h3></summary>'
    + '<p class="small muted amzd">Billing and coding guides on Amazon.ca. Opens in your browser or the Amazon app; nothing from the app is sent.</p>'
    + `<ul>${rows.join('')}</ul>`
    + `<p class="small muted amzdisc">${esc(AMAZON_DISCLOSURE)}</p></details>\n    ` + END;
}

function main() {
  const page = fs.readFileSync(PAGE, 'utf8');
  if (page.split(START).length !== 2 || page.split(END).length !== 2) { console.error('markers missing in public/index.html'); process.exit(1); }
  const a = page.indexOf(START), b = page.indexOf(END) + END.length;
  const next = page.slice(0, a) + build() + page.slice(b);
  if (process.argv.includes('--check')) {
    if (next !== page) { console.error('public/index.html is out of date: run node scripts/build-amazon-links.js'); process.exit(1); }
  } else if (next !== page) fs.writeFileSync(PAGE, next);
  console.log(`Shop on Amazon OK (${AMAZON_ITEMS.length} links)`);
}

module.exports = { AMAZON_STORES, AMAZON_TAGS_DEFAULT, AMAZON_DISCLOSURE, AMAZON_ITEMS, amazonLink, build, START, END };
if (require.main === module) main();
