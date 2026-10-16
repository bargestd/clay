// Kobina, 16 Oct 2026: the side columns' tab groups as two rows, "contextual header row, and a row containing the 2
// columns like exists now, tab bar and tab pane"; minimised, "hide the header text but keep the header container to
// prevent unneeded movement". Checked on the real GPU against a dev server:
//   layout    each side's header spans its rail and its pane; the rail and the pane start under it; no header left in
//             the panes; the viewport reaches the top
//   collapse  minimised from the header's button: the header stays, empty, as wide as the rail, and the rail's icons do
//             not move; a click on the rail brings the group and its title back (both sides)
//   resize    the left column dragged wider takes its header with it; the floor strip dragged taller
//   play      out of the editor the viewport fills the workspace
// Nothing is saved (a fresh browser profile: the dock layout it changes is its own). Screenshots into
// docs/screens/<out>/ (kept out of git).
//   node tools/editor/dockcheck.mjs [--base=http://localhost:5191/] [--out=editor-dock]
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://localhost:5191/';
const out = join(ROOT, 'docs/screens', args.out ?? 'editor-dock');
await mkdir(out, { recursive: true });
const browser = await launchGpuBrowser();
const errors = [], fail = [];
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fail.push(what); };
const near = (a, b, tol = 1) => Math.abs(a - b) <= tol;
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 960 }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${base}?q=high#@5.5466,-0.1893,90,20,-55`);
  await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.idle(90000));
  await page.keyboard.press('KeyT');
  await page.waitForTimeout(1500);
  const shot = async (name, clip) => { await page.waitForTimeout(300); await page.screenshot({ path: join(out, name + (clip ? '.png' : '.jpg')), ...(clip ? { clip } : { type: 'jpeg', quality: 85 }) }); console.log('  shot', name); };
  // every box that matters, in page pixels
  const boxes = () => page.evaluate(() => {
    const r = (sel) => { const e = document.querySelector(sel); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.left, y: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height, text: e.textContent.trim() }; };
    const icons = (side) => [...document.querySelectorAll(`.dock-rail-${side} .dock-rail-tab`)].map((e) => Math.round(e.getBoundingClientRect().top));
    return {
      ws: r('.workspace'), view: r('.viewport-host'),
      headL: r('.dock-head-left'), railL: r('.dock-rail-left'), colL: r('.left-dock'), iconsL: icons('left'),
      headR: r('.dock-head-right'), railR: r('.dock-rail-right'), colR: r('.right-dock'), iconsR: icons('right'),
      strip: r('.dock-strip'), paneHeaders: document.querySelectorAll('.left-dock .dock-group-header, .right-dock .dock-group-header').length,
    };
  });

  // layout
  const a = await boxes();
  for (const [s, head, rail, col] of [['left', a.headL, a.railL, a.colL], ['right', a.headR, a.railR, a.colR]]) {
    const x0 = s === 'left' ? rail.x : col.x, x1 = s === 'left' ? col.r : rail.r;
    check(head && near(head.y, a.ws.y) && near(head.x, x0) && near(head.r, x1) && near(head.h, 35),
      `${s}: the header spans the rail and the pane (${head?.x}..${head?.r} over ${x0}..${x1}, ${head?.h} px tall, "${head?.text}")`);
    check(near(rail.y, head.b) && near(col.y, head.b), `${s}: the rail and the pane start under it (rail ${rail.y}, pane ${col.y}, header ends ${head.b})`);
  }
  const titleL = await page.evaluate(() => document.querySelector('.dock-head-left .dock-group-title').getBoundingClientRect().left);
  check(near(titleL, a.colL.x + 11), `left: the glyph over the rail, the title where the pane's padding starts (${titleL} vs ${a.colL.x + 11})`);
  check(a.paneHeaders === 0, `no header left inside the side panes (${a.paneHeaders})`);
  check(near(a.view.y, a.ws.y), `the viewport reaches the top (${a.view.y} vs ${a.ws.y})`);
  check(!!a.strip && near(a.strip.x, a.colL.x) && near(a.strip.r, a.colR.r) && near(a.railL.b, a.ws.b), 'the floor strip runs under both columns, between the rails, and the rails run past it');
  await shot('1-open');
  await shot('1-open-left', { x: 0, y: 40, width: 420, height: 220 });
  await shot('1-open-right', { x: 1180, y: 40, width: 420, height: 220 });

  // collapse and back, both sides
  for (const side of ['left', 'right']) {
    const k = side === 'left' ? 'L' : 'R', before = await boxes();
    const title = before['head' + k].text;
    // the minimise button shows while the pane or the header is pointed at
    const btn = page.locator(`.dock-head-${side} .dock-group-action`);
    const opacity = () => btn.evaluate((e) => getComputedStyle(e.parentElement).opacity);
    const col = before['col' + k];
    await page.mouse.move((col.x + col.r) / 2, col.y + 300);
    await page.waitForTimeout(300);
    const overPane = await opacity();
    await page.mouse.move(before.view.x + 200, before.view.y + 300);
    await page.waitForTimeout(300);
    const away = await opacity();
    await page.hover(`.dock-head-${side}`);
    await page.waitForTimeout(300);
    const shown = await opacity();
    check(overPane === '1' && away === '0' && shown === '1', `${side}: the minimise button shows over the pane (${overPane}) and the header (${shown}), not elsewhere (${away})`);
    await btn.click();
    await page.waitForTimeout(400);
    const c = await boxes();
    const head = c['head' + k], rail = c['rail' + k];
    check(c['col' + k] === null, `${side}: the minimise button shuts the pane`);
    check(head && near(head.h, 35) && near(head.w, rail.w) && head.text === '', `${side}: the header stays, empty, as wide as the rail (${head?.w} x ${head?.h}, "${head?.text}")`);
    check(near(rail.y, before['rail' + k].y) && c['icons' + k].join() === before['icons' + k].join(), `${side}: the rail and its icons did not move (${c['icons' + k].join(',')})`);
    await shot(`2-collapsed-${side}`, side === 'left' ? { x: 0, y: 40, width: 420, height: 220 } : { x: 1180, y: 40, width: 420, height: 220 });
    await page.locator(`.dock-rail-${side} .dock-rail-cluster-top .dock-rail-tab[title="${title}"]`).click();
    await page.waitForTimeout(400);
    const d = await boxes();
    check(d['col' + k] && d['head' + k].text === title && near(d['head' + k].w, before['head' + k].w), `${side}: a click on the rail brings it back, "${d['head' + k].text}"`);
  }

  // resize: the left column wider, the strip taller
  {
    const b0 = await boxes();
    const rz = await page.locator('.dock-resizer-left').boundingBox();
    await page.mouse.move(rz.x + rz.width / 2, rz.y + 300);
    await page.mouse.down();
    await page.mouse.move(rz.x + rz.width / 2 + 30, rz.y + 300, { steps: 3 });
    await page.mouse.move(rz.x + rz.width / 2 + 60, rz.y + 300, { steps: 3 });
    await page.mouse.up();
    await page.waitForTimeout(300);
    const b1 = await boxes();
    check(near(b1.colL.w - b0.colL.w, 60, 2) && near(b1.headL.r, b1.colL.r), `the left column dragged 60 px wider: ${b0.colL.w} -> ${b1.colL.w}, its header to ${b1.headL.r}`);
    const sz = await page.locator('.dock-resizer-strip').boundingBox();
    await page.mouse.move(sz.x + 400, sz.y + sz.height / 2);
    await page.mouse.down();
    await page.mouse.move(sz.x + 400, sz.y + sz.height / 2 - 20, { steps: 3 });
    await page.mouse.move(sz.x + 400, sz.y + sz.height / 2 - 40, { steps: 3 });
    await page.mouse.up();
    await page.waitForTimeout(300);
    const b2 = await boxes();
    check(near(b2.strip.h - b1.strip.h, 40, 2) && near(b2.colL.b + 6, b2.strip.y, 1), `the strip dragged 40 px taller: ${b1.strip.h} -> ${b2.strip.h}`);
    await shot('3-resized');
  }

  // play
  await page.keyboard.press('KeyT');
  await page.waitForTimeout(800);
  const p = await boxes();
  check(!p.headL && !p.railL && near(p.view.y, p.ws.y) && near(p.view.h, p.ws.h) && near(p.view.w, p.ws.w), `in play the viewport fills the workspace (${p.view.w} x ${p.view.h} of ${p.ws.w} x ${p.ws.h})`);
} finally {
  await browser.close();
}
const relevant = errors.filter((e) => !/favicon|ERR_ABORTED/.test(e));
console.log(relevant.length ? `page errors:\n  ${relevant.slice(0, 8).join('\n  ')}` : 'no page errors');
console.log(fail.length ? `${fail.length} failed` : 'all passed');
process.exit(fail.length || relevant.length ? 1 : 0);
