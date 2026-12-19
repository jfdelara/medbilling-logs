// Cold-load: heavy export libraries (jsPDF, zip.js, DocxLite, XlsxLite) must not be on first paint.
// They stay in the service-worker precache so offline export still works. Run: node tests/lazy-export-libs.test.js
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const html = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');
const sw = fs.readFileSync(path.join(root, 'public/sw.js'), 'utf8');
const report = fs.readFileSync(path.join(root, 'public/js/report.js'), 'utf8');
const app = fs.readFileSync(path.join(root, 'public/js/app.js'), 'utf8');
const HEAVY = ['js/docx.js', 'js/xlsx.js', 'js/vendor/zip.min.js', 'js/vendor/jspdf.umd.min.js'];
for (const src of HEAVY) {
  ok(!new RegExp(`<script[^>]+src="${src.replace(/\./g, '\\.')}"`).test(html), `index.html does not load ${src} on first paint`);
  ok(sw.includes(`'${src}'`), `sw.js still precaches ${src} for offline export`);
}
ok(/<script src="js\/report\.js"><\/script>/.test(html), 'index.html still loads report.js (time helpers + lazy loaders)');
ok(/lazy-export/.test(sw), 'sw.js cache version bumped for the lazy-export change (' + ((sw.match(/const V = '([^']+)'/) || [])[1] || '?') + ')');
ok(/async function needPdf/.test(report) && /async function needZip/.test(report) && /loadScript\('js\/vendor\/jspdf\.umd\.min\.js'\)/.test(report), 'report.js lazy-loads jsPDF and zip.js');
ok(/await needPdf\(\)/.test(report) && /await needDocx\(\)/.test(report) && /await needXlsx\(\)/.test(report), 'PDF / Word / Excel builders wait for their libraries');
ok(/await R\.needZip\(\)/.test(app) && /await R\.xlsx\(/.test(app), 'app.js waits for zip.js and async xlsx before encrypting an export');
ok(/needPdf, needDocx, needXlsx, needZip/.test(report), 'BLR exposes needPdf / needDocx / needXlsx / needZip');
console.log(fails ? fails + ' FAIL' : 'ALL PASS');
process.exit(fails ? 1 : 0);
