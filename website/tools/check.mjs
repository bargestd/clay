// Every page of the built site, at a desktop's and a phone's width, dark and light: no error, no picture missing, nothing wider than the
// screen, every link to a page or a part of one that is there; and finding works.   node website/tools/check.mjs [--draft] [--shots=<folder>]
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
const HERE = import.meta.dirname, args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('='))), PORT = 5481, base = `http://127.0.0.1:${PORT}/`;
let bad = 0; const fail = (w) => { bad++; console.log(`FAIL ${w}`); };
const server = spawn(process.execPath, [join(HERE, '../build.mjs'), `--serve=${PORT}`, ...('draft' in args ? ['--draft'] : [])], { stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((ok, no) => { server.stdout.on('data', (d) => { if (/http/.test(d)) ok(); }); server.on('exit', () => no(new Error('not built'))); });
// (with no browser it says so and ends: the server left running would keep whoever waits for this check waiting)
const browser = await chromium.launch({ channel: 'chromium' }).catch((e) => { server.kill(); throw e; }); if (args.shots) mkdirSync(args.shots, { recursive: true });
try {
  const seen = new Map(), todo = ['']; const ids = new Map(), links = [];
  const ways = []; for (const [w, h, n] of [[1440, 900, 'desk'], [360, 780, 'phone']]) for (const c of ['dark', 'light']) { const p = await (await browser.newContext({ viewport: { width: w, height: h }, colorScheme: c, deviceScaleFactor: 1 })).newPage(); p.on('pageerror', (e) => fail(`${p.url()} ${e.message}`)); p.on('response', (r) => { if (r.status() >= 400) fail(`${r.status()} ${r.url()}`); }); ways.push([p, `${n}-${c}`, w]); }
  while (todo.length) {
    const at = todo.shift(); if (seen.has(at)) continue; seen.set(at, 1);
    await Promise.all(ways.map(async ([p, n, w]) => {
      await p.goto(base + at); await p.evaluate(() => { for (const i of document.images) i.loading = 'eager'; return Promise.all([...document.images].map((i) => i.decode().catch(() => {}))); });
      const r = await p.evaluate(() => ({ wide: document.documentElement.scrollWidth, lost: [...document.images].filter((i) => !i.naturalWidth).map((i) => i.src), h1: document.querySelectorAll('h1').length, ids: [...document.querySelectorAll('[id]')].map((e) => e.id), links: [...document.querySelectorAll('a[href]')].map((a) => a.href) }));
      if (r.wide > w) fail(`${at} ${n}: ${r.wide} px wide`); if (r.lost.length) fail(`${at} ${n}: no picture ${r.lost}`); if (r.h1 !== 1) fail(`${at}: ${r.h1} titles`);
      if (n === 'desk-dark') { ids.set(at, r.ids); for (const l of r.links) if (l.startsWith(base)) { const [f, h] = l.slice(base.length).split('#'); if (/\.zip$/.test(f)) { if (!(await (await fetch(l)).text()).startsWith('PK')) fail(`${at}: ${f} is no zip`); continue; } links.push([at, f, h]); todo.push(f); } }
      if (args.shots) await p.screenshot({ path: join(args.shots, `${at.replace(/\W+/g, '-') || 'front'}${n}.png`), fullPage: !at.includes('scripts') && !at.includes('plugins') });
    }));
  }
  for (const [at, f, h] of links) if (h && !ids.get(f)?.includes(h)) fail(`${at} links to ${f}#${h}, which is not there`);
  const p = ways[0][0]; await p.goto(base); await p.keyboard.press('ControlOrMeta+k'); await p.getByRole('searchbox').fill('near'); await p.locator('.finder a').first().waitFor(); if (args.shots) await p.screenshot({ path: join(args.shots, 'find.png') }); await p.keyboard.press('Enter'); await p.waitForURL(/docs\/scripts\/#/);
  console.log(`${seen.size} pages, ${links.length} links, four ways each`);
} catch (e) { fail(e.message); } finally { await browser.close(); server.kill(); }
console.log(bad ? `${bad} wrong` : 'ok'); process.exit(bad ? 1 : 0);
