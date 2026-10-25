// Kerbs before and after a roads-stage change: the same poses in two data folders (`?data=`, public/data/<folder>, a
// folder of symlinks to v1 with the staged road packs), on the real GPU, against a running server.
//   node tools/roads/kerbshots.mjs --base=http://127.0.0.1:5203/ --a=kerbb --b=kerba --posefile=tools/roads/kerbposes.json
//        --dir=/abs/out [--poses=id,id] [--q=high] [--size=1600x900] [--wait=800]
// Writes <dir>/<id>-a.jpg and <id>-b.jpg. Pose: {id, x, y, heading, agl, pitch} in local metres (as m5shots).
import { mkdir, readFile } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => {
  const [k, v] = a.slice(2).split('=');
  return [k, v ?? '1'];
}));
const base = args.base ?? 'http://127.0.0.1:5203/';
const [W, H] = (args.size ?? '1600x900').split('x').map(Number);
const pf = args.posefile ?? 'tools/roads/kerbposes.json';
const poses = JSON.parse(await readFile(isAbsolute(pf) ? pf : join(ROOT, pf), 'utf8'));
const want = args.poses ? args.poses.split(',') : poses.map((p) => p.id);
const dir = args.dir;
if (!dir) throw new Error('--dir=/absolute/folder');
await mkdir(dir, { recursive: true });

const browser = await launchGpuBrowser();
try {
  for (const [tag, data] of [['a', args.a ?? 'v1'], ['b', args.b ?? 'v1']]) {
    const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    page.on('pageerror', (e) => console.error('  page error:', e.message));
    await page.goto(`${base}?harness=1&q=${args.q ?? 'high'}&data=${data}`);
    await page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 180000, polling: 250 });
    await page.evaluate(() => window.__accra.ready);
    for (const id of want) {
      const p = poses.find((x) => x.id === id);
      if (!p) { console.error('no pose', id); continue; }
      await page.evaluate(([x, y, agl, hd, pt]) => window.__accra.look(x, y, agl, hd, pt), [p.x, p.y, p.agl, p.heading, p.pitch]);
      const ok = await page.evaluate(() => window.__accra.idle(120000));
      await page.waitForTimeout(Number(args.wait ?? 800));
      const file = join(dir, `${id}-${tag}.jpg`);
      await page.screenshot({ path: file, type: 'jpeg', quality: 88 });
      const s = await page.evaluate(() => window.__accra.stats());
      console.log(`${data} ${id}${ok ? '' : ' (idle timeout)'}: ${s.calls} draws, ${(s.tris / 1e6).toFixed(3)} M tris, ${s.gpuMemMB.toFixed(0)} MB -> ${file}`);
    }
    await page.close();
  }
} finally {
  await browser.close();
}
