// The room Quality.lifeCull gives a person (wasm/accra-sim/src/cull.rs PERSON), against the real thing: every joint of every skeleton in every frame of every clip the street plays,
// and round each joint what the body, its clothes and its hair stand out from it (OUT). One that reaches farther could be left undrawn while a hand shows.
//   node tools/occlusion/peoplebounds.mjs [--q=high] [--all]          exit 1: a clip needs more room than it is given
import { readFileSync } from 'node:fs';
import { launchGpuBrowser, waitForApp } from '../lib.mjs';
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const [H, L, W] = readFileSync(new URL('../../wasm/accra-sim/src/cull.rs', import.meta.url), 'utf8').match(/const PERSON: \[f32; 3\] = \[([^\]]+)\]/)?.[1].split(',').map(Number) ?? [2.5, 1, 1];
const b = await launchGpuBrowser(); let bad = 0;
try {
  const p = await b.newPage({ viewport: { width: 960, height: 540 } }); await p.route('**/__world**', (r) => (r.request().method() === 'GET' ? r.continue() : r.abort()));
  await p.goto(`${arg('base', 'http://127.0.0.1:5271').replace(/\/$/, '')}/?harness=1&q=${arg('q', 'high')}&qset=sounds:0,engineVoices:0,sfxVoices:0`); await waitForApp(p);
  await p.evaluate(() => window.__accra.look(1452, -7145, 1.7, 0, -2)); await p.evaluate(() => window.__accra.idle(20000)); await p.waitForFunction(() => window.__accra.life?.snapped, null, { timeout: 30000 }); await p.waitForTimeout(2500);
  const r = await p.evaluate(async () => {
    // (the bodies as they are drawn: the far level, one bone a vertex, every vertex through its bone's matrix as the shader does it: src/npc/materials.ts boneRow)
    const { H, B, PED_LEVELS } = await import('/src/npc/layout.ts'), life = window.__accra.life, R = window.__accra.lighting.o.renderer, f = life.snapped;
    const G = life.groups.filter((g) => /^life_ped2_\d+$/.test(g.mesh.name)), un = R.properties.get(G.find((g) => g.mesh.visible).mesh.material).uniforms, tex = un.uAnim.value, D = tex.image.data, w = tex.image.width;
    const src = G.find((g) => g.mesh.visible).mesh.material, prog = R.properties.get(src).currentProgram, code = prog ? R.getContext().getShaderSource(prog.vertexShader) : '';
    const frames = +code.match(/floor\(\(row \+ 0\.5\) \/ ([\d.]+)\)/)[1], band = code.match(/int band = fr \/ (\d+); fr -= band \* \d+; int x0 = band \* (\d+)/), [BAND, BW] = band ? [+band[1], +band[2]] : [1e9, 0];
    const legs = code.match(/int fr = (\d+) \+ int\(gLegs/), LEGS = legs ? +legs[1] + 1 : 1e9; const half = (h) => { const e = (h >> 10) & 31, m = h & 1023, s = h & 32768 ? -1 : 1; return s * (e ? 2 ** (e - 15) * (1 + m / 1024) : m * 2 ** -24); };
    const T = D instanceof Uint16Array ? new Float32Array(65536).map((_, i) => half(i)) : null, at = (i) => (T ? T[D[i]] : D[i]);
    const n = Math.min(frames, LEGS), most = new Float32Array(n * 4).fill(-1e9); let done = 0, t0 = performance.now();
    for (const g of G) {
      const v = (g.batch - B.ped - 2) / PED_LEVELS; let sk = -1;
      for (let l = 0; l < PED_LEVELS; l++) { const h = H.batch + (B.ped + v * PED_LEVELS + l) * 2; if (f[h + 1] > 0) sk = Math.floor((f[f[h] * 4 + 8] % 65536 + 0.5) / frames); }
      if (sk < 0) continue; done++;
      // (a box round what hangs on each bone: its eight corners go through the bone's matrix)
      const P = g.geom.attributes.position.array, I = g.geom.attributes.aSI.array, box = new Map();
      for (let k = 0; k < g.geom.attributes.position.count; k++) { const bi = I[k * 4]; let e = box.get(bi); if (!e) box.set(bi, e = []); e.push(P[k * 3], P[k * 3 + 1], P[k * 3 + 2]); }
      for (let row = 0; row < n; row++) { const bd = Math.floor(row / BAND), fr = row - bd * BAND, x0 = bd * BW; if (fr >= tex.image.height) break;
        for (const [bi, e] of box) {
          const c = (fr * w + x0 + bi * 3) * 4, m = []; for (let j = 0; j < 12; j++) m.push(at(c + j));
          if (sk > 0) { const t = (fr * w + x0 + 54 + (sk - 1) * 18 + bi) * 4; m[3] = at(t); m[7] = at(t + 1); m[11] = at(t + 2); }
          for (let k = 0; k < e.length; k += 3) { const x = m[0] * e[k] + m[1] * e[k + 1] + m[2] * e[k + 2] + m[3], y = m[4] * e[k] + m[5] * e[k + 1] + m[6] * e[k + 2] + m[7], z = m[8] * e[k] + m[9] * e[k + 1] + m[10] * e[k + 2] + m[11];
            const o = row * 4; if (Math.abs(x) > most[o]) most[o] = Math.abs(x); if (Math.abs(z) > most[o + 1]) most[o + 1] = Math.abs(z); if (y > most[o + 2]) most[o + 2] = y; if (-y > most[o + 3]) most[o + 3] = -y; } } } }
    const sizes = []; for (const g of life.groups) if (/^life_ped/.test(g.mesh.name) && g.batch >= B.ped) for (let k = 0; k < g.n; k++) sizes.push(Math.abs(f[(f[H.batch + g.batch * 2] + k * 6) * 4 + 14]));
    const clips = life.clipTable ?? null;
    return { most: Array.from(most), n, frames, w, h: tex.image.height, BAND, BW, done, ms: performance.now() - t0, tall: Math.max(...sizes), small: Math.min(...sizes), type: D.constructor.name, clips };
  });
  const { most, n } = r; delete r.most; console.log(JSON.stringify(r));
  const s = [0, 1, 2, 3].map((k) => { const l = []; for (let i = 0; i < n; i++) if (most[i * 4] > -1e8) l.push(most[i * 4 + k]); l.sort((a, b) => a - b); return ['wide', 'long', 'high', 'deep'][k] + ' ' + [0.5, 0.9, 0.99, 0.999, 1].map((q) => l[Math.min(l.length - 1, Math.floor(q * l.length))].toFixed(2)).join(' '); });
  console.log('of all frames, half / 90 / 99 / 99.9 / all of them reach no more than (m, a person of size 1)\n' + s.join('\n'));
  // (the frames that need more than they are given, as runs of rows)
  let run = null; const runs = []; for (let i = 0; i < n; i++) { const o = i * 4, over = most[o] > W || most[o + 1] > L || most[o + 2] > H; if (over) { if (run && run[1] === i - 1) { run[1] = i; for (let k = 0; k < 4; k++) run[2 + k] = Math.max(run[2 + k], most[o + k]); } else runs.push(run = [i, i, ...most.slice(o, o + 4)]); } }
  bad = runs.length; for (const x of runs.slice(0, 40)) console.log('rows', x[0], 'to', x[1], x.slice(2).map((v) => v.toFixed(2)).join(' '));
  console.log(bad ? `${bad} runs of frames need more room` : 'every frame of every clip is inside the room given');
} finally { await b.close(); }
process.exit(bad ? 1 : 0);
