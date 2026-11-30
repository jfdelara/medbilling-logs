// SOMB 2026-11-16 (Med 295) warnings in Medibrisa MedBilling Logs. Synthetic data only.
// (b) HSC 03.01X / 03.01Y / 03.01Z, any combination: at most 10 per physician per day and 2 per patient per day.
//     Logs warns (toast + audit) and still saves the entry; no warning at or under the limits, none for other codes.
// (c) Saved favourites with the deleted 03.05JA / 03.05JC: the Favourites tab shows them with a "Code retired" warning
//     (they no longer disappear), a tap warns instead of inserting, and nothing is deleted (mb.favs unchanged). A saved
//     code set (Track again) with 03.05JA shows the same warning, still starts, and stays saved.
// Run: cd /workspace/pwtest && BASE=http://127.0.0.1:PORT/ node <repo>/tests/somb-nov16-warnings.test.js
const { chromium, webkit } = require('./helpers/cr-welcome');
const BASE = (process.env.BASE || 'http://127.0.0.1:18998/').replace(/\/?$/, '/');
const LOGS = BASE + 'medbilling-logs/', PIN = '48203917';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const FAVS = ['H:03.04A', 'H:03.05JA', 'I:650', 'H:03.05JC'];
const SEED = { 'mb.skill': 'GP', 'mb.jur': 'AB', 'mb.favs': JSON.stringify(FAVS) };
const FEE = id => `#todayList tr[data-id="${id}"] [data-c="fee"]`;
const ent = (p, id) => p.evaluate(async id => (await Vault.loadAll()).find(x => x.id === id) || null, id);
const audit = (p, a) => p.evaluate(async a => (await Vault.loadAudit()).filter(r => r.action === a).map(r => r.note || ''), a);
async function unlock(p) {
  if (!(await p.evaluate(() => document.body.classList.contains('locked')))) await p.click('#lockNow');
  await p.waitForSelector('#unlockForm:not([hidden])'); await p.fill('#uPass', PIN); await p.click('#uBtn');
  await p.waitForFunction(() => !document.body.classList.contains('locked')); await p.waitForTimeout(700);
}
async function boot(browser, vp, label) {
  const ctx = await browser.newContext({ timezoneId: 'America/Edmonton', viewport: vp }), p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.errs = errs; p.on('dialog', d => d.accept().catch(() => {}));
  await ctx.addInitScript(s => { if (!localStorage.getItem('mb.favs')) for (const k in s) localStorage.setItem(k, s[k]); }, SEED);
  await p.goto(LOGS); await p.waitForSelector('#setupForm:not([hidden])');
  await p.check('input[name=sKind][value=pin]'); await p.fill('#sPass', PIN); await p.fill('#sPass2', PIN); await p.check('#sAck'); await p.check('#sResp'); await p.click('#sBtn');
  await p.waitForFunction(() => !document.body.classList.contains('locked')); await p.waitForTimeout(300);
  await p.evaluate(async () => {
    const now = Date.now(), d0 = new Date(now); d0.setHours(0, 0, 0, 0); const at = i => Math.min(d0.getTime() + i * 1200e3, now - (40 - i) * 60e3);
    const mk = (id, i, x) => Object.assign({ id, kind: 'enc', name: 'Synthetic ' + id, mrn: '', chart: '', label: '', initials: '', billingNote: '', setting: 'H', facility: null, type: '', codes: [], notes: [], segs: [{ s: at(i), e: at(i) + 300e3 }], status: 'done', photos: [], links: [], created: now - 9e6, updated: now - 9e6 }, x);
    const code = c => ({ c, k: c, d: '', j: 'AB', f: '', dx: '' });
    // 8 different patients with one 03.01X each + patient P (MRN 777000111) with one 03.01Y = 9 today
    for (let i = 1; i <= 8; i++) await Vault.save(mk('x' + i, i, { mrn: '10000000' + i, chart: '10000000' + i, codes: [code('03.01X')] }));
    await Vault.save(mk('p1', 9, { name: 'Synthetic P', mrn: '777000111', chart: '777000111', codes: [code('03.01Y')] }));
    await Vault.save(mk('p2', 10, { name: 'Synthetic P', mrn: '777000111', chart: '777000111' }));
    await Vault.save(mk('p3', 11, { name: 'Synthetic P', mrn: '777000111', chart: '777000111' }));
    await Vault.save(mk('q1', 12, { mrn: '888000222', chart: '888000222' }));
    await Vault.save(mk('o1', 13, { mrn: '999000333', chart: '999000333' }));
    const st = await Vault.loadSettings();
    st.favSets = [{ id: 'fs1', set: 'H', fac: null, codes: [code('03.05JA')] }, { id: 'fs2', set: 'C', fac: null, codes: [code('03.04A')] }];
    await Vault.saveSettings(st);
  });
  await unlock(p); await p.click('#tabs [data-tab="today"]'); await p.waitForTimeout(400);
  return p;
}
async function typeFee(p, id, v) {
  await p.evaluate(() => { window.__npcWarn = null; });
  await p.click(FEE(id)); await p.keyboard.press('Control+A'); await p.keyboard.type(v, { delay: 3 }); await p.keyboard.press('Tab');
  await p.waitForTimeout(900);
  return { warn: await p.evaluate(() => window.__npcWarn), toast: (await p.textContent('#toast').catch(() => '')) || '', e: await ent(p, id) };
}
async function suite(browser, vp, L) {
  const p = await boot(browser, vp, L);
  // ---- (b) 03.01X/Y/Z daily limits
  let r = await typeFee(p, 'p2', '03.01Z');   // day 10 of 10, patient 2 of 2: no warning
  ok(r.e && r.e.codes.some(c => c.c === '03.01Z'), `${L}: 03.01Z saved on row p2 (${r.e && r.e.codes.map(c => c.c)})`);
  ok(!r.warn, `${L}: 10 a day and 2 for the patient are within the limits: no warning (${r.warn})`);
  r = await typeFee(p, 'p3', '03.01X');       // day 11, patient 3
  ok(r.e && r.e.codes.some(c => c.c === '03.01X'), `${L}: over both limits, 03.01X is still saved (not blocked)`);
  ok(/11 of 03\.01X\/Y\/Z/.test(r.warn || '') && /at most 10 per physician per day/.test(r.warn || ''), `${L}: daily-limit warning: "${r.warn}"`);
  ok(/3 for this patient/.test(r.warn || '') && /at most 2 per patient per day/.test(r.warn || ''), `${L}: per-patient warning in the same message`);
  ok(/Saved anyway/.test(r.toast) && /03\.01X\/Y\/Z limit/.test(r.toast), `${L}: shown to the user as a toast: "${r.toast}"`);
  r = await typeFee(p, 'q1', '03.01Y');       // day 12, new patient 1
  ok(r.e && r.e.codes.some(c => c.c === '03.01Y') && /12 of 03\.01X\/Y\/Z/.test(r.warn || '') && !/for this patient/.test(r.warn || ''), `${L}: another patient: daily warning only: "${r.warn}"`);
  r = await typeFee(p, 'o1', '03.03A');       // not an NP consult code
  ok(r.e && r.e.codes.some(c => c.c === '03.03A') && !r.warn, `${L}: other codes never trigger the 03.01X/Y/Z warning (${r.warn})`);
  const aud = await audit(p, 'npc-limit');
  ok(aud.length === 2 && aud.every(n => /Saved anyway/.test(n)), `${L}: each warning is in the audit log (${aud.length})`);
  // ---- (c) retired codes in saved code sets (Track again)
  const chip = await p.evaluate(() => { const c = document.querySelector('#trackAgain .tchip.retired'); return c ? { codes: c.dataset.retired, tag: (c.querySelector('.rtag') || {}).textContent || '', aria: c.querySelector('.tgo').getAttribute('aria-label') } : null; });
  ok(chip && chip.codes === '03.05JA' && /Code retired/.test(chip.tag) && /removed from the Alberta Schedule of Medical Benefits on November 16, 2026/.test(chip.aria), `${L}: saved code set with 03.05JA shows "Code retired" (${JSON.stringify(chip)})`);
  ok(await p.evaluate(() => document.querySelectorAll('#trackAgain .tchip:not(.retired)').length >= 1), `${L}: a current code set has no retired warning`);
  const before = (await p.evaluate(async () => (await Vault.loadAll()).length));
  if (await p.isHidden('#moreMenu')) await p.click('#moreBtn'); await p.waitForTimeout(250);   // the chips live in the ⋯ More menu
  await p.click('#trackAgain .tchip.retired .tgo'); await p.waitForTimeout(900);
  const tt = (await p.textContent('#toast')) || '';
  const after = await p.evaluate(async () => { const all = await Vault.loadAll(); const st = await Vault.loadSettings(); return { n: all.length, started: all.filter(e => (e.codes || []).some(c => c.c === '03.05JA')).length, sets: (st.favSets || []).map(f => f.codes.map(c => c.c).join('+')) }; });
  ok(after.n === before + 1 && after.started === 1, `${L}: the set still starts an encounter (warning only): ${before} -> ${after.n}`);
  ok(/Code retired: 03\.05JA/.test(tt) && /03\.05JX/.test(tt), `${L}: starting it warns: "${tt}"`);
  ok(after.sets.includes('03.05JA') && after.sets.includes('03.04A'), `${L}: both code sets are still saved (${after.sets})`);
  await p.click('#tbStop').catch(() => {});
  // ---- (c) retired codes in Fee Desk favourites (Favourites tab)
  await p.click('#tabs [data-tab="fav"]'); await p.waitForSelector('#favList .hit'); await p.waitForTimeout(400);
  const fav = await p.evaluate(() => ({ codes: [...document.querySelectorAll('#favList .hit:not(.retired) .ccode')].map(e => e.textContent), retired: [...document.querySelectorAll('#favList .hit.retired')].map(b => [b.dataset.retired, (b.querySelector('.rtag') || {}).textContent, b.getAttribute('title')]) }));
  ok(fav.codes.includes('03.04A') && fav.codes.includes('650'), `${L}: current favourites still listed (${fav.codes})`);
  ok(fav.retired.length === 2 && fav.retired.map(x => x[0]).join() === '03.05JA,03.05JC' && fav.retired.every(x => /Code retired/.test(x[1]) && /November 16, 2026/.test(x[2])), `${L}: 03.05JA and 03.05JC shown with "Code retired" (${JSON.stringify(fav.retired.map(x => x.slice(0, 2)))})`);
  ok(/03\.05JY/.test(fav.retired[1] && fav.retired[1][2] || ''), `${L}: 03.05JC points to 03.05JY`);
  await p.fill('#favq', 'JC'); await p.waitForTimeout(250);
  ok(await p.evaluate(() => [...document.querySelectorAll('#favList .hit.retired')].map(b => b.dataset.retired).join() === '03.05JC'), `${L}: the filter applies to retired favourites too`);
  await p.fill('#favq', ''); await p.waitForTimeout(250);
  const rowBefore = (await ent(p, 'o1')).codes.map(c => c.c).join();
  await p.focus(FEE('o1')).catch(() => {});
  await p.click('#favList .hit.retired[data-retired="03.05JA"] .cdesc'); await p.waitForTimeout(500);
  const t2 = (await p.textContent('#toast')) || '';
  ok(/Code retired: 03\.05JA/.test(t2), `${L}: tapping a retired favourite warns: "${t2}"`);
  ok((await ent(p, 'o1')).codes.map(c => c.c).join() === rowBefore, `${L}: and does not add the retired code to a row`);
  const ls = await p.evaluate(() => localStorage.getItem('mb.favs'));
  ok(ls === JSON.stringify(FAVS), `${L}: nothing deleted: mb.favs unchanged ${ls}`);
  await unlock(p); await p.click('#tabs [data-tab="fav"]'); await p.waitForTimeout(500);
  ok(await p.evaluate(() => document.querySelectorAll('#favList .hit.retired').length === 2), `${L}: still shown after lock / unlock`);
  ok(!p.errs.length, `${L}: no page errors ${JSON.stringify(p.errs)}`);
  await p.context().close();
}
(async () => {
  const cr = await chromium.launch(), wk = await webkit.launch();
  await suite(cr, { width: 1280, height: 900 }, '1280');
  await suite(wk, { width: 402, height: 874 }, 'webkit-402');
  await cr.close(); await wk.close();
  console.log(fails ? `FAILED ${fails}` : 'ALL PASS'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
