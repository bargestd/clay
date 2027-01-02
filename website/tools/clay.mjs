// A Clay of this folder's own to photograph and to check examples in: a fresh clay-host on a free port, with a temporary home and a temporary
// root that holds only what the desktop app carries. Nothing of the checkout's projects or of a Clay that is open is touched.
import { execFileSync, spawn } from 'node:child_process';
import { cp, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';

export const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, '');
/** the editor and the player that are built in this folder; or another build of them, where somebody is at work on these */
export const PAGE = process.env.CLAY_PAGE ?? join(ROOT, 'dist-editor'), PLAYER = process.env.CLAY_PLAYER ?? join(ROOT, 'dist-player');
const KEY = 'w'.repeat(32);
/** what the packs draw with (tools/host/packscheck.mjs has the same list) */
const CARRIED = ['icons', 'clay', 'basis', 'water/own', 'cars/own', 'veg/own', 'veg/eden.bin', 'veg/shrubs.bin', ...['roads_albedo.ktx2', 'roads_albedo_etc1s.ktx2', 'roads_normal.ktx2', 'roads_orm.ktx2', 'props.json', 'props_albedo.ktx2', 'props_normal.ktx2', 'props_orm.ktx2'].map((f) => `textures/${f}`)];

/** a copy that takes no time and no room until it is changed (APFS); elsewhere a plain one */
const clone = (a, b) => execFileSync('cp', [process.platform === 'darwin' ? '-cR' : '-R', a, b]);

export async function openClay({ headed = false } = {}) {
  for (const f of [join(PAGE, 'project.html'), PLAYER, join(ROOT, 'wasm/target/native/clay-host')]) if (!existsSync(f)) throw new Error(`${f} is not built: npm run build:host, npm run host`);
  const tmp = await mkdtemp(join(tmpdir(), 'clay-site-'));
  await cp(join(ROOT, 'templates'), join(tmp, 'templates'), { recursive: true });
  for (const f of CARRIED) if (existsSync(join(ROOT, 'public', f))) { await mkdir(join(tmp, 'public', f, '..'), { recursive: true }); clone(join(ROOT, 'public', f), join(tmp, 'public', f)); }
  const host = spawn(join(ROOT, 'wasm/target/native/clay-host'), ['--port=0', `--key=${KEY}`, `--page=${PAGE}`, `--player=${PLAYER}`, `--root=${tmp}`, `--home=${join(tmp, 'home')}`], { stdio: ['ignore', 'pipe', 'inherit'] });
  let browser;
  const close = async () => { await browser?.close().catch(() => {}); host.kill(); await rm(tmp, { recursive: true, force: true }); };
  try {
    const base = await new Promise((ok, no) => { host.on('error', no); host.on('exit', () => no(new Error('clay-host ended'))); host.stdout.on('data', (d) => { const m = /http:\/\/localhost:\d+/.exec(d); if (m) ok(m[0]); }); });
    browser = await chromium.launch({ channel: 'chromium', headless: !headed, args: ['--use-angle=metal', '--enable-gpu', '--enable-unsafe-webgpu', '--mute-audio'] });
    const page = async (width, height, scale = 2) => {
      const p = await (await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale })).newPage(); p.setDefaultTimeout(20000); p.errors = [];
      p.on('pageerror', (e) => p.errors.push((e.stack ?? e.message).slice(0, 700))); p.on('console', (m) => { if (m.type() === 'error') p.errors.push(m.text().slice(0, 300)); });
      await p.goto(`${base}/project.html?key=${KEY}`); return p;
    };
    return {
      base, tmp, page, close, browser,
      add: (id, from) => cp(from, join(tmp, 'projects', id), { recursive: true }),
      open: async (p, id, q = 'high') => { await p.goto(`${base}/project.html?p=${id}&q=${q}`); await p.waitForFunction(() => window.__accra?.editor?.open, null, { polling: 100, timeout: 20000 }).catch(async (e) => { throw new Error(`${id} did not open: ${p.errors.slice(0, 4).join(' | ') || (await p.innerText('body')).slice(0, 300)}`); }); },
    };
  } catch (e) { await close(); throw e; }
}
