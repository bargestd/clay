// The mesh fences are solid in the game (src/gen/collide.ts): the character is walked straight at a telecom mast's fence,
// at a plain stretch and at its gate, and where he stops is measured from the fence's line. A control page has the fences
// taken out of the world's file on the way to the page: there he must get past the line.
//   node tools/fence/walkcheck.mjs [--base=http://127.0.0.1:5271/] [--q=low,high]
import { readFileSync } from 'node:fs';
import { launchGpuBrowser, waitForApp } from '../lib.mjs';

const opt = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const base = opt('base', 'http://127.0.0.1:5271/'), file = new URL('../../public/edits/world.json', import.meta.url);
const bare = JSON.parse(readFileSync(file, 'utf8')), gated = JSON.parse(readFileSync(file, 'utf8'));
// (its own gate is between houses, where the game starts nobody: moved to the middle of the open side for its page)
Object.values(gated.blocks).flatMap((b) => b.walls?.added ?? []).find((a) => a.id === 'tel-28-fence').gateAt = 14.88;
const P = Object.values(bare.blocks).flatMap((b) => b.walls?.added ?? []).find((a) => a.id === 'tel-28-fence').pts;
for (const b of Object.values(bare.blocks)) if (b.walls?.added) b.walls.added = b.walls.added.filter((a) => !a.mast);
const C = [(P[0][0] + P[2][0]) / 2, (P[0][1] + P[2][1]) / 2];
const geo = (x, y) => [5.61 + y / 110600, -0.22 + x / (111320 * Math.cos((5.61 * Math.PI) / 180))];
const runs = [];
for (const q of opt('q', 'low,high').split(',')) runs.push([q, 'the mesh', 1, 6, null], [q, 'the gate', 1, 6, gated]);
runs.push(['low', 'no fence', 1, 6, bare]);
const only = opt('only', '');
let bad = 0;
const browser = await launchGpuBrowser();
try {
  for (const [q, name, side, out, world] of runs) {
    if (only && !name.includes(only)) continue;
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    await page.route('**/*', (r) => (['GET', 'HEAD'].includes(r.request().method()) ? r.continue() : r.abort()));
    if (world) await page.route('**/edits/world.json*', (r) => r.fulfill({ json: world }));
    page.on('pageerror', (e) => { console.log('  page error:', e.message); bad++; });
    const a = P[side], b = P[side + 1], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], l = Math.hypot(m[0] - C[0], m[1] - C[1]), n = [(m[0] - C[0]) / l, (m[1] - C[1]) / l];
    const [la, lo] = geo(m[0] + n[0] * out, m[1] + n[1] * out), hd = ((Math.atan2(-n[0], -n[1]) * 180) / Math.PI + 360) % 360;
    await page.goto(`${base}?harness=1&q=${q}&game=1&qset=sounds:0,engineVoices:0,sfxVoices:0,gameTraffic:0#@${la.toFixed(6)},${lo.toFixed(6)},3,${hd.toFixed(1)},-5`);
    await waitForApp(page);
    await page.waitForFunction(() => window.__accra.game?.snapshot?.[3] === 1, null, { timeout: 120000, polling: 300 });
    await page.evaluate(() => window.__accra.idle(60000));
    const r = await page.evaluate(async ([m, n]) => {
      const { CHR_OFF } = await import('/src/game/shared.ts'), g = window.__accra.game, k = g.input.keys, frame = () => new Promise((r) => requestAnimationFrame(r));
      const at = () => { const s = g.snapshot; return [s[CHR_OFF] + s[1], -s[CHR_OFF + 2] + s[2]]; };
      const off = () => { const p = at(); return (p[0] - m[0]) * n[0] + (p[1] - m[1]) * n[1]; }, along = () => { const p = at(); return (p[1] - m[1]) * n[0] - (p[0] - m[0]) * n[1]; };
      const from = off(), t0 = performance.now(); let least = Infinity, still = t0, last = at(), moved = 0;
      while (performance.now() - t0 < 14000) {
        const s = g.snapshot, qx = s[7], qy = s[8], qz = s[9], qw = s[10], v = [-2 * (qx * qz + qw * qy), -(1 - 2 * (qx * qx + qy * qy))], p = at();
        // (the way he walks is the camera's: turned to a point inside the fence, on its middle line)
        const to = [m[0] - n[0] * 3 - p[0], m[1] - n[1] * 3 - p[1]];
        let d = Math.atan2(to[0], to[1]) - Math.atan2(v[0], -v[1]); while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
        g.input.lookX += d * 0.2;
        if (Math.abs(d) < 0.15) k.add('KeyW');
        least = Math.min(least, off());
        const q = at(), st = Math.hypot(q[0] - last[0], q[1] - last[1]); if (st > 0.05) { moved += st; last = q; still = performance.now(); }
        if (moved > 1 && performance.now() - still > 2500) break;
        if (least < -1.5) break;
        await frame();
      }
      k.delete('KeyW');
      return { from, least, along: along() };
    }, [m, n]);
    const pass = world === bare ? r.least < -0.6 : r.from > 1.5 && r.least > 0.05 && r.least < 0.9 && Math.abs(r.along) < 4;
    if (!pass) bad++;
    console.log(`${pass ? 'ok  ' : 'FAIL'} ${q}, ${name}: from ${r.from.toFixed(1)} m outside the line, nearest ${r.least.toFixed(2)} m (${r.along.toFixed(1)} m along from its middle)`);
    if (opt('shot', '')) await page.screenshot({ path: `${opt('shot', '')}/${q}-${name.replace(/ /g, '-')}.png` });
    await page.close();
  }
} finally { await browser.close(); }
process.exitCode = bad ? 1 : 0;
