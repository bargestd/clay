// Getting into a car on the driving playground (/playground/drive.html, its `board` scene: src/workers/playground.ts),
// filmed in headless Chromium: a car across the view with its driver's door to the camera, the player 4 m back walks
// to it and gets in (wasm/accra-phys board.rs); with --driver someone is at its wheel and is got out of it first (a
// jack: --how=1 they get out and run, 2 pulled out, 3 thrown down; 0 at random). The clock slowed (--slow) so the
// frames, every --every ms of game time, show each move; frames into --out, and what each person did (their modes) said.
// Any other page's scene the same way: --page=crash --scene=crashOkada --args='{"kmh":40}' (an okada's rider thrown).
//   node tools/boardfilm.mjs [--base=http://localhost:5199] [--model=sedan] [--driver] [--how=2] [--slow=0.4] [--secs=9]
//     [--every=250] [--out=dir] [--q=high] [--page=drive --scene=board --args={}]
import { launchGpuBrowser } from './lib.mjs';
import { mkdirSync } from 'node:fs';

const args = process.argv.slice(2);
const opt = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const base = opt('base', 'http://localhost:5199'), model = opt('model', 'sedan'), driver = args.includes('--driver');
const how = Number(opt('how', '0')), slow = Number(opt('slow', '0.4')), secs = Number(opt('secs', '9')), every = Number(opt('every', '250'));
const out = opt('out', ''), preset = opt('q', 'high'), pageId = opt('page', 'drive'), sceneName = opt('scene', 'board');
const sceneArgs = { ...(sceneName === 'board' ? { model, driver } : {}), ...JSON.parse(opt('args', '{}')) };
if (out) mkdirSync(out, { recursive: true });
const MODES = ['up', 'balance', 'struck', 'falling', 'down', 'limp', 'getting up', 'seated'];

const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('pageerror', (e) => console.log('page error:', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.log('console:', m.text()); });
  await page.goto(`${base}/playground/${pageId}.html?q=${preset}`);
  await page.waitForFunction(() => !!window.__pg, null, { timeout: 120000, polling: 500 });
  await page.waitForFunction(() => { const l = window.__pg.game.pg.last; return l && (l.name === 'drive' || l.name === 'player'); }, null, { timeout: 60000, polling: 300 });
  await page.waitForTimeout(2500);
  // (the jack's way, then the scene, the clock slowed)
  await page.evaluate((how) => { const pg = window.__pg.game.pg; pg.set(pg.info.defs.findIndex((d) => d.key === 'veh.jackHow'), how); }, how);
  const r = await page.evaluate(async ([name, a]) => {
    const pg = window.__pg.game.pg, before = pg.last;
    pg.scene(name, a);
    for (let i = 0; i < 100 && pg.last === before; i++) await new Promise((r) => setTimeout(r, 30));
    return pg.last;
  }, [sceneName, sceneArgs]);
  console.log(`scene: ${r?.ok ? 'made' : 'not made'}: ${r?.note}`);
  await page.evaluate((s) => window.__pg.game.pg.time(s, false), slow);
  const seen = {};
  const t0 = await page.evaluate(() => window.__pg.game.pg.status?.time ?? 0);
  let k = 0, next = 0;
  for (;;) {
    const st = await page.evaluate(() => { const s = window.__pg.game.pg.status; return s && { time: s.time, people: s.people.map((p) => ({ slot: p.slot, mode: p.mode, player: p.player, x: p.x, z: p.z })) }; });
    const t = (st?.time ?? t0) - t0;
    for (const p of st?.people ?? []) {
      const s = (seen[p.slot] ??= { player: p.player, modes: [] });
      const last = s.modes[s.modes.length - 1];
      if (!last || last[0] !== p.mode) s.modes.push([p.mode, +t.toFixed(2)]);
      s.at = [+p.x.toFixed(1), +p.z.toFixed(1)];
    }
    if (out && t * 1000 >= next) {
      await page.screenshot({ path: `${out}/f${String(k).padStart(3, '0')}.png` });
      k++;
      next += every;
    }
    if (t >= secs) break;
    await page.waitForTimeout(30);
  }
  for (const [slot, s] of Object.entries(seen)) console.log(`#${slot}${s.player ? ' (the player)' : ''}: ${s.modes.map(([m, t]) => `${MODES[m] ?? m}@${t}`).join(' > ')}; last at ${s.at}`);
  if (out) console.log(`${k} frames in ${out}`);
} finally {
  await browser.close();
}
