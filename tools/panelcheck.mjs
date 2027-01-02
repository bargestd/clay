// The on-screen panels (src/game/kit/screens.ts, src/ui/screens.ts), each thing they can do proved on playground/panels.html with panels that are files alone; and every panel the
// game had before they could do more, drawn by the code of then and the code of now, held against each other pixel by pixel. About a minute; starts and stops its own servers.
//   node tools/panelcheck.mjs [--only=old|new|editor|speed] [--was=<commit>] [--shots=dir] [--base=http://127.0.0.1:5433]
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launchGpuBrowser } from './lib.mjs';

const args = process.argv.slice(2), opt = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, only = opt('only', '');
/** the last commit before panels could do more than boxes, texts and buttons */
const WAS = opt('was', 'fc93c583'), ROOT = new URL('..', import.meta.url).pathname, shots = opt('shots', ''); if (shots) mkdirSync(shots, { recursive: true });
let failed = 0; const procs = [], tmp = mkdtempSync(join(tmpdir(), 'panelcheck-'));
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failed++; };
const step = async (name, f) => { try { await f(); } catch (e) { check(false, `${name}: ${String(e.message ?? e).split('\n').slice(0, 3).join(' ')}`); } };
const git = (...a) => execFileSync('git', a, { cwd: ROOT, maxBuffer: 1e9 });
async function serve(cwd, config, port) {
  const p = spawn(join(ROOT, 'node_modules/.bin/vite'), ['--config', config, '--port', String(port), '--host', '127.0.0.1', '--strictPort'], { cwd, stdio: 'ignore' }); procs.push(p);
  for (let i = 0; i < 150; i++) { try { if ((await fetch(`http://127.0.0.1:${port}/`)).status) return `http://127.0.0.1:${port}`; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 200)); }
  throw new Error(`no server at ${port}`);
}
const up = async (u) => { try { return (await fetch(u)).status > 0; } catch { return false; } };
const browser = await launchGpuBrowser();
try {
  const base = opt('base', 'http://127.0.0.1:5433'), here = (await up(base)) ? base : await serve(ROOT, 'tools/vite.panels.config.ts', 5433);
  const open = async (url, size = { width: 1280, height: 800 }, more = {}) => {
    const page = await browser.newPage({ viewport: size, ...more }); page.setDefaultTimeout(8000);
    page.on('pageerror', (e) => check(false, `page error: ${(e.stack ?? e.message).slice(0, 400)}`)); page.on('console', (m) => { if (m.type() === 'error' && !/504|Outdated/.test(m.text())) check(false, `console: ${m.text().slice(0, 300)}`); });
    await page.goto(url); return page;
  };
  // (a dependency met for the first time loads the page again: once to warm it)
  const warm = async (url, test) => { const p = await browser.newPage(); for (let i = 0; i < 3; i++) { await p.goto(url); const ok = await p.waitForFunction(test, null, { timeout: 25000 }).then(() => true, () => false); if (ok) break; } await p.waitForTimeout(600); await p.close(); };

  if (!only || only === 'old' || only === 'speed') await step('the old panels', async () => {
    const then = join(tmp, 'then'); mkdirSync(then);
    const tar = git('archive', WAS, 'src', 'tools', 'vite.config.ts', 'tsconfig.json', 'package.json', 'index.html'); execFileSync('tar', ['x', '-C', then], { input: tar, maxBuffer: 1e9 });
    for (const d of ['node_modules', 'public']) symlinkSync(join(ROOT, d), join(then, d));
    mkdirSync(join(then, 'tools/panels'), { recursive: true }); for (const f of ['old.html', 'old.ts']) copyFileSync(join(ROOT, 'tools/panels', f), join(then, 'tools/panels', f));
    writeFileSync(join(then, 'vite.then.ts'), `import { mergeConfig } from 'vite'; import base from './vite.config.ts';\nexport default (e) => mergeConfig(typeof base === 'function' ? base(e) : base, { root: ${JSON.stringify(then)}, cacheDir: ${JSON.stringify(join(tmp, 'cache'))}, server: { hmr: false, fs: { strict: false } } });\n`);
    const old = await serve(then, 'vite.then.ts', 5434), files = git('ls-tree', '--name-only', `${WAS}:src/game/screens`).toString().split('\n').filter((f) => f.endsWith('.json')), player = git('ls-tree', '--name-only', `${WAS}:src/player/screens`).toString().split('\n').filter((f) => f.endsWith('.screen.json'));
    const read = (f) => JSON.parse(git('show', `${WAS}:${f}`).toString()), theme = read('src/game/screens/theme.json'), game = files.filter((f) => f.endsWith('.screen.json')).map((f) => read(`src/game/screens/${f}`)), out = player.map((f) => read(`src/player/screens/${f}`));
    await Promise.all([old, here].map((u) => warm(`${u}/tools/panels/old.html`, () => !!window.draw)));
    if (only !== 'speed') for (const [w, h] of [[1280, 800], [390, 844]]) {
      const [a, b] = await Promise.all([old, here].map((u) => open(`${u}/tools/panels/old.html`, { width: w, height: h }))); await Promise.all([a, b].map((p) => p.waitForFunction(() => !!window.draw))); let n = 0, diff = [];
      for (const [set, t, where] of [[game, theme, ''], [out, {}, 'an exported game\'s ']]) for (const s of set) {
        const [x, y] = await Promise.all([a, b].map(async (p) => { const parts = await p.evaluate(([all, s, t]) => window.draw(all, s, t), [set, s, t]); return { parts, png: await p.screenshot() }; })); n++;
        if (shots) { writeFileSync(join(shots, `old-${s.screen}-${w}-then.png`), x.png); writeFileSync(join(shots, `old-${s.screen}-${w}-now.png`), y.png); }
        const far = await b.evaluate(async ([p, q]) => { const px = async (d) => { const i = new Image(); i.src = `data:image/png;base64,${d}`; await i.decode(); const c = new OffscreenCanvas(i.width, i.height), g = c.getContext('2d'); g.drawImage(i, 0, 0); return g.getImageData(0, 0, i.width, i.height).data; }; const [m, n] = [await px(p), await px(q)]; let k = 0; for (let i = 0; i < m.length; i += 4) if (m[i] !== n[i] || m[i + 1] !== n[i + 1] || m[i + 2] !== n[i + 2]) k++; return k; }, [x.png.toString('base64'), y.png.toString('base64')]);
        if (far || x.parts !== y.parts || !x.parts) diff.push(`${where}${s.screen}: ${far} pixels, ${x.parts} and ${y.parts} parts`);
      }
      check(!diff.length && n > 10, `${n} panels of before drawn the same at ${w} x ${h}, to the pixel${diff.length ? `: ${diff.join('; ')}` : ''}`); await a.close(); await b.close();
    }
    if (!only || only === 'speed') {
      // what an open panel costs the page while nothing changes, and while two of its values do: turn about, then and now
      const pages = await Promise.all([old, here].map((u) => open(`${u}/tools/panels/old.html`))); await Promise.all(pages.map((p) => p.waitForFunction(() => !!window.draw))); const got = [[], []];
      const bench = ([all, s, t, now]) => window.draw(all, s, t).then(async () => {
        const [{ drawScreen }, { THEME0 }] = await Promise.all([import('/src/ui/screens.ts'), import('/src/game/kit/screens.ts')]), v = { speed: 1, hour: '14:20', place: 'A', energy: 0.5, driving: 1, photo: 1, shop: 'S', cash: '5', note: 'n', i1: 'a', i2: 'b', i3: 'c' }, given = new Set(Object.keys(v));
        const e = { quiet: true, value: (n) => v[n], given: (n) => given.has(n), press() {}, saves: () => [], drop() {} }, over = document.getElementById('over');
        const t0 = performance.now(); let d; for (let i = 0; i < 40; i++) { d?.el.remove(); d?.drop?.(); d = drawScreen(s, { ...THEME0, ...t }, e); over.append(d.el); d.refresh(); } const make = (performance.now() - t0) / 40;
        const N = 4000; let t1 = performance.now(); for (let i = 0; i < N; i++) d.refresh(); const idle = (performance.now() - t1) / N;
        t1 = performance.now(); for (let i = 0; i < N; i++) { v.cash = String(i); v.note = `n${i}`; if (now) { d.wake('game.cash'); d.wake('game.note'); } d.refresh(); } const busy = (performance.now() - t1) / N; d.el.remove(); d.drop?.(); return [make, idle, busy];
      });
      const s = ['till', 'settings'].map((k) => game.find((x) => x.screen === k));
      for (let r = 0; r < 8; r++) for (const i of r % 2 ? [1, 0] : [0, 1]) got[i].push(await pages[i].evaluate(bench, [game, s[0], theme, i === 1]).then(async (a) => [...a, ...(await pages[i].evaluate(bench, [game, s[1], theme, i === 1]))]));
      const mid = (l) => [...l].sort((a, b) => a - b)[l.length >> 1], say = (k, u = 1000) => got.map((g) => (mid(g.map((x) => x[k])) * u).toFixed(u === 1 ? 2 : 2));
      for (const [k, what, u] of [[0, 'the till made (ms)', 1], [1, 'the till looked at with nothing changed (µs)', 1000], [2, 'two of its values changed (µs)', 1000], [3, 'Settings made (ms)', 1], [4, 'Settings looked at with nothing changed (µs)', 1000]]) { const [a, b] = say(k, u); console.log(`     ${what}: ${a} -> ${b}`); }
      for (const p of pages) await p.close();
    }
  });

  if (!only || only === 'new') {
    await warm(`${here}/playground/panels.html`, () => !!window.__panels?.kit);
    const page = await open(`${here}/playground/panels.html?bare=1`); await page.waitForFunction(() => !!window.__panels?.kit);
    const run = (f, a) => page.evaluate(f, a), shot = (n) => (shots ? page.screenshot({ path: join(shots, `${n}.png`) }) : null), show = async (id) => { await run((id) => window.__panels.open(id), id); await page.waitForTimeout(450); };
    const text = (q) => page.locator(q).first().innerText(), box = (q) => page.locator(q).first().boundingBox(), key = async (k, n = 1) => { for (let i = 0; i < n; i++) await page.keyboard.press(k); await page.waitForTimeout(60); };
    /** a panel out of a file made here, shown with what the "game" has */
    const made = async (s, { values = {}, lists = {}, pieces = [], theme } = {}) => { await run(([s, v, l, p, t]) => { const k = window.__panels.kit; k.clear(); window.__was ??= window.__panels.screens().slice(); window.__panels.setScreens([...window.__was.filter((x) => x.screen !== s.screen), s], t, p.length ? p : undefined); for (const [n, x] of Object.entries(v)) k.set(s.screen, n, x); for (const [n, x] of Object.entries(l)) k.list(s.screen, n, x); k.show(s.screen); }, [{ at: 'middle', ...s }, values, lists, pieces, theme]); await page.waitForTimeout(200); };
    const faults = await run(async () => { const { checkScreen, checkPiece, checkTheme } = await import('/src/game/kit/panel/check.ts'), { screens, pieces, themeNow } = await import('/src/game/kit/screens.ts'); return [...screens().flatMap((s) => checkScreen(s).map((i) => `${s.screen} ${i.at}: ${i.message}`)), ...pieces().flatMap((s) => checkPiece(s).map((i) => `${s.piece} ${i.at}: ${i.message}`)), ...checkTheme(themeNow()).map((i) => i.message)]; });
    check(!faults.length, `nothing wrong in the six panels, their pieces and their look${faults.length ? `: ${faults.join('; ')}` : ''}`);

    await step('1 layout', async () => {
      await show('race'); const at = await Promise.all(['[data-part="1"]', '[data-part="2"]', '[data-part="3"]', '[data-part="0"]'].map(box));
      check(at[0].x + at[0].width > 1250 && at[0].y < 30 && at[1].x < 30 && at[1].y < 30 && at[2].x < 30 && at[2].y + at[2].height > 770 && at[3].x + at[3].width > 1250 && at[3].y + at[3].height > 770, '1  one panel with parts at four corners');
      await made({ screen: 't-lay', parts: [{ kind: 'box', pin: { at: 'across top', away: 0 }, h: 40, fill: 'panel', parts: [] }, { kind: 'box', w: 600, way: 'across', gap: 0, parts: [{ kind: 'box', name: 'a', w: 'fill', h: 20, parts: [] }, { kind: 'box', name: 'b', w: 'fill 2', h: 20, parts: [] }] }, { kind: 'box', w: 600, way: 'grid', cols: 3, gap: 0, parts: [1, 2, 3, 4].map((n) => ({ kind: 'text', name: `g${n}`, text: String(n) })) }, { kind: 'box', w: 200, way: 'wrap', gap: 0, parts: [1, 2].map((n) => ({ kind: 'box', name: `w${n}`, w: 120, h: 20, parts: [] })) }, { kind: 'box', way: 'stack', parts: [{ kind: 'box', name: 's1', w: 80, h: 80, parts: [] }, { kind: 'text', name: 's2', text: 'over' }] }, { kind: 'text', name: 'least', text: 'x', wMin: 90 }] });
      const b = Object.fromEntries(await Promise.all(['a', 'b', 'g1', 'g4', 'w1', 'w2', 's1', 's2', 'least'].map(async (n) => [n, await box(`[data-name="${n}"]`)]))), top = await box('[data-part="0"]');
      check(top.width === 1280 && top.height === 40, '1  a part stretched over the width'); check(Math.abs(b.a.width - 200) < 1 && Math.abs(b.b.width - 400) < 1, '1  shares of the room left, one twice the other');
      check(b.g4.y > b.g1.y && b.g4.x === b.g1.x && b.w2.y > b.w1.y && b.s2.y === b.s1.y && b.least.width >= 90, '1  a grid, a wrap, one over another, a least width');
    });
    await step('2 looks', async () => {
      await made({ screen: 't-look', hold: true, parts: [{ kind: 'button', name: 'x', text: 'X', action: 'close', look: { bg: '#102030', round: 3, hover: { bg: '#304050' }, off: { bg: '#605040' } }, off: 'game.no' }, { kind: 'text', name: 'hp', text: '{game.hp}', look: { ink: '#ffffff', if: [{ when: 'game.hp < 0.25', look: { ink: '#ff0000' } }] } }, { kind: 'text', name: 'st', text: 'styled', style: 'label', look: { font: 30 } }] }, { values: { hp: 0.5, no: false } });
      const css = (n, k) => run(([n, k]) => getComputedStyle(document.querySelector(`[data-name="${n}"]`))[k], [n, k]);
      await run(() => document.activeElement?.blur()); await page.mouse.move(5, 5); const a = await css('x', 'backgroundColor'), hp = await css('hp', 'color'); await page.hover('[data-name="x"]'); await page.waitForTimeout(200); const h = await css('x', 'backgroundColor');
      await run(() => { window.__panels.kit.set('t-look', 'hp', 0.2); window.__panels.kit.set('t-look', 'no', true); }); await page.waitForTimeout(250);
      check(a === 'rgb(16, 32, 48)' && h === 'rgb(48, 64, 80)' && await css('x', 'backgroundColor') === 'rgb(96, 80, 64)', '2  a button\'s own look, pointed at, and greyed out'); check(hp === 'rgb(255, 255, 255)' && await css('hp', 'color') === 'rgb(255, 0, 0)', '2  red when health is under a quarter');
      check(await css('st', 'fontSize') === '30px' && await css('st', 'color') === 'rgb(185, 190, 196)', '2  the part\'s own over the named style over the theme');
    });
    await step('3 values', async () => {
      const f = await run(async () => { const m = await import('/src/game/kit/panel/formula.ts'), k = await import('/src/game/kit/screens.ts'); const s = { read: (n) => ({ 'game.cash': 1250, 'game.cost': 12.5 })[n], rows: (n) => (n === 'game.cart' ? [{ id: 'a', price: 2, many: 3 }, { id: 'b', price: 10, many: 1 }] : undefined), cell: () => 0 }, t = (x) => m.fill(m.textOf(x), s);
        const plain = (() => { m.setFormats(undefined); return t('{cash | money} {cost | money}'); })(); m.setFormats({ money: { way: 'number', before: '$', places: 2, whole: true }, euros: { way: 'number', after: ' €', places: 2 } }); const own = t('{cash | money} {cost | euros}'); m.setFormats(k.themeNow().formats);
        return { plain, own, old: t('{cash}'), sum: m.formula('sum(game.cart, item.price * item.many)').get(s), log: t('{if(cash >= 1000 and not (cost > 20), "rich", "poor")}'), time: t('{125 | time} {0.64 | percent}'), bad: m.formula('cash +').wrong, evil: m.formula('constructor.constructor("x")()').wrong }; });
      check(f.old === '1,250' && f.sum === 16 && f.log === 'rich' && f.time === '2:05 64%', `3  values, a sum over a list, if and not, time and percent (${Object.values(f).slice(2, 6).join(', ')})`); check(f.plain === '1,250 12.50' && f.own === '$1,250 12.50 €', `3  money has no sign until a game gives it one (${f.plain}), and as many ways of writing it as it likes (${f.own})`); check(!!f.bad && !!f.evil, `3  what is not a formula is said (${f.bad})`);
    });
    await step('4, 5, 6 the shop', async () => {
      await show('shop'); await shot('shop'); const buy = '[data-name="buy"]';
      check(/Buy for 5 coins/.test(await text(buy)), '4  an amount and a chosen row of the panel\'s own'); await page.click('[data-name="many.more"]'); await page.click('[data-name="many.more"]'); await page.waitForTimeout(150); check(/Buy for 15 coins/.test(await text(buy)), '4  changed by its buttons (Buy for 15 coins)');
      check((await text('.gs-list .gs-li')).startsWith('Bottle of water') && await page.locator('.gs-list .gs-li:visible').count() === 9, '5  rows from the game, the cheapest first');
      await page.click(buy); await page.waitForTimeout(250); check(/Bought/.test(await text('[data-name="said"]')), '6  the game asked, and its answer shown');
      await page.locator('.gs-list .gs-li', { hasText: 'Small radio' }).click(); await page.click('[data-name="many.more"]'); await page.waitForTimeout(150); check(await page.getAttribute(buy, 'aria-disabled') === 'true' && /Not enough/.test(await text('[data-name="said"]')), '6  greyed out with "Not enough money"'); await shot('shop-poor');
      const n = await run(() => window.__panels.tried.log.length); await page.click(buy, { force: true }); check(await run(() => window.__panels.tried.log.length) === n, '6  and pressed to no end');
    });
    await step('5 the bag', async () => {
      await show('inventory'); await shot('inventory'); await page.click('[data-name="show-food"]'); await page.waitForTimeout(150); const n = await page.locator('.gs-list .gs-li:visible').count(); check(n === 2, `5  only the food (${n} of 10)`);
      await run(() => window.__panels.tried.list('bag', [])); await page.waitForTimeout(150); check(/Nothing of this kind/.test(await text('.gs-list')), '5  an empty list says so');
      await show('inventory'); await run(() => window.__panels.feed(2000)); await page.waitForTimeout(300); const m = await page.locator('.gs-li').count(); await run(() => { document.querySelector('.gs-list').scrollTop = 1e6; }); await page.waitForTimeout(300); const last = await page.locator('.gs-li:visible').last().innerText();
      check(m < 60 && await page.locator('.gs-li').count() < 60 && /\d/.test(last), `5  2,000 rows, ${m} of them made`); await shot('inventory-2000');
    });
    await step('5 in Rust', async () => {
      // the same rows either way, and how long each takes with the packing in it: the rows new each time, and only the question new
      const r = await run(async () => {
        const [{ arrange, plainly }, { quick, quickReady }, { formula }] = await Promise.all([import('/src/ui/panel/rows.ts'), import('/src/ui/panel/quick.ts'), import('/src/game/kit/panel/formula.ts')]); await quickReady();
        const rows = (n) => Array.from({ length: n }, (_, i) => ({ id: `r${i}`, name: `Thing ${(i * 7919) % 1009}`, kind: ['tool', 'food', 'wear'][i % 3], price: ((i * 7919) % 101) / 4 - 3, left: i % 5, many: 1 + (i % 7), done: i % 4 === 0 })), own = { 'panel.kind': 'food', 'game.cash': 9, 'panel.all': false };
        const s = { read: (n) => own[n], rows: () => undefined, cell: () => undefined }, asks = [['item.price < cash and item.left > 0', 'item.price * item.many'], ["item.kind == panel.kind or item.done", 'item.price'], ['not item.done', '-item.left'], ["item.kind != 'tool'", 'item.left / (item.many - 3)'], ['item.left', 'item.done'], ['panel.all', 'item.price'], ['', 'item.left'], ['item.price >= 2 and (item.many = 3 or item.many <= 1)', ''], ['item.price + item.left > cash - 1', 'item.price - item.left'], ['item.kind == 3', 'item.price'], ['item.done == 1', ''], ['item.price < cash', 'item.name'], ['min(item.price, 3) > 1', 'item.price']];
        const bad = []; let went = 0; for (const n of [200, 2000]) for (const [o, b] of asks) for (const down of [false, true]) for (const most of [0, 7]) { const l = rows(n), h = { only: o ? formula(o) : undefined, by: b ? formula(b) : undefined, down, most }, x = plainly(l, h, s), q = quick(l, h, s), y = arrange(l, h, s); if (q) went++; if (x.length !== y.length || x.some((v, i) => v !== y[i])) bad.push(`${o} by ${b} ${down}`); }
        const h = { only: formula('item.price < cash and item.left > 0'), by: formula('item.price * item.many') }, out = {}; for (const n of [20, 200, 2000]) { const l = rows(n), N = n === 20 ? 20000 : 400, t = { ts: [], rust: [], again: [] }, go = { ts: () => plainly([...l], h, s), rust: () => arrange([...l], h, s), again: () => arrange(l, h, s) }; for (let k = 0; k < 11; k++) for (const w of k % 2 ? ['ts', 'rust', 'again'] : ['again', 'rust', 'ts']) { const a = performance.now(); for (let i = 0; i < N; i++) go[w](); t[w].push((performance.now() - a) / N * 1000); } out[n] = Object.fromEntries(Object.entries(t).map(([w, v]) => [w, v.sort((a, b) => a - b)[5].toFixed(1)])); }
        return { bad, went, out };
      });
      check(!r.bad.length && r.went > 60, `5  long lists in Rust come out as in TypeScript (${r.went} of 104 went that way)${r.bad.length ? `: ${r.bad.slice(0, 4).join('; ')}` : ''}`); for (const [n, t] of Object.entries(r.out)) console.log(`     ${n} rows chosen and sorted: TypeScript ${t.ts} µs, as it runs ${t.rust} µs, asked again of the same rows ${t.again} µs`);
    });
    await step('6 rules', async () => {
      await made({ screen: 't-rule', hold: true, values: [{ name: 'n', kind: 'number', value: 0 }, { name: 'log', kind: 'text', value: '' }], logic: [{ when: 'open', do: [{ do: 'set', name: 'panel.log', to: "panel.log + 'open '" }] }, { when: 'true', is: 'panel.n >= 2', do: [{ do: 'set', name: 'panel.log', to: "panel.log + 'two '" }] }, { when: 'every', secs: 0.1, if: 'panel.n < 3', do: [{ do: 'set', name: 'panel.n', to: 'panel.n + 1' }] }],
        parts: [{ kind: 'text', name: 'log', text: '{panel.log}' }, { kind: 'button', name: 'go', text: 'Go', action: 'close', logic: [{ when: 'hover', do: [{ do: 'set', name: 'panel.log', to: "panel.log + 'over '" }] }] }, { kind: 'text', name: 'hid', text: 'here', hidden: true }, { kind: 'button', name: 'b', text: 'B', logic: [{ when: 'press', if: 'panel.n > 0', do: [{ do: 'show', name: 'hid' }, { do: 'if', is: 'panel.n > 99', then: [{ do: 'set', name: 'panel.log', to: "'no'" }], else: [{ do: 'wait', secs: 0.1 }, { do: 'set', name: 'panel.log', to: "panel.log + 'else '" }] }] }] }] });
      await page.waitForTimeout(600); await page.hover('[data-name="go"]'); await page.click('[data-name="b"]'); await page.waitForTimeout(250); const l = await text('[data-name="log"]'); check(l.startsWith('open ') && ['two ', 'over ', 'else'].every((x) => l.includes(x)) && !l.includes('no') && await page.isVisible('[data-name="hid"]'), `6  opens, every so often, becomes so, pointed at, pressed, if and else, wait, show (${l})`);
      await made({ screen: 't-loop', parts: [{ kind: 'text', text: '{panel.a}', name: 'a' }], values: [{ name: 'a', kind: 'number', value: 0 }], logic: [{ when: 'change', is: 'panel.a', do: [{ do: 'set', name: 'panel.a', to: 'panel.a + 1' }] }, { when: 'every', secs: 0.1, if: 'panel.a == 0', do: [{ do: 'set', name: 'panel.a', to: '1' }] }] }); await page.waitForTimeout(500); check(await run(() => 1 + 1) === 2, '6  a rule that sets off itself does not stop the page');
      await show('dialogue'); await shot('dialogue'); await page.keyboard.press('Enter'); await page.waitForTimeout(250); check(/Then you know/.test(await text('.gs-root')), '6  a choice answered'); await page.waitForTimeout(2900); check(await page.locator('.gs-root').count() === 0, '6  and the talk goes by itself');
      await show('dialogue'); await page.waitForTimeout(8300); check(/gate stays shut/.test(await text('.gs-root')), '6  no answer in eight seconds is one too');
    });
    await step('7 parts', async () => {
      await show('quests'); await shot('quests'); check(await page.locator('[role=tab]').count() === 2 && /3/.test(await text('[role=tab]')), '7  tabs, with a count in their names'); await page.click('[role=tab] >> nth=1'); await page.waitForTimeout(150); check(/goat/.test(await text('[role=tabpanel]:visible')), '7  another tab');
      await show('race'); await run(() => window.__panels.tried.set('speed', 260)); await page.waitForTimeout(1600); const a = await run(() => document.querySelector('.gs-needle').style.transform); check(/rotate\(1(29|30)/.test(a) && await page.locator('.gs-segs i').count() === 10, `7  a dial that goes there (${a}), a bar in ten pieces`);
      await made({ screen: 't-type', hold: true, values: [{ name: 'who', kind: 'text', value: '' }], parts: [{ kind: 'input', name: 'who', bind: 'panel.who', hint: 'Your name', most: 8 }, { kind: 'text', name: 'hi', text: 'Hello {panel.who}' }, { kind: 'scroll', name: 'sc', h: 60, text: 'Long', parts: Array.from({ length: 12 }, (_, i) => ({ kind: 'text', text: `Line ${i}` })) }, { kind: 'button', name: 'ok', action: 'close', parts: [{ kind: 'image', path: 'M5 12h14', text: 'Go' }, { kind: 'text', text: 'With a picture' }] }] });
      await page.fill('[data-name="who"]', 'Ama'); await page.waitForTimeout(100); check(await text('[data-name="hi"]') === 'Hello Ama' && await run(() => { const e = document.querySelector('[data-name="sc"]'); return e.scrollHeight > e.clientHeight; }) && await page.locator('[data-name="ok"] svg').count() === 1, '7  a text box, a scroll, a button with a picture in it');
    });
    await step('8 pieces', async () => {
      const piece = { piece: 'tag', settings: [{ name: 'a', kind: 'text', value: 'A' }], parts: [{ kind: 'box', parts: [{ kind: 'text', text: '{in.a}' }, { kind: 'text', text: 'same' }] }] }, loop = { piece: 'loop', parts: [{ kind: 'text', text: 'x' }, { kind: 'piece', piece: 'loop' }] };
      await made({ screen: 't-piece', parts: [{ kind: 'piece', piece: 'tag', name: 'p1' }, { kind: 'piece', piece: 'tag', name: 'p2', set: { a: '{game.v * 2}' }, but: { '0.1': { text: 'other' } } }, { kind: 'piece', piece: 'loop' }] }, { values: { v: 4 }, pieces: [piece, loop] });
      const a = (await text('[data-name="p1"]')).split(/\n+/).join(), b = (await text('[data-name="p2"]')).split(/\n+/).join(); check(a === 'A,same' && b === '8,other', `8  a piece placed twice, one given a value and different in one part (${a}; ${b})`);
      const bad = await run(async () => { const { checkPiece } = await import('/src/game/kit/panel/check.ts'), { pieceOf } = await import('/src/game/kit/screens.ts'); return checkPiece(pieceOf('loop')).map((i) => i.message).join(); }); check(/never end/.test(bad) && /holds itself/.test(await text('.gs-root')), '8  one that holds itself is refused, and said');
      await page.reload(); await page.waitForFunction(() => !!window.__panels?.kit);
    });
    await step('9 keys', async () => {
      await show('inventory'); const now = () => run(() => document.activeElement?.innerText.split('\n')[0]); const a = await now(); await key('ArrowRight'); const b = await now(); await key('ArrowDown'); const c = await now(); check(a === 'Bottle of water' && b === 'Brass key' && c === 'Rain coat', `9  right, then down in a grid (${a}, ${b}, ${c})`);
      await key('ArrowRight', 3); const d = await now(); check(d === 'Use' || d === 'Drop', `9  out of the grid to what stands beside it (${d})`);
      await show('quests'); await key('PageDown'); check(await run(() => document.querySelector('.gs-tab.gs-chosen').textContent.startsWith('Done')), '9  the next tab by a shoulder'); await key('Escape'); await page.waitForTimeout(350); check(await page.locator('.gs-root').count() === 0, '9  Esc closes it');
      const t = await run(() => { const k = window.__panels.kit; k.clear(); const a = [k.holding, k.keyed, k.loose]; window.__panels.open('dialogue'); const b = [k.holding, k.keyed, k.loose]; window.__panels.open('shop'); const c = [k.holding, k.keyed, k.loose]; window.__panels.open('race'); return [a, b, c, [k.holding, k.keyed, k.loose]].map((x) => x.map(Number).join('')).join(); }); check(t === '000,011,111,000', `9  the game standing still, the keys, the mouse: each alone (${t})`);
    });
    await step('10 motion', async () => {
      await run(() => window.__panels.open('results')); await page.waitForTimeout(500); const a = Number((await text('.gs-root [data-part="0.1.2.1"]')).replace(/\D/g, '')); await page.waitForTimeout(1400); const b = Number((await text('.gs-root [data-part="0.1.2.1"]')).replace(/\D/g, '')); await shot('results'); check(a > 0 && a < 1200 && b === 1200, `10 winnings counted up (${a}, then ${b})`);
      const p = await open(`${here}/playground/panels.html?bare=1&p=results`, undefined, { reducedMotion: 'reduce' }); await p.waitForSelector('.gs-root'); const n = await p.evaluate(() => document.getAnimations().filter((x) => x.effect.target.closest?.('.gs-root') && x.playState === 'running' && !(x instanceof CSSAnimation)).length), w = await p.locator('.gs-root [data-part="0.1.2.1"]').innerText(); check(n === 0 && /1,200/.test(w), '10 none of it where less movement is asked for'); await p.close();
    });
    await step('11 code', async () => {
      const r = await run(async () => { const k = window.__panels.kit; window.__panels.open('quests'); const off = k.on('quests', 'follow', () => undefined); k.set('quests', 'follow', 'boat'); k.list('quests', 'quests', [{ id: 'boat', name: 'One left', where: 'X', done: false, steps: 1, of: 2, have: 0.5, says: 'Y' }]); await new Promise((r) => setTimeout(r, 200)); off(); return [...document.querySelectorAll('[data-screen=quests] .gs-li')].filter((e) => e.offsetParent).map((e) => e.innerText.split('\n')[0]).join() + '|' + document.querySelector('[data-name="follow"]').textContent; }); check(r === 'One left|Followed', `11 kit.set and kit.list (${r})`);
      const g = await run(async () => { const { NODES } = await import('/src/game/graph/nodes.ts'); const have = new Set((Array.isArray(NODES) ? NODES : [...NODES.values()]).map((n) => n.type)); return ['event.panelSays', 'event.panelAsks', 'panel.said', 'panel.answer', 'panel.list', 'panel.rowText', 'panel.rowNumber', 'panel.rowOff'].filter((t) => !have.has(t)); }); check(!g.length, `11 the graphs have their nodes${g.length ? `, but not ${g}` : ''}`);
    });
    await step('rest', async () => {
      const n = await run(async () => { const k = window.__panels.kit, real = window.requestAnimationFrame; let f = 0; window.__panels.open('race'); await new Promise((r) => setTimeout(r, 1500)); window.requestAnimationFrame = (c) => { f++; return real(c); }; await new Promise((r) => setTimeout(r, 600)); const still = f; window.__panels.drive(true); await new Promise((r) => setTimeout(r, 400)); window.__panels.drive(false); const moving = f - still; window.requestAnimationFrame = real; const looking = k.looking; k.clear(); return { still, moving, looking, after: k.looking }; });
      check(n.still === 0 && !n.looking && !n.after && n.moving > 3, `   a panel at rest: ${n.still} frames asked for, nothing looked at over and over; ${n.moving} while its dial goes`);
      const small = await run(() => { const out = []; for (const s of window.__panels.screens()) { if (s.screen.startsWith('t-')) continue; window.__panels.open(s.screen); for (const e of document.querySelectorAll('.gs-root .gs-text')) { const px = parseFloat(getComputedStyle(e).fontSize); if (px < 16) out.push(`${s.screen} ${px}`); } } return out; }); check(!small.length, `   no text under 16 px, 18 by default${small.length ? `: ${small}` : ''}`);
    });
    await step('the till', async () => { for (const [w, h] of [[1280, 800], [390, 844]]) { const p = await open(`${here}/playground/panels.html?bare=1&old=1`, { width: w, height: h }); await p.waitForFunction(() => !!window.__panels?.kit); await p.evaluate(() => window.__panels.open('till')); await p.waitForTimeout(700); if (shots) await p.screenshot({ path: join(shots, `till-${w}.png`) });
      const r = await p.evaluate(() => { const b = [...document.querySelectorAll('.gs-root .gs-button')].map((e) => e.innerText), q = document.querySelector('.gs-root .gs-screen')?.firstElementChild?.getBoundingClientRect(); return { sold: b.filter((t) => t.includes('₵')).length, done: b.some((t) => t.includes('Done')), in: !q || (q.left >= 0 && q.right <= innerWidth && q.top >= 0 && q.bottom <= innerHeight) }; }); check(r.sold > 0 && r.done && r.in, `   the mall's till, a list in the game's own files, at ${w} wide (${r.sold} things with their price)`); await p.close(); } });
    await step('a phone', async () => { const p = await open(`${here}/playground/panels.html?bare=1`, { width: 390, height: 844 }); await p.waitForFunction(() => !!window.__panels?.kit); const bad = []; for (const id of ['inventory', 'shop', 'dialogue', 'quests', 'race', 'results']) { await p.evaluate((id) => window.__panels.open(id), id); await p.waitForTimeout(700); if (shots) await p.screenshot({ path: join(shots, `${id}-phone.png`) }); bad.push(...await p.evaluate((id) => [...document.querySelectorAll('.gs-root [data-part]')].filter((e) => e.offsetParent && (e.getBoundingClientRect().right > 391 || e.getBoundingClientRect().left < -1)).map((e) => `${id} ${e.dataset.part}`), id)); } check(!bad.length, `   nothing off the side of a phone${bad.length ? `: ${bad.slice(0, 6)}` : ''}`); await p.close(); });
    await page.close();
  }
  // ---- the editor's Panels window, on the same files (every Save caught: nothing is written)
  if (!only || only === 'editor') {
    const url = `${here}/playground/editor.html?panels=samples&qset=sounds:0,engineVoices:0,sfxVoices:0`; await warm(url, () => !!document.querySelector('.en-doc .gx-graph'));
    const p = await browser.newPage({ viewport: { width: 1600, height: 960 } }), wrote = []; p.setDefaultTimeout(6000);
    p.on('pageerror', (e) => check(false, `page error: ${(e.stack ?? e.message).slice(0, 400)}`)); p.on('console', (m) => { if (m.type() === 'error') check(false, `console: ${m.text().slice(0, 300)}`); });
    await p.route('**/__engine/samples', (r) => { if (r.request().method() !== 'POST') return r.continue(); wrote.push(r.request().postDataJSON()); return r.fulfill({ json: { ok: true } }); });
    await p.goto(url); await p.waitForSelector('.en-doc .gx-graph'); await p.waitForTimeout(600);
    const D = p.locator('.en-doc:visible'), S = p.locator('.en-screen-in'), wait = (t = 200) => p.waitForTimeout(t), file = async (n) => { await D.locator('.gx-graph', { hasText: n }).first().click(); await wait(350); }, tab = async (n) => { await D.locator('.ctv-tab', { hasText: n }).first().click(); await wait(); }, dock = async (n) => { await p.locator(`[data-dock-tab="${n}"]:visible`).first().click(); await wait(250); };
    const pickIn = async (l, mods = []) => { const q = await l.boundingBox(); for (const m of mods) await p.keyboard.down(m); await p.mouse.click(q.x + q.width / 2, q.y + q.height / 2); for (const m of mods) await p.keyboard.up(m); await wait(); }, on = () => D.locator('.en-part.on').count(), field = (n) => D.locator('.field').filter({ has: p.locator('.field-label', { hasText: new RegExp(`^${n}$`) }) }).locator('select, input, textarea').or(D.getByLabel(n, { exact: true })).first(), shot = (n) => (shots ? p.screenshot({ path: join(shots, `editor-${n}.png`) }) : null), css = (l, k) => l.evaluate((e, k) => getComputedStyle(e)[k], k);
    const undoAll = async () => { for (let i = 0; i < 80 && await D.locator('xpath=//ancestor-or-self::*').first().count() && await p.locator('[aria-label="Undo"]:visible').getAttribute('aria-disabled') !== 'true'; i++) await p.locator('[aria-label="Undo"]:visible').click(); await wait(); };
    /** the file as the window has it, by what a Save would write */
    const saved = async (f) => { wrote.length = 0; await p.keyboard.press('Meta+s'); await wait(300); return wrote.find((w) => w.file === f)?.data; };
    await step('12 picking', async () => {
      await file('The shop'); await pickIn(S.getByText('Leave')); const a = await on(); await pickIn(S.locator('.gs-button', { hasText: 'Buy' }), ['Meta']); const b = await on(); await pickIn(S.getByText('Leave'), ['Meta']); const c = await on(); await pickIn(S.getByText('Leave'), ['Shift']); const d = await on();
      const t = D.locator('.en-part'); await t.nth(1).click(); await t.nth(4).click({ modifiers: ['Shift'] }); const e = await on(); await t.nth(2).click({ modifiers: ['Meta'] }); check([a, b, c, d, e, await on()].join() === '1,2,1,1,4,3', `12 ⌘ adds and takes out, Shift picks a run in the tree alone (${[a, b, c, d, e, await on()].join()})`);
    });
    await step('12 layout', async () => {
      await pickIn(S.getByText('Leave')); await tab('Layout'); await field('Width').selectOption('px'); await wait(); const w = await css(S.locator('.gs-button', { hasText: 'Leave' }), 'width'); await field('In its box').selectOption('bottom right'); await wait(); const pos = await css(S.locator('.gs-button', { hasText: 'Leave' }), 'position'); check(w === '200px' && pos === 'absolute', `12 a width and a pin set (${w}, ${pos})`);
      const q = await S.locator('.gs-button', { hasText: 'Leave' }).boundingBox(); await p.mouse.move(q.x + 20, q.y + 10); await p.mouse.down(); await p.mouse.move(q.x - 20, q.y - 40, { steps: 5 }); await p.mouse.up(); await wait(); const r = await S.locator('.gs-button', { hasText: 'Leave' }).boundingBox(); check(Math.abs(r.x - q.x + 40) < 3 && Math.abs(r.y - q.y + 50) < 3, '12 a pinned part dragged in the picture');
      await undoAll();
    });
    await step('12 looks', async () => {
      const leave = S.locator('.gs-button', { hasText: 'Leave' }); await pickIn(leave); await tab('Look'); await field('Named style').selectOption(''); await field('Say more of it').selectOption('bg'); await wait(); await field('Behind it').selectOption('accent'); await wait(); const a = await css(leave, 'backgroundColor');
      await field('While it is').selectOption('hover'); await wait(); await field('Say more of it').selectOption('round'); await wait(); await shot('look');
      await D.getByRole('button', { name: 'Keep it as a named style' }).click(); await wait(300); const nameOf = D.getByLabel('Its name', { exact: true }).first(); await nameOf.fill('leaving'); await nameOf.press('Enter'); await wait(300); await shot('style');
      const f = await saved('shop.screen.json'), t = wrote.find((w) => w.file === 'theme.json')?.data; const st = JSON.stringify(f); check(a === 'rgb(143, 211, 193)' && st.includes('"style":"leaving"') && t?.styles?.leaving?.bg === 'accent' && t.styles.leaving.hover?.round === 10, `12 a look with a state, kept as a named style and named again everywhere (${a})`); await undoAll();
    });
    await step('12 rules', async () => {
      const leave = S.locator('.gs-button', { hasText: 'Leave' }); await pickIn(leave); await tab('Part'); await field('Pressed').selectOption(''); await tab('Rules'); const rule = D.locator('.en-rule').first(); if (await D.locator('.en-rule').count()) await D.getByLabel('Delete the rule').first().click(); await D.getByLabel('Add a rule').selectOption('press'); await wait(); await rule.getByLabel('Add a step').first().selectOption('if'); await wait(); await rule.getByLabel('If', { exact: true }).fill('panel.amount > 2'); await rule.getByLabel('Add a step').nth(0).selectOption('set'); await wait();
      await rule.getByLabel('Which value').first().selectOption('panel.amount'); await rule.getByLabel('To what', { exact: true }).first().fill('1'); await rule.getByLabel('Add a step').nth(1).selectOption('set'); await wait(); await rule.getByLabel('Which value').nth(1).selectOption('panel.amount'); await rule.getByLabel('To what', { exact: true }).nth(1).fill('panel.amount + 1'); await wait(); await shot('rules');
      await D.getByRole('button', { name: 'Try it here' }).click(); await wait(300); const seen = []; for (let i = 0; i < 3; i++) { await leave.click(); await wait(150); seen.push(await S.locator('.gs-button', { hasText: 'Buy' }).innerText()); } check(seen.join() === 'Buy for 10 coins,Buy for 15 coins,Buy for 5 coins', `12 When, If and Else made of menus, and tried here (${seen.join(', ')})`);
      await S.locator('.gs-button', { hasText: 'Buy' }).click(); await wait(300); check((await S.innerText()).includes('Bought'), '12 tried: the sample answers what it asks'); await shot('try'); await p.keyboard.press('Escape'); await wait(); check(await S.innerText().then((t) => !t.includes('Bought')), '12 and Esc goes back to making it'); await undoAll();
    });
    await step('12 values', async () => {
      await dock('panel'); const n = D.locator('.en-own').getByLabel('Its name').nth(1); await n.fill('many'); await n.press('Enter'); await wait(300); const t = await S.locator('.gs-button', { hasText: 'Buy' }).innerText(), bad = await D.locator('.gx-issues .error').count(), f = JSON.stringify(await saved('shop.screen.json')); check(t === 'Buy for 5 coins' && !bad && f.includes('panel.many') && !f.includes('panel.amount'), `12 a value named again wherever it is used (${t}, ${bad} issues)`); await undoAll();
      await dock('part'); await pickIn(S.locator('.gs-button', { hasText: 'Buy' })); await tab('Rules'); await field('Greyed out while').fill('panel.nothing > 2 +'); await wait(); const w = await D.locator('.en-wrong').first().innerText(); await field('Greyed out while').fill('panel.nothing > 2'); await wait(); await dock('panel'); check(!!w && (await D.locator('.gx-issues .error').first().innerText()).includes('no value "nothing"'), `12 what is wrong is said where it is typed, and in the issues (${w})`); await dock('part'); await undoAll();
    });
    await step('12 money', async () => {
      await dock('look'); await D.getByText('Ways of writing a number').click().catch(() => undefined); await wait(); const which = D.locator('select').filter({ has: p.locator('option[value="coins"]') }).first(); await which.selectOption('coins'); await wait(); await field('Before it').fill('€'); await wait(300); await field('After it').fill(''); await wait(400); const t = await S.locator('.gs-button', { hasText: 'Buy' }).innerText(); await shot('money'); check(t === 'Buy for €5', `12 the money's sign is the game's own (${t})`); await dock('part'); await undoAll();
    });
    await step('12 pieces', async () => {
      const row = S.locator('.gs-box', { has: p.locator('.gs-button', { hasText: 'Buy' }) }).last(), was = await S.innerText(); await pickIn(S.locator('.gs-button', { hasText: 'Buy' })); await p.getByLabel('Keep as a piece').click(); await wait(); await D.locator('.gx-newrow input').fill('buying'); await p.keyboard.press('Enter'); await wait(400); void row;
      const f = await saved('shop.screen.json'), q = wrote.find((w) => w.file === 'buying.piece.json')?.data; check(await S.innerText() === was && q?.settings?.length > 1 && JSON.stringify(f).includes('"piece":"buying"') && !JSON.stringify(q).includes('panel.'), `12 a part kept as a piece looks the same, and is given what it read (${q?.settings?.map((x) => x.name).join(', ')})`);
      await D.locator('.en-part.inner').first().click(); await tab('Part'); await field('Text').fill('Take it'); await wait(300); const g = JSON.stringify(await saved('shop.screen.json')); check((await S.innerText()).includes('Take it') && g.includes('"but":{"0":{"text":"Take it"}}'), '12 a copy keeps only what differs'); await shot('piece'); await undoAll();
    });
    await step('12 narrow', async () => {
      await p.getByRole('radio', { name: 'Upright' }).click(); await wait(300); await pickIn(S.getByText('Leave')); await tab('Part'); await field('Text').fill('Go'); await wait(300); const a = await S.innerText(); await p.getByRole('radio', { name: 'Screen' }).click(); await wait(300); const b = await S.innerText(), f = JSON.stringify(await saved('shop.screen.json')); check(a.includes('Go') && !a.includes('Leave') && b.includes('Leave') && f.includes('"narrow":{"text":"Go"}'), '12 what is different on a narrow screen alone'); await undoAll();
    });
    await step('12 from nothing', async () => {
      await D.getByLabel('A new panel').click(); await D.locator('.gx-newrow input').fill('fresh'); await p.keyboard.press('Enter'); await wait(400); for (const k of ['List', 'Tabs', 'Text box', 'Ring or dial', 'Scroll', 'Switch']) { await D.locator('.en-part').first().click(); await p.getByLabel(`Add: ${k}`).click(); await wait(150); }
      await shot('fresh'); const f = await saved('fresh.screen.json'), kinds = f?.parts[0].parts.map((x) => x.kind).join(); check(f?.text === 18 && kinds === 'text,button,list,tabs,input,ring,scroll,switch' && f.values.map((v) => v.name).join() === 'tab,words', `12 a new panel, its letters 18 px, every kind added with the values it needs (${kinds})`); const bad = (await p.locator('.statusbar .bad:visible').allInnerTexts()).join(); await D.locator('.en-part').nth(1).click(); await D.locator('.en-part').nth(3).click({ modifiers: ['Meta'] }); await p.keyboard.press('Meta+g'); await wait(); check(await D.locator('.en-part').first().evaluate((e) => !!e) && (await saved('fresh.screen.json')).parts[0].parts[0].kind === 'box', `12 two put in a box together${bad ? ` (said of it: ${bad})` : ''}`); await undoAll();
    });
    await p.close();
  }
} catch (e) { check(false, String(e.stack ?? e).slice(0, 600)); } finally { await browser.close(); for (const p of procs) p.kill(); rmSync(tmp, { recursive: true, force: true }); }
console.log(failed ? `${failed} failed` : 'all right'); process.exit(failed ? 1 : 0);
