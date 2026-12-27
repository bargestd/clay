// The editor's movement and its buttons' states (src/editor/frame/motion.ts, motion.css), on the blank page: every kind
// of button there is in the places opened here answers the pointer and a press; the lit ground slides; the toolbox's
// orange follows the open family; what opens fades in and what shuts leaves nothing behind; "Less movement" stops it.
//   node tools/editor/motioncheck.mjs [--base=http://localhost:5173/] [--shot=<folder>] [--part=docks|windows|docs|moves] [--doc=<one of the + menu's names>]   (the parts may run at once, two at a time)
import { launchGpuBrowser } from '../lib.mjs';
const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const browser = await launchGpuBrowser(), fail = [];
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fail.push(what); };
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 960 } });
  page.setDefaultTimeout(6000);
  page.on('pageerror', (e) => check(false, `error: ${e.message.slice(0, 200)}`));
  await page.goto(`${args.base ?? 'http://localhost:5173/'}playground/editor.html`);
  await page.waitForFunction(() => window.__accra?.editor?.open, null, { timeout: 20000 });
  await page.waitForSelector('.fr-rail .fr-tl'); await page.waitForTimeout(700);
  const shot = (n) => (args.shot ? page.screenshot({ path: `${args.shot}/${n}.png` }) : null);
  const fam = page.locator('.toolbox .fr-tl.fam');

  if (args.part !== 'moves') {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('DOM.enable'); await cdp.send('CSS.enable');
    const seen = new Set(), none = [], bare = [];
    const audit = async (where) => {
      await page.waitForTimeout(250);
      const n = await page.evaluate((had) => { let i = 0; document.querySelectorAll('[data-aud]').forEach((e) => e.removeAttribute('data-aud'));
        for (const b of document.querySelectorAll('.clay button, .ctx-root button, .cbx-pop button, .clay [role=tab], .clay [role=button]')) {
          if (!b.getClientRects().length || b.disabled || b.getAttribute('aria-disabled') === 'true') continue;
          const k = `${b.tagName}.${String(b.className.baseVal ?? b.className).replace(/\s+/g, ' ').trim()} < ${b.parentElement.className}`; if (had.includes(k)) continue; had.push(k); b.dataset.aud = `${i++}|${k}${b.getAttribute('aria-selected') === 'true' ? ' on' : ''}`; }
        return i; }, [...seen]);
      const { root } = await cdp.send('DOM.getDocument', { depth: 0 });
      const { nodeIds } = await cdp.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector: '[data-aud]' });
      const look = () => page.evaluate(() => { const f = (e) => { const s = getComputedStyle(e); return [s.backgroundColor, s.backgroundImage, s.color, s.borderColor, s.boxShadow, s.opacity, s.filter, s.scale, s.fill].join('/'); };
        return Object.fromEntries([...document.querySelectorAll('[data-aud]')].map((e) => [e.dataset.aud, [e, ...e.querySelectorAll('*')].slice(0, 12).map(f).join('|')])); });
      await page.addStyleTag({ content: '*,*::before,*::after{transition:none!important}' }).then((h) => h.evaluate((e) => { e.id = 'aud'; }));
      const rest = await look(); const force = async (c) => { for (const nodeId of nodeIds) await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: c }); };
      await force(['hover']); const hov = await look(); await force(['hover', 'active']); const act = await look(); await force([]);
      for (const k of Object.keys(rest)) { const name = k.split('|').slice(1).join('|'); seen.add(name); if (rest[k] === hov[k] && !/\b(on|lit|ctx-item)\b/.test(name)) none.push(`${where}: ${name}`); if (hov[k] === act[k]) bare.push(`${where}: ${name}`); }
      await page.evaluate(() => document.getElementById('aud').remove());
      return n;
    };
    await audit('start');
    const store = (f, a) => page.evaluate(f, a);
    if (!args.part || args.part === 'docks') {
    for (const id of await page.locator('.fr-rail .fr-tl').evaluateAll((a) => a.map((e) => e.dataset.dockTab))) { await page.locator(`.fr-rail [data-dock-tab="${id}"]`).click(); await audit(`tab ${id}`); }
    for (const id of await store(() => { const e = window.__accra.editor.store.getState().entities, k = {}; for (const i of Object.keys(e)) k[e[i].type ?? e[i].kind] ??= i; return Object.values(k); })) { await store((i) => window.__accra.editor.store.setState({ selectedIds: [i] }), id); await audit(`row ${id}`); }
    }
    if (!args.part || args.part === 'windows') {
    for (let i = 0; i < await fam.count(); i++) { await fam.nth(i).click(); await audit(`tray ${i}`); await page.keyboard.press('Escape'); await page.mouse.click(800, 500); }
    for (const t of ['select', 'terrain.sculpt', 'place.light']) { await store((x) => { try { window.__accra.editor.store.getState().setTool(x); } catch { /* not there */ } }, t); await audit(`tool ${t}`); }
    await store(() => window.__accra.editor.store.getState().setTool('select'));
    for (const b of [2, 1]) { await page.locator('.toolbox button').nth(-b).click(); await page.waitForTimeout(700); await page.locator('.asset-card').first().click().catch(() => {}); await audit(`window ${b}`); await page.keyboard.press('Escape'); await page.waitForTimeout(250); }
    await page.keyboard.press('Meta+,').catch(() => {}); if (!(await page.locator('.fr-sets').count())) await page.locator('.fr-top [aria-label*="etting"], .fr-top [title*="etting"]').first().click();
    for (const b of await page.locator('.fr-sets nav button:not(:disabled)').all()) { await b.click(); await audit(`settings ${await b.textContent()}`); }
    await page.keyboard.press('Escape'); await page.waitForTimeout(250);
    for (const b of await page.locator('.statusbar button:not(:disabled)').all()) { const l = await b.getAttribute('aria-label') ?? await b.textContent(); if (/Play|Hide|Close/.test(l)) continue; await b.click().catch(() => {}); await audit(`status ${l}`); await page.keyboard.press('Escape'); await page.waitForTimeout(120); }
    }
    if (!args.part || args.part === 'docs') {
      const add = async () => { await page.locator('.fr-docs > .fr-ib').click(); await page.waitForTimeout(250); };
      await add(); const all = await page.getByRole('menuitem').evaluateAll((a) => a.map((e) => (e.getAttribute('aria-disabled') === 'true' ? '' : e.textContent))); await page.keyboard.press('Escape');
      console.log(`     documents: ${all.join(', ')}`);
      for (const [i, name] of all.entries()) {
        if (!name || (args.doc && !name.includes(args.doc))) continue;
        await add(); await page.getByRole('menuitem').nth(i).click(); await page.waitForTimeout(/Adam/.test(name) ? 9000 : 3500); await audit(name);
        await shot(`doc-${name.replace(/\W+/g, '-')}`);
        for (const id of await page.locator('.fr-docw:not(.back) .fr-rail .fr-tl').evaluateAll((l) => l.map((e) => e.dataset.dockTab))) { await page.locator(`.fr-docw:not(.back) .fr-rail [data-dock-tab="${id}"]`).first().click({ timeout: 1500 }).catch(() => {}); await audit(`${name} ${id}`); }
        await page.keyboard.press('Escape'); await page.locator('.fr-doc.on .fr-docx').click().catch(() => {}); await page.waitForTimeout(400);
      }
    }
    console.log(`     ${seen.size} kinds of button seen`);
    check(!none.length, `each answers the pointer${none.map((x) => `\n       ${x}`).join('')}`);
    check(!bare.length, `each answers a press${bare.map((x) => `\n       ${x}`).join('')}`);
  }
  if (!args.part || args.part === 'moves') {
    const lit = () => page.locator('.toolbox .fr-tl.lit').evaluateAll((a) => a.map((e) => e.dataset.family ?? e.getAttribute('aria-label')));
    const names = await fam.evaluateAll((a) => a.map((e) => e.dataset.family));
    await fam.nth(0).click(); await page.waitForTimeout(350);
    check((await lit()).join() === names[0], `opening ${names[0]}: the orange is on it`);
    const held = await page.locator('.toolbox .fr-tl.on').getAttribute('data-family').catch(() => null);
    const at = await fam.nth(2).boundingBox();
    await page.mouse.move(at.x + 12, at.y + 12, { steps: 6 });
    await page.waitForFunction((n) => document.querySelector('.toolbox .fr-tl.lit')?.dataset.family === n, names[2]);
    const mid = await page.evaluate(() => ({ slide: document.querySelector('.toolbox [data-slide=go]')?.dataset.family, tray: document.querySelector('.fr-tray')?.getAnimations().length, trays: document.querySelectorAll('.fr-tray').length }));
    check(mid.slide === names[2] && mid.tray > 0 && mid.trays === 1, `the pointer over ${names[2]}: the orange slides to it, its tray comes in alone (${JSON.stringify(mid)})`);
    await shot('tray-mid'); await page.waitForTimeout(400); await shot('tray');
    check((await lit()).join() === names[2], 'and stays there');
    await page.keyboard.press('Escape'); await page.mouse.click(800, 600); await page.waitForTimeout(400);
    check(await page.locator('.fr-tray').count() === 0, 'the tray shuts and leaves nothing');
    if (held) check((await lit()).join() === held, `the orange is back on the tool in hand (${held})`);
    // (a frame each way of a strip of choices)
    if (!(await page.locator('.fr-sets').count())) { await page.keyboard.press('Meta+,'); if (!(await page.locator('.fr-sets').count())) await page.locator('.fr-top [aria-label*="etting"], .fr-top [title*="etting"]').first().click(); }
    await page.waitForTimeout(300);
    // (held at three moments of its way, so a busy machine does not count)
    const run = await page.evaluate(async () => { const g = document.querySelector('.fr-sets .fr-seg'), b = [...g.children], from = b.find((x) => x.classList.contains('on')), to = b.find((x) => x !== from), out = [], tick = () => new Promise(requestAnimationFrame);
      to.click(); await new Promise((r) => setTimeout(r)); const an = document.getAnimations().find((x) => x.effect.pseudoElement === '::after' && x.effect.target === to);
      if (!an) return { out };
      an.pause(); for (const t of [0, 40, 100]) { an.currentTime = t; await tick(); out.push(parseFloat(getComputedStyle(to, '::after').left)); }
      an.play(); await new Promise((r) => setTimeout(r, 450)); const state = getComputedStyle(to).backgroundColor, left = to.dataset.slide; from.click(); return { out, state, left }; });
    check(run.out.length === 3 && Math.abs(run.out[0]) > 30 && Math.abs(run.out[1]) < Math.abs(run.out[0]) && Math.abs(run.out[2]) < Math.abs(run.out[1]) && !run.left && !/, 0\)$/.test(run.state), `a strip of choices slides: ${JSON.stringify(run)}`);
    await page.waitForTimeout(400); await shot('settings');
    const sw = page.locator('.fr-sr', { hasText: 'Less movement' }).locator('.fr-sw'); await sw.click();
    const still = await page.evaluate(async () => { const g = document.querySelector('.fr-sets .fr-seg'), to = [...g.children].find((x) => !x.classList.contains('on')), was = g.querySelector('.on'); to.click(); await new Promise(requestAnimationFrame); const s = to.dataset.slide; was.click(); return { s, calm: document.documentElement.hasAttribute('data-calm') }; });
    check(still.calm && !still.s, '"Less movement" stops it'); await sw.click();
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    const left = await page.locator('.fr-veil, [data-slide], [data-slides]').evaluateAll((a) => a.map((e) => e.outerHTML.slice(0, 160)));
    check(!left.length, `nothing is left behind ${left.join(' ')}`);
  }
} finally { await browser.close(); }
console.log(fail.length ? `${fail.length} failed` : 'all ok');
process.exit(fail.length ? 1 : 0);
