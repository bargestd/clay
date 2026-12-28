// A person walks at a leg of a steel tower (src/render/grid): stopped by it with the towers solid, past it once they are
// taken away. The game's own page and worker, on the real GPU.
//   node tools/game/towercheck.mjs [--base=http://localhost:5271/] [--line=tabora-2-nii-boi-town] [--tower=1]
// or at a thing in a substation, from one place to another: --from=x,y --to=x,y (its middle)
import { launchGpuBrowser } from '../lib.mjs';
const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://localhost:5271/', id = args.line ?? 'tabora-2-nii-boi-town', n = Number(args.tower ?? 1), xy = (v) => v?.split(',').map(Number), from = xy(args.from), to = xy(args.to);
const res = [];
const b = await launchGpuBrowser(), bad = [];
try {
  const run = async (off) => {
    const p = await b.newPage({ viewport: { width: 900, height: 600 } });
    p.on('pageerror', (e) => console.log('  page error:', e.message));
    const world = await (await fetch(base + 'edits/world.json')).json(), at = world.powerLines.find((l) => l.id === id).pts[n];
    // (the leg nearest the open side, the north-west; the walker is started near and steered at it)
    await p.goto(`${base}?harness=1&game=1&q=low&qset=sounds:0,engineVoices:0,sfxVoices:0,powerLines:1,traffic:0`);
    await p.waitForFunction(() => window.__accra?.game, null, { timeout: 45000 });
    const leg = await p.evaluate(async ([at, off]) => {
      const pl = await window.__accra.powerLines(); for (let i = 0; i < 80 && !pl.grid?.solid().length; i++) await new Promise((r) => setTimeout(r, 100));
      const s = pl.grid.solid(), near = []; for (let i = 0; i < s.length; i += 14) if (Math.hypot(s[i + 1] - at[0], s[i + 2] - at[1]) < 6) near.push([...s.slice(i, i + 9)]);
      if (off) { pl.set([]); pl.setYards([]); }
      const from = [at[0] - 7, at[1] + 8]; near.sort((a, b) => Math.round(a[3] - b[3]) || Math.hypot(a[1] - from[0], a[2] - from[1]) - Math.hypot(b[1] - from[0], b[2] - from[1])); return near;
    }, [at, off]);
    const g = to ? [0, ...to, 0, 0] : leg[0], [x, y] = from ?? [at[0] - 7, at[1] + 8];
    // (the game starts the player where the free camera stands, looking its way)
    await p.evaluate(() => window.__accra.game.stop());
    await p.evaluate(([x, y]) => window.__accra.look(x, y, 1.8, 0, 0), [x, y]);
    await p.evaluate(() => window.__accra.idle(15000)); await p.waitForTimeout(500);
    await p.evaluate(() => window.__accra.game.start());
    await p.waitForFunction(() => window.__accra.game.snapshot?.[3] === 1, null, { timeout: 30000 }); await p.waitForTimeout(2500);
    // (the game starts people on the nearest street: inside a yard they are put there, as the editor's Play from here does)
    if (from) { await p.evaluate(([x, y]) => { const a = window.__accra; a.game.kit.place({ x, y: a.groundAt(x, y) + 1, z: -y, yaw: 0, heading: 0 }); }, from); await p.waitForTimeout(2500); }
    const path = await p.evaluate(async ([tx, ty]) => {
      const S = await import('/src/game/shared.ts'), g = window.__accra.game;
      const where = () => { const c = g.snapshot; for (let i = 0; i < S.CHR_CAP; i++) { const o = S.CHR_OFF + i * S.CHR_REC; if (c[o + 8] === c[S.S.player]) return [c[S.S.ox] + c[o], c[S.S.oy] - c[o + 2]]; } return null; };
      const out = [where()], key = (t, code) => window.dispatchEvent(new KeyboardEvent(t, { code })), KEYS = ['KeyW', 'KeyD', 'KeyS', 'KeyA'], down = new Set();
      // (steered: of the eight ways the keys give round where the camera looks, the one nearest the leg's; never slowed)
      for (let i = 0; i < 260; i++) {
        const q = where(), c = g.snapshot, [cx, cy, cz, cw] = [0, 1, 2, 3].map((n) => c[S.S.cam + 3 + n]), face = Math.atan2(-2 * (cx * cz + cw * cy), 1 - 2 * (cx * cx + cy * cy)), to = Math.atan2(tx - q[0], ty - q[1]);
        const k = ((Math.round((to - face) / (Math.PI / 4)) % 8) + 8) % 8, want = new Set([KEYS[k >> 1], KEYS[((k + 1) >> 1) % 4]]);
        for (const c of KEYS) if (want.has(c) !== down.has(c)) { key(want.has(c) ? 'keydown' : 'keyup', c); if (want.has(c)) down.add(c); else down.delete(c); }
        await new Promise((r) => setTimeout(r, 80)); out.push(where());
        if (Math.hypot(q[0] - tx, q[1] - ty) < 0.15) break;
      }
      for (const c of down) key('keyup', c);
      return out;
    }, [g[1], g[2]]);
    const a = path[0], z = path[path.length - 1], side = Math.min(...path.map((q) => Math.hypot(q[0] - g[1], q[1] - g[2])));
    console.log(`${off ? 'towers away ' : 'towers solid'}: ${leg.length} solids by it, the leg ${g[4] * 2} m wide at ${g[1].toFixed(1)}, ${g[2].toFixed(1)}; walked from ${a.map((v) => v.toFixed(1))} to ${z.map((v) => v.toFixed(1))}, nearest ${side.toFixed(2)} m from its middle`);
    res.push({ side, north: z[1] - g[2], went: Math.hypot(z[0] - a[0], z[1] - a[1]) });
    await p.close();
  };
  await Promise.all([run(false), run(true)]);
  const [on, off] = [res.find((r) => r.side === Math.max(...res.map((q) => q.side))), res.find((r) => r.side === Math.min(...res.map((q) => q.side)))];
  if (!(on.side > (to ? 2 : 0.45) && off.side < 0.5 && off.went > 3)) bad.push('the leg does not stop them');
  console.log(bad.length ? 'FAIL ' + bad.join('; ') : 'ok: the leg stops a person, and nothing does without it');
} catch (e) { console.log('FAIL', e.message); }
await b.close();
