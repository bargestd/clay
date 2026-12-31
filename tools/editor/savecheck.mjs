// The editor's Save and what is not saved yet, in the real game on the real GPU: the browser killed in the middle of an edit
// and the work offered back; a page that loads itself again; closing with something unsaved; a Save when somebody else has
// saved since, with and without the same things changed; an old page's Save refused by the dev server itself.
// The page reads and saves copies in a temporary folder, through the same guard as the dev server's (tools/guard.mjs):
// the repository's edits are not written.
//   node tools/editor/savecheck.mjs [--base=http://localhost:5173/] [--shots=<folder>]
import { createHash } from 'node:crypto';
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { writeOnto } from '../guard.mjs';
import { ROOT } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, ...v] = a.replace(/^--/, '').split('='); return [k, v.join('=') || '1']; }));
const base = args.base ?? 'http://localhost:5173/', dir = await mkdtemp(join(tmpdir(), 'accra-save-'));
if (args.shots) await mkdir(args.shots, { recursive: true });
let bad = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; };
const real = (n) => join(ROOT, 'public/edits', `${n}.json`), ours = (n) => join(dir, `${n}.json`);
const sha = (b) => createHash('sha256').update(b).digest('hex');
for (const n of ['world', 'city-edits']) await copyFile(real(n), ours(n));
const read = async () => JSON.parse(await readFile(ours('world'), 'utf8'));

let ctx, posts = 0;
const start = async () => {
  ctx = await chromium.launchPersistentContext(join(dir, 'profile'), { headless: true, channel: 'chromium', viewport: { width: 1280, height: 800 }, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  for (const n of ['world', 'city-edits']) await ctx.route(`**/edits/${n}.json`, async (r) => r.fulfill({ contentType: 'application/json', body: await readFile(ours(n)) }));
  for (const [p, n] of [['world', 'world'], ['edits', 'city-edits']]) await ctx.route(`**/__${p}`, async (r) => {
    posts++;
    const ok = await writeOnto(ours(n), r.request().headers()['x-onto'], r.request().postDataBuffer());
    await r.fulfill({ status: ok ? 200 : 409, body: ok ? 'ok' : 'saved by somebody else since' });
  });
  // (nothing of this check bakes)
  await ctx.route('**/__bake**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"running":false}' }));
  const page = ctx.pages()[0] ?? await ctx.newPage();
  page.on('pageerror', (e) => { console.log('     page error', e.message.slice(0, 200)); bad++; });
  return page;
};
const up = async (page) => { await page.waitForFunction(() => window.__accra?.editor?.host, null, { timeout: 120000, polling: 200 }); };
const go = async (page) => { await page.goto(`${base}?q=low&veg=0&qset=sounds:0,engineVoices:0,sfxVoices:0#@5.5478,-0.1925,60,0,-35`); await up(page); await page.evaluate(() => window.__accra.editor.setOpen(true)); };
/** an edit as the editor makes one: a setting row's own value, with its step in the undo list */
const edit = (page, k, v) => page.evaluate(([k, v]) => {
  const s = window.__accra.editor.store; s.getState().pushHistory('check');
  window.__accra.editor.host.worldEdits.put('landmarks', k, { x: v });
}, [k, v]);
const mark = (page, k) => page.evaluate((k) => window.__accra.editor.host.worldEdits.data.landmarks[k]?.x ?? null, k);
const dirty = (page) => page.evaluate(() => window.__accra.editor.store.getState().dirty);
const status = (page) => page.evaluate(() => window.__accra.editor.store.getState().status);
const shot = async (page, n) => { if (args.shots) await page.screenshot({ path: join(args.shots, `${n}.png`) }); };
const modal = (page) => page.locator('.en-modal');
const other = async (f) => { const w = await read(); f(w); await writeFile(ours('world'), JSON.stringify(w, null, 1) + '\n'); };

try {
  let page = await start();
  await go(page);
  check(await dirty(page) === 0 && await modal(page).count() === 0, 'a page with nothing unsaved asks nothing');
  await page.evaluate(() => window.__accra.idle(60000));
  await page.waitForTimeout(3000);
  await edit(page, 'check.a', 11);
  await page.waitForTimeout(3500);
  // the browser gone, as in a crash: its processes killed, no page told
  const pids = (await import('node:child_process')).execSync(`pgrep -f ${JSON.stringify(join(dir, 'profile'))}`).toString().trim().split('\n').map(Number);
  for (const p of pids) try { process.kill(p, 'SIGKILL'); } catch { /* gone already */ }
  await ctx.close().catch(() => {});
  check((await read()).landmarks['check.a'] === undefined, 'the browser killed in the middle of an edit: nothing of it in the file');
  await other((w) => { w.settings.theirs = { v: 1 }; });

  page = await start();
  await go(page);
  await modal(page).waitFor({ timeout: 15000 });
  await page.evaluate(() => window.__accra.idle(60000));
  const text = await modal(page).innerText();
  check(/Bring back unsaved work/.test(text) && /1 change /.test(text) && /check\.a/.test(text), 'the next page offers it, and says what it is');
  if (bad) console.log(text);
  await shot(page, 'offer');
  await Promise.all([page.waitForNavigation(), modal(page).getByRole('button', { name: 'Bring back', exact: true }).click()]);
  await up(page);
  check(await mark(page, 'check.a') === 11 && await dirty(page) > 0, 'brought back: the edit is there, and waits for Save');
  check(await page.evaluate(() => window.__accra.editor.host.worldEdits.data.settings.theirs?.v) === 1, 'over the file as it is now, not as it was then');

  // the page loads itself again at once after an edit (the dev server does), with no word
  let asked = 0;
  page.on('dialog', (d) => { asked++; void d.accept(); });
  await page.mouse.click(640, 5);
  await edit(page, 'check.b', 22);
  await Promise.all([page.waitForNavigation(), page.evaluate(() => location.reload())]);
  await up(page);
  if (asked || await mark(page, 'check.b') !== 22) console.log('     asked', asked, 'a', await mark(page, 'check.a'), 'b', await mark(page, 'check.b'));
  check(asked === 0 && await mark(page, 'check.a') === 11 && await mark(page, 'check.b') === 22, 'a page that loads itself again brings both back, and asks nothing');

  // somebody else saves meanwhile: another thing, and one of the same
  await other((w) => { w.settings.theirs = { v: 2 }; w.landmarks['check.c'] = { x: 3 }; });
  await page.evaluate(() => window.__accra.editor.setOpen(true));
  await page.keyboard.press('ControlOrMeta+s');
  await page.waitForFunction(() => window.__accra.editor.store.getState().dirty === 0, null, { timeout: 15000 });
  let w = await read();
  check(w.landmarks['check.a']?.x === 11 && w.landmarks['check.b']?.x === 22 && w.settings.theirs.v === 2 && w.landmarks['check.c'].x === 3, 'Save onto a file saved since: both people\'s work in it');
  check(/Somebody else had saved/.test(await status(page)), 'and it says so');
  await page.waitForTimeout(300);
  check(await page.evaluate(() => new Promise((ok) => { const r = indexedDB.open('accra.unsaved'); r.onsuccess = () => { const q = r.result.transaction('kept').objectStore('kept').count(); q.onsuccess = () => ok(q.result); }; })) === 0, 'saved: nothing is kept any more');

  await edit(page, 'check.b', 23); await edit(page, 'check.d', 4);
  await other((x) => { x.landmarks['check.b'] = { x: 99 }; });
  await page.keyboard.press('ControlOrMeta+s');
  await modal(page).waitFor({ timeout: 15000 });
  await shot(page, 'clash');
  check(/check\.b/.test(await modal(page).innerText()) && !/check\.d/.test(await modal(page).innerText()), 'both changed one thing: it asks, about that one only');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  w = await read();
  check(w.landmarks['check.b'].x === 99 && !w.landmarks['check.d'] && await dirty(page) > 0 && /Not saved/.test(await status(page)), 'closed: nothing saved, the work still here');
  await page.keyboard.press('ControlOrMeta+s');
  await modal(page).waitFor({ timeout: 15000 });
  await modal(page).locator('input').first().uncheck();
  await modal(page).getByRole('button', { name: 'Save, all theirs' }).click();
  await page.waitForFunction(() => window.__accra.editor.store.getState().dirty === 0, null, { timeout: 15000 });
  w = await read();
  check(w.landmarks['check.b'].x === 99 && w.landmarks['check.d'].x === 4, 'theirs picked for that one: the rest of ours goes in');
  await edit(page, 'check.b', 24);
  await page.keyboard.press('ControlOrMeta+s');
  await page.waitForFunction(() => window.__accra.editor.store.getState().dirty === 0 || document.querySelector('.en-modal'), null, { timeout: 15000 });
  if (await modal(page).count()) await modal(page).getByRole('button', { name: 'Save mine' }).click();
  await page.waitForFunction(() => window.__accra.editor.store.getState().dirty === 0, null, { timeout: 15000 });
  check((await read()).landmarks['check.b'].x === 24, 'mine picked: mine goes in');

  // leaving with something unsaved
  await edit(page, 'check.e', 5);
  asked = 0;
  await page.close({ runBeforeUnload: true });
  await new Promise((r) => setTimeout(r, 1500));
  check(asked === 1, 'closing the tab with something unsaved asks first');
  page = await ctx.newPage();
  await go(page);
  await modal(page).waitFor({ timeout: 15000 });
  check(/check\.e/.test(await modal(page).innerText()), 'closed all the same: the next tab offers it');
  await modal(page).getByRole('button', { name: 'Throw away' }).click();
  await modal(page).getByRole('button', { name: 'Throw away for good' }).click();
  await page.waitForTimeout(400);
  check(await modal(page).count() === 0, 'thrown away');

  // and thrown away from the menu
  await edit(page, 'check.f', 6);
  await page.locator('.fr-mark').click();
  await page.getByText('Files', { exact: true }).first().waitFor();
  await page.getByText('Throw away unsaved changes').click();
  await modal(page).waitFor();
  await shot(page, 'drop');
  await Promise.all([page.waitForNavigation(), modal(page).getByRole('button', { name: 'Throw away', exact: true }).click()]);
  await up(page);
  check(await mark(page, 'check.f') === null && await dirty(page) === 0, 'the menu throws away what is not saved');

  // the dev server's own guard: an old page's Save (the file's own bytes, so nothing changes even if it were let in)
  for (const [p, n] of [['world', 'world'], ['edits', 'city-edits']]) {
    const body = await readFile(real(n)), r = [];
    for (const onto of [undefined, sha('an old one')]) r.push((await fetch(`${base}__${p}`, { method: 'POST', headers: onto ? { 'x-onto': onto } : {}, body })).status);
    check(r.join() === '409,409' && sha(await readFile(real(n))) === sha(body), `the dev server refuses an old page's ${n}.json (${r.join()})`);
  }
  console.log(`     ${posts} saves into the copies`);
} catch (e) { console.log('FAIL', e.message); bad++; } finally {
  await ctx?.close().catch(() => {});
  await rm(dir, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
}
console.log(bad ? `${bad} FAILED` : 'all right');
process.exit(bad ? 1 : 0);
