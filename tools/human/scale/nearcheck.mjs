// Adam's near levels skinned on the GPU (src/human/gpuSkin.ts FullPalette, Quality.humanGpuSkinNear, 13 Dec 2026),
// checked in the street-life playground with everyone at one level:
//   --what=pos    each person's buffers as the GPU skins them (its street rest, the full skin's eight bones and weights
//                 a vertex, the palette's slots: the vertex stage done here in JavaScript), against the same pose asked
//                 of the workers (the body's, finished: the shoes' press; the clothes'); positions (mm) and normals
//                 (degrees), the body's feet apart, each garment apart; the palette's bones against the workers'
//   --what=look   the same pose drawn both ways (the workers', then the GPU's): a ring round each of a few people and
//                 close views (face, hands, feet, from below), saved as near-<view>-cpu.png / -gpu.png
//   node tools/human/scale/nearcheck.mjs --what=pos|look [--level=near|middle] [--people=12] [--out=<folder>] [--port=4309]
//   [--who=cebo|pumps] [--look=k] [--only=collar]  (look: those people, k of them, the views whose id has it: `collar`
//                 each shoe's collar close from six sides, above and low)
//   [--toggle=small]  (look: the small parts' shadows on, then off, the same pose: ladder.ts SMALL_SHADOWS)
//   [--toggle=twins]  (look: the shadows cast through twins, then by three's draw a group: src/human/shadowTwin.ts)
//   [--toggle=once]   (look: the pose as the page drew it, shot once, nothing changed: for an A/B across two runs)
//   [--extra=&overclear=0]  (the page's address gets it: a switch read at load, compared across two runs)
//   (--only takes a|b|c: the views whose id has any of them)
import { mkdirSync, writeFileSync } from 'node:fs';
const ROOT = new URL('../../../', import.meta.url).pathname;
const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const OUT = (opt('out', ROOT + '.cache/human-scale/near') + '/').replace(/\/+$/, '/'), what = opt('what', 'pos'), port = Number(opt('port', '4309'));
const level = opt('level', 'near'), people = Number(opt('people', '12'));
mkdirSync(OUT, { recursive: true });
const { launchGpuBrowser } = await import(ROOT + 'tools/human/lib.mjs');
const { createServer } = await import(ROOT + 'node_modules/vite/dist/node/index.js');
process.env.HMR = '0';
const server = await createServer({ configFile: ROOT + 'tools/vite.human.config.ts', configLoader: 'native', logLevel: 'warn', server: { port, host: '127.0.0.1', strictPort: true, hmr: false } });
await server.listen();
const browser = await launchGpuBrowser({ uncapped: true });
const ladder = level === 'near' ? '0/0/200/0/0' : '0/0/0/200/0';  // (the middle: by its height, see below)
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
  page.on('pageerror', (e) => console.log('pageerror', String(e)));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(m.type(), m.text().slice(0, 300)); });
  await page.goto(`http://127.0.0.1:${port}/street-life.html?panel=0&people=${people}&seed=7&sounds=0&pool=4&sharedfar=0&gpuskinnear=1&qset=humanLadder:${ladder}${opt('extra', '')}`, { timeout: 300000 });
  for (;;) { const ok = await page.evaluate((n) => { const s = window.__street; return s && s.state.ready && s.people.length >= n; }, people).catch(() => false); if (ok) break; await page.waitForTimeout(300); }
  // (the middle level's upper part is for one 60 to 110 px tall on the screen (ladder.ts): the camera stood back till
  // the crowd is about 80 px tall, and the ladder held once they are in, so the views can come close)
  if (level === 'middle') await page.evaluate(() => {
    const s = window.__street, T = s.THREE, H = s.renderer.getDrawingBufferSize(new T.Vector2()).y;
    const d = (1.7 * H) / (2 * Math.tan((s.camera.fov * Math.PI) / 360) * 80);
    s.camera.position.set(0, 1.7, d); s.controls.target.set(0, 1.1, 0); s.controls.update();
  });
  // (settled: everyone at the level, its fit and its skinned rest in, on the full palette)
  const t0 = Date.now();
  for (;;) {
    const n = await page.evaluate(() => window.__street.people.filter((p) => p.h.object.visible && p.h.figure.gpuPalette?.slots).length);
    if (n >= people || Date.now() - t0 > 60000) { console.log('on the full palette:', n, 'of', people, 'after', ((Date.now() - t0) / 1000).toFixed(1), 's'); break; }
    await page.waitForTimeout(1000);
  }
  // (--wear=<who>:<model>,...: the first person whose name or shoes have <who> (or the <who>th in the page's order,
  // which is not the same from run to run) put in that shoe model's first look, to see kinds the seed did not give (a
  // boot, a heel); the fit, its press at rest and the workers' setup come in by themselves)
  const wear = opt('wear', '');
  if (wear) {
    console.log('worn:', await page.evaluate(async (wear) => {
      const idx = await (await fetch('/data/v1/npc/shoes/index.json')).json(), s = window.__street, out = [];
      for (const w of wear.split(',')) {
        const [i, model] = w.split(':'), g = idx.shoes.find((x) => x.placed?.model === model);
        const p = /^\d+$/.test(i) ? s.people[Number(i)] : s.people.find((q) => `${q.h.dna.name} [${q.h.shoes?.shoe?.model ?? ''}]`.includes(i));
        if (!g || !p?.h.shoes) { out.push(`${w}: no ${g ? 'shoes on that person' : 'such model'}`); continue; }
        await p.h.shoes.wear(g);
        out.push(`${p.h.dna.name} ${model}`);
      }
      return out.join(', ');
    }, wear));
    // (back on the full palette with the new fit's press at rest)
    const t1 = Date.now();
    for (;;) {
      const n = await page.evaluate(() => window.__street.people.filter((p) => p.h.object.visible && p.h.figure.gpuPalette?.slots && (!p.h.shoes || p.h.restPressed === p.h.shoes.pressVersion)).length);
      if (n >= people || Date.now() - t1 > 60000) { console.log('pressed at rest:', n, 'after', ((Date.now() - t1) / 1000).toFixed(1), 's'); break; }
      await page.waitForTimeout(1000);
    }
  }
  await page.waitForTimeout(3000);
  // (held: no more poses, so both ways draw the same one)
  await page.evaluate(() => { const s = window.__street; s.ladder.pick = () => {}; for (const p of s.people) { p.h.update = () => {}; p.h.see = () => p.h.seen; p.held = p.held || 'cmp'; } });
  await page.evaluate(() => new Promise((ok) => setTimeout(ok, 500)));
  await page.evaluate(() => {
    // (the pose the GPU draws, asked of the workers: the body's (finished) and the clothes')
    window.__cpuPose = async (h) => {
      const f = h.figure, gp = f.gpuPose, street = gp.street, extra = h.extra;
      const wr = h.view?.wrinkleMask() ?? undefined;
      const [b, c] = await Promise.all([
        h.body.ask({ type: 'pose', dna: h.text, street, skin: 'full', extra }),
        h.clothes && h.view ? h.clothes.ask({ type: 'pose', street, skin: 1, extra, wrinkles: wr }) : null,
      ]);
      return { posed: b.posed, garments: c ? c.garments : [], street, extra, head: gp.head.clone(), gpuBones: gp.bones };
    };
    // (the vertex stage of BONES_GLSL / patchSkin8 done here: a geometry's rest moved by a full palette)
    window.__gpuSkin = (geo, pal) => {
      const P = geo.attributes.position.array, N = geo.attributes.normal.array, A = [geo.attributes.skinIndex, geo.attributes.skinIndex1], W = [geo.attributes.skinWeight, geo.attributes.skinWeight1], R = pal.rows;
      const n = P.length / 3, pos = new Float32Array(3 * n), nrm = new Float32Array(3 * n);
      for (let v = 0; v < n; v++) {
        const m = new Float64Array(12);
        for (let h = 0; h < 2; h++) {
          if (!A[h]) continue;
          for (let j = 0; j < 4; j++) {
            const w = W[h].array[4 * v + j];
            if (!w) continue;
            const o = 12 * A[h].array[4 * v + j];
            for (let k = 0; k < 12; k++) m[k] += w * R[o + k];
          }
        }
        const x = P[3 * v], y = P[3 * v + 1], z = P[3 * v + 2], a = N[3 * v], b = N[3 * v + 1], c = N[3 * v + 2];
        for (let r = 0; r < 3; r++) {
          pos[3 * v + r] = m[4 * r] * x + m[4 * r + 1] * y + m[4 * r + 2] * z + m[4 * r + 3];
          nrm[3 * v + r] = m[4 * r] * a + m[4 * r + 1] * b + m[4 * r + 2] * c;
        }
      }
      return { pos, nrm };
    };
  });
  if (what === 'pos') await pos(page); else if (what === 'collar') await collar(page); else await look(page);
} finally { await browser.close(); await server.close(); }

async function pos(page) {
  const r = await page.evaluate(async () => {
    const q = (a, p) => { if (!a.length) return 0; const s = Float64Array.from(a).sort(); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
    const cmp = (A, An, B, Bn, only) => {
      const d = [], ang = [];
      const n = A.length / 3;
      for (let v = 0; v < n; v++) {
        if (only && !only.has(v)) continue;
        const dx = A[3 * v] - B[3 * v], dy = A[3 * v + 1] - B[3 * v + 1], dz = A[3 * v + 2] - B[3 * v + 2];
        d.push(1000 * Math.hypot(dx, dy, dz));
        const a = Math.hypot(An[3 * v], An[3 * v + 1], An[3 * v + 2]), b = Math.hypot(Bn[3 * v], Bn[3 * v + 1], Bn[3 * v + 2]);
        if (a > 0 && b > 0) ang.push(Math.acos(Math.max(-1, Math.min(1, (An[3 * v] * Bn[3 * v] + An[3 * v + 1] * Bn[3 * v + 1] + An[3 * v + 2] * Bn[3 * v + 2]) / (a * b)))) * 180 / Math.PI);
      }
      return { n: d.length, p50: q(d, 0.5), p99: q(d, 0.99), max: q(d, 1), a50: q(ang, 0.5), a99: q(ang, 0.99), amax: q(ang, 1) };
    };
    const out = [];
    for (const p of window.__street.people) {
      const h = p.h, f = h.figure, pal = f.gpuPalette;
      if (!pal?.slots || !h.object.visible) { out.push({ name: h.dna.name, skipped: pal ? 'street palette' : 'not on the GPU', level: h.form }); continue; }
      const cpu = await window.__cpuPose(h);
      const g = f.geo, gpu = window.__gpuSkin(g, pal);
      // (the palette's bones against the pose's: every slot's 12)
      let bonesOff = 0;
      for (let s = 0; s < pal.slots.n; s++) for (let k = 0; k < 12; k++) bonesOff = Math.max(bonesOff, Math.abs(pal.rows[12 * s + k] - cpu.posed.bones[12 * pal.slots.bone[s] + k]));
      const shoes = h.shoes?.press();
      const feet = shoes ? new Set([...shoes.feet[0], ...shoes.feet[1]]) : null;
      const body = cmp(gpu.pos, gpu.nrm, cpu.posed.position, cpu.posed.normal, null);
      const foot = feet ? cmp(gpu.pos, gpu.nrm, cpu.posed.position, cpu.posed.normal, feet) : null;
      // (the feet's vertices left showing: on a triangle the shoes' hide does not take)
      let shown = null;
      if (feet && f.shoeHide && f.fullIndex) {
        const m = f.shoeHide, ix = f.fullIndex, on = new Set();
        for (let t = 0; t < ix.length / 3; t++) {
          if ((m[t >>> 5] >>> (t & 31)) & 1) continue;
          for (let k = 0; k < 3; k++) if (feet.has(ix[3 * t + k])) on.add(ix[3 * t + k]);
        }
        shown = cmp(gpu.pos, gpu.nrm, cpu.posed.position, cpu.posed.normal, on);
      }
      const gs = (h.view?.drawn ?? []).map((d, i) => {
        const c = cpu.garments[i];
        if (!c || !d.geo.attributes.skinIndex1) return { id: d.id ?? i, skipped: !c ? 'no pose' : 'not on the full skin' };
        const s = window.__gpuSkin(d.geo, pal);
        if (s.pos.length !== c.positions.length) return { id: d.id ?? i, skipped: `lengths ${s.pos.length} ${c.positions.length}` };
        return { id: d.item?.id ?? d.id ?? i, ...cmp(s.pos, s.nrm, c.positions, c.normals, null) };
      });
      // (the body's vertices most apart, where they are: in the shoes' feet or legs, hidden or shown, their heaviest
      // bones, their move by the rest's press)
      const legs = shoes ? new Set([...shoes.legs[0], ...shoes.legs[1]]) : new Set();
      const hiddenV = new Set();
      if (f.shoeHide && f.fullIndex) { const m = f.shoeHide, ix = f.fullIndex; for (let t = 0; t < ix.length / 3; t++) if ((m[t >>> 5] >>> (t & 31)) & 1) for (let k = 0; k < 3; k++) hiddenV.add(ix[3 * t + k]); }
      const P = cpu.posed.position, dist = [];
      for (let v = 0; v < P.length / 3; v++) dist.push([1000 * Math.hypot(gpu.pos[3 * v] - P[3 * v], gpu.pos[3 * v + 1] - P[3 * v + 1], gpu.pos[3 * v + 2] - P[3 * v + 2]), v]);
      dist.sort((x, y) => y[0] - x[0]);
      const names = h.info?.bones?.map((b) => b.name ?? b) ?? [], A = [g.attributes.skinIndex, g.attributes.skinIndex1], W = [g.attributes.skinWeight, g.attributes.skinWeight1];
      const rp = h.restPress, moved = rp ? new Map(Array.from(rp.moved, (v, i) => [v, 1000 * Math.hypot(rp.moves[3 * i], rp.moves[3 * i + 1], rp.moves[3 * i + 2])])) : new Map();
      const worst = dist.slice(0, 8).map(([mm, v]) => {
        const bw = [];
        for (let hh = 0; hh < 2; hh++) for (let j = 0; j < 4; j++) { const w = W[hh].array[4 * v + j]; if (w > 0.02) bw.push(`${names[pal.slots.bone[A[hh].array[4 * v + j]]] ?? pal.slots.bone[A[hh].array[4 * v + j]]} ${w.toFixed(2)}`); }
        return `v${v} ${mm.toFixed(1)} mm y ${(P[3 * v + 1]).toFixed(3)} ${feet?.has(v) ? 'foot' : legs.has(v) ? 'leg' : 'body'} ${hiddenV.has(v) ? 'hidden' : 'shown'} moved ${(moved.get(v) ?? 0).toFixed(1)} mm [${bw.join(', ')}]`;
      });
      out.push({ name: h.dna.name, level: h.form, slots: pal.slots.n, bonesOff, body, foot, shown, shoe: h.shoes?.shoe?.model ?? null, garments: gs, worst });
    }
    return out;
  });
  writeFileSync(OUT + `pos-${level}.json`, JSON.stringify(r, null, 1));
  const f = (x) => x.toFixed(4), a = (x) => x.toFixed(2);
  for (const p of r) {
    if (p.skipped) { console.log(p.name, 'skipped:', p.skipped, p.level); continue; }
    console.log(`${p.name} (${p.level}, ${p.slots} slots, bones off ${p.bonesOff.toExponential(2)}): body mm p50 ${f(p.body.p50)} p99 ${f(p.body.p99)} max ${f(p.body.max)}, deg p50 ${a(p.body.a50)} p99 ${a(p.body.a99)} max ${a(p.body.amax)}` + (p.foot ? `; feet (${p.foot.n}) mm p99 ${f(p.foot.p99)} max ${f(p.foot.max)}` : '') + (p.shown ? `; feet showing (${p.shown.n}) mm p99 ${f(p.shown.p99)} max ${f(p.shown.max)}` : '') + ` [${p.shoe}]`);
    if (opt('worst', '0') === '1') for (const w of p.worst) console.log('     ', w);
    for (const g of p.garments) console.log('   ', g.id, g.skipped ? `skipped: ${g.skipped}` : `mm p50 ${f(g.p50)} p99 ${f(g.p99)} max ${f(g.max)}, deg p50 ${a(g.a50)} p99 ${a(g.a99)} max ${a(g.amax)}`);
  }
}

// (--what=collar: the skin at the shoes' edges measured on `--poses=N` poses (the people let walk on a little between
// them), both ways: drawn skin out through a shoe's side wall at a height the shoe has one (a wall: the shoe out that
// side by 0.35 of its inside's width or more there, not a tongue or laces across its middle), or past its closed toe
// or back, 0.3 to 10 mm (a sliver over the shoe: `out`), and skin the hide takes out that is not in the shoe (with
// 0.5 mm out and 2 mm over its top still in: a gap, `gap`), in mm² of skin, each triangle at 15 points, in the shoe's
// frame by its hide maps (shoe.ts HIDE_MAPS; a boot's shaft by its weights). The workers' with the hide drawn (the
// fit's first pose's) and with the pose's own; the GPU's with the hide drawn)
async function collar(page) {
  const poses = Number(opt('poses', '4')), all = [];
  for (let s = 0; s < poses; s++) {
    if (s) {
      await page.evaluate(() => { for (const p of window.__street.people) delete p.h.update; });
      await page.waitForTimeout(500 + 400 * s);
      await page.evaluate(() => { for (const p of window.__street.people) p.h.update = () => {}; });
      await page.waitForTimeout(1500);
    }
    const r = await page.evaluate(async ([s, root, who]) => {
      const S = await import(`/@fs${root}src/human/wardrobe/shoes/shoe.ts`), HN = S.HIDE_N, N = HN * HN;
      const cell = (u, lo, hi) => { const i = Math.floor(((u - lo) / (hi - lo)) * HN); return i < 0 || i >= HN ? -1 : i; };
      // (how far a point in the shoe's frame is out through its walls at its height, -1 not; and whether it is over the
      // shoe's top there or out of its walls (in an opening it is neither): the shoe's own units)
      let along = false;
      const outOf = (hide, box, m, q) => {
        along = false;
        const ix = cell(q[0], box.lo[0], box.hi[0]), iy = cell(q[1], box.lo[1], box.hi[1]), iz = cell(q[2], box.lo[2], box.hi[2]);
        let d = -1;
        if (iy >= 0 && iz >= 0) {
          const px = hide[2 * N + iy * HN + iz], nx = hide[3 * N + iy * HN + iz], st = Math.max(0, Math.min(S.STATIONS - 1, Math.round((q[2] / m.size[2]) * S.STATIONS - 0.5)));
          const c = m.innerMid[st], wide = Math.max(0, m.innerWidth[st]);
          if (px > nx && px > c + 0.35 * wide && q[0] > c) d = Math.max(d, q[0] - px);
          if (px > nx && nx < c - 0.35 * wide && q[0] < c) d = Math.max(d, nx - q[0]);
        }
        if (iy >= 0 && ix >= 0) {
          const pz = hide[4 * N + ix * HN + iy], nz = hide[5 * N + ix * HN + iy];
          const f = m.front !== null && q[2] > m.front && pz > nz ? q[2] - pz : -1, b = m.back !== null && q[2] < 0.3 * m.size[2] && pz > nz ? nz - q[2] : -1;
          if (f > d || b > d) along = true;
          d = Math.max(d, f, b);
        }
        return d;
      };
      const out = [];
      for (const p of window.__street.people) {
        const h = p.h, f = h.figure, pal = f.gpuPalette, pr = h.shoes?.press();
        if (!pal?.slots || !h.object.visible || !pr || !f.shoeHide || !f.fullIndex) { out.push({ s, name: h.dna.name, shoe: h.shoes?.shoe?.model, skipped: !pal?.slots ? 'not on the full palette' : !h.object.visible ? 'not shown' : !pr ? 'no press' : 'no hide' }); continue; }
        const gp = f.gpuPose, { W, V } = S.shoeMaps(pr, gp.street, gp.bones), ix = f.fullIndex, nt = ix.length / 3;
        const gpu = window.__gpuSkin(f.geo, pal).pos, c = await window.__cpuPose(h), cpu = c.posed.position, own = c.posed.finished?.shoeHide ?? null;
        // (each leg's vertex: its side and its place in the press's lists, for the shaft's weight)
        const side = new Int8Array(gpu.length / 3).fill(-1), at = new Int32Array(gpu.length / 3);
        for (let k = 0; k < 2; k++) pr.legs[k].forEach((v, i) => { side[v] = k; at[v] = i; });
        const inv = [S.invert(W[0]), S.invert(W[1])];
        const dump = who && `${h.dna.name} [${h.shoes.shoe?.model}]`.includes(who);
        const measure = (P, mask) => {
          const o = { out: 0, gap: 0, outMax: 0, pts: dump ? [] : undefined };
          for (let t = 0; t < nt; t++) {
            const a = ix[3 * t], b = ix[3 * t + 1], cc = ix[3 * t + 2], k = side[a];
            if (k < 0 || side[b] !== k || side[cc] !== k) continue;
            const hid = (mask[t >>> 5] >>> (t & 31)) & 1, hide = pr.sides[k].hide, box = pr.sides[k].data.hide;
            const A = [P[3 * a], P[3 * a + 1], P[3 * a + 2]], B = [P[3 * b], P[3 * b + 1], P[3 * b + 2]], C = [P[3 * cc], P[3 * cc + 1], P[3 * cc + 2]];
            const area = 1e6 * 0.5 * Math.hypot((B[1] - A[1]) * (C[2] - A[2]) - (B[2] - A[2]) * (C[1] - A[1]), (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]), (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0])) / 15;
            const ws = pr.shaft ? [pr.shaft.w[k][at[a]], pr.shaft.w[k][at[b]], pr.shaft.w[k][at[cc]]] : null;
            for (let i = 0; i <= 4; i++) for (let j = 0; i + j <= 4; j++) {
              const u = i / 4, v = j / 4, w = 1 - u - v, x = [0, 1, 2].map((r) => u * A[r] + v * B[r] + w * C[r]);
              const sw = ws ? u * ws[0] + v * ws[1] + w * ws[2] : 0, M = sw <= 0 ? inv[k] : S.invert(S.blend(W[k], V[k], Math.min(1, sw)));
              const q = S.apply(M, x), d = outOf(hide, box, pr.measures, q) * pr.scale * 1000;
              if (!hid && d > 0.3 && d < 10) { o.out += area; o.outMax = Math.max(o.outMax, d); }
              if (hid && !S.inside(hide, box, q, 0.0005 / pr.scale, 0.002 / pr.scale)) o.gap += area;
              // (--dump=<who>: each point counted, in its shoe's box (0 to 1), how far, whether by the front or back)
              if (o.pts && d > 0.3 && (hid || d < 10) && o.pts.length < 20000) o.pts.push([k, hid, +d.toFixed(2), along ? 1 : 0, ...[0, 1, 2].map((r) => +((q[r] - box.lo[r]) / (box.hi[r] - box.lo[r])).toFixed(3)), t]);
            }
          }
          return o;
        };
        out.push({ s, name: h.dna.name, shoe: h.shoes.shoe?.model, gpu: measure(gpu, f.shoeHide), cpu: measure(cpu, f.shoeHide), cpuOwn: own ? measure(cpu, own) : null });
      }
      return out;
    }, [s, ROOT, opt('dump', '')]);
    all.push(...r);
    for (const x of r) if (x.skipped) console.log(`pose ${x.s} ${x.name} [${x.shoe}]: skipped, ${x.skipped}`); else console.log(`pose ${x.s} ${x.name} [${x.shoe}]: GPU out ${x.gpu.out.toFixed(1)} mm² (to ${x.gpu.outMax.toFixed(1)} mm) gap ${x.gpu.gap.toFixed(1)}; workers out ${x.cpu.out.toFixed(1)} (to ${x.cpu.outMax.toFixed(1)}) gap ${x.cpu.gap.toFixed(1)}` + (x.cpuOwn ? `; workers, own hide, out ${x.cpuOwn.out.toFixed(1)} gap ${x.cpuOwn.gap.toFixed(1)}` : ''));
  }
  writeFileSync(OUT + `collar-${level}.json`, JSON.stringify(all, null, 1));
}

async function look(page) {
  // (the people nearest the middle, each from round about, close at its face, hands and feet, and from below)
  const views = await page.evaluate(([k, who]) => {
    const s = window.__street, T = s.THREE, c = new T.Vector3(); let n = 0;
    const on = s.people.filter((p) => p.h.object.visible && p.h.figure.gpuPalette?.slots);
    for (const p of on) { c.add(p.h.object.getWorldPosition(new T.Vector3())); n++; }
    c.divideScalar(Math.max(1, n));
    // (--who=<text>: only those whose name or shoes have it)
    const near = on.filter((p) => !who || who.split('|').some((w) => `${p.h.dna.name} [${p.h.shoes?.shoe?.model ?? ''}]`.includes(w))).map((p) => ({ p, at: p.h.object.getWorldPosition(new T.Vector3()) })).sort((a, b) => a.at.distanceTo(c) - b.at.distanceTo(c)).slice(0, k);
    const v = [];
    near.forEach(({ p, at }, i) => {
      const yaw = p.h.object.getWorldQuaternion(new T.Quaternion()), fwd = new T.Vector3(0, 0, 1).applyQuaternion(yaw); fwd.y = 0; fwd.normalize();
      const side = new T.Vector3(fwd.z, 0, -fwd.x);
      const P = (d, s2, y) => [at.x + fwd.x * d + side.x * s2, y, at.z + fwd.z * d + side.z * s2];
      for (let k2 = 0; k2 < 8; k2++) { const a = k2 * Math.PI / 4, d = 2.4; v.push({ id: `p${i}-ring${k2}`, p: P(d * Math.cos(a), d * Math.sin(a), 1.25), t: [at.x, 0.95, at.z] }); }
      // (the face's views at the eyes, wherever the pose holds the head: the eyes' vertices skinned here, as the GPU does)
      const f = p.h.figure, g = f.geo, eye = g.attributes.aEye?.array, sk = window.__gpuSkin(g, f.gpuPalette), e = new T.Vector3(); let ne = 0;
      if (eye) for (let k2 = 0; k2 < eye.length; k2++) if (eye[k2] > 0.5) { e.x += sk.pos[3 * k2]; e.y += sk.pos[3 * k2 + 1]; e.z += sk.pos[3 * k2 + 2]; ne++; }
      if (ne) e.divideScalar(ne).applyMatrix4(f.body.matrixWorld); else e.set(at.x, 1.6, at.z);
      const F = (d, s2, y) => [e.x + fwd.x * d + side.x * s2, y, e.z + fwd.z * d + side.z * s2];
      v.push({ id: `p${i}-face`, p: F(0.45, 0.08, e.y + 0.03), t: [e.x, e.y - 0.03, e.z] });
      v.push({ id: `p${i}-faceside`, p: F(0.2, 0.42, e.y + 0.02), t: [e.x, e.y - 0.03, e.z] });
      v.push({ id: `p${i}-who`, who: `${p.h.dna.name} [${p.h.shoes?.shoe?.model ?? 'no shoes'}]` });
      v.push({ id: `p${i}-hands`, p: P(0.9, 0.5, 1.0), t: [at.x, 0.95, at.z] });
      v.push({ id: `p${i}-feet`, p: P(0.9, 0.35, 0.35), t: [at.x, 0.08, at.z] });
      v.push({ id: `p${i}-feetback`, p: P(-0.9, -0.3, 0.3), t: [at.x, 0.08, at.z] });
      v.push({ id: `p${i}-feetside`, p: P(0.1, 0.6, 0.25), t: [at.x, 0.1, at.z] });
      v.push({ id: `p${i}-feetside2`, p: P(-0.1, -0.6, 0.25), t: [at.x, 0.1, at.z] });
      // (each shoe's collar close: six round it, from above and from low, aimed at the skin's edge with the shoe, the
      // feet's vertices on both a hidden and a drawn triangle and 5 cm up or more, skinned here as the GPU does)
      const pr = p.h.shoes?.press(), m = f.shoeHide, ix = f.fullIndex;
      if (pr && m && ix) {
        const hid = new Uint8Array(sk.pos.length / 3), drawn = new Uint8Array(sk.pos.length / 3);
        for (let t = 0; t < ix.length / 3; t++) { const o = (m[t >>> 5] >>> (t & 31)) & 1 ? hid : drawn; o[ix[3 * t]] = o[ix[3 * t + 1]] = o[ix[3 * t + 2]] = 1; }
        for (let k2 = 0; k2 < 2; k2++) {
          const ce = new T.Vector3(); let nc = 0;
          for (const vx of pr.feet[k2]) if (hid[vx] && drawn[vx] && sk.pos[3 * vx + 1] > 0.05) { ce.x += sk.pos[3 * vx]; ce.y += sk.pos[3 * vx + 1]; ce.z += sk.pos[3 * vx + 2]; nc++; }
          if (!nc) continue;
          ce.divideScalar(nc).applyMatrix4(f.body.matrixWorld);
          const C = (d, s2, y) => [ce.x + fwd.x * d + side.x * s2, y, ce.z + fwd.z * d + side.z * s2], side2 = k2 ? 'R' : 'L';
          for (let k3 = 0; k3 < 6; k3++) { const a = k3 * Math.PI / 3, d = 0.32; v.push({ id: `p${i}-collar${side2}${k3}`, p: C(d * Math.cos(a), d * Math.sin(a), ce.y + 0.07), t: [ce.x, ce.y, ce.z] }); }
          v.push({ id: `p${i}-collar${side2}top`, p: C(0.08, 0.03, ce.y + 0.4), t: [ce.x, ce.y - 0.02, ce.z] });
          v.push({ id: `p${i}-collar${side2}low`, p: C(0.22, (k2 ? -1 : 1) * 0.12, 0.03), t: [ce.x, ce.y, ce.z] });
        }
      }
      v.push({ id: `p${i}-below`, p: P(0.7, 0.4, 0.12), t: [at.x, 1.2, at.z] });
      v.push({ id: `p${i}-above`, p: P(0.6, 0.2, 2.9), t: [at.x, 1.0, at.z] });
    });
    v.push({ id: 'all', p: [c.x + 7, 2.2, c.z + 7], t: [c.x, 0.9, c.z] });
    return v;
  }, [Number(opt('look', '3')), opt('who', '')]);
  // (--only=<text>: the views whose id has it; --shadows=0: drawn with no shadows, to tell a shadow's difference)
  for (const v of views.filter((x) => x.who)) console.log(v.id.replace('-who', ''), v.who);
  views.splice(0, views.length, ...views.filter((x) => !x.who));
  const only = opt('only', ''); if (only) views.splice(0, views.length, ...views.filter((v) => only.split('|').some((o) => v.id.includes(o))));
  if (opt('shadows', '1') === '0') await page.evaluate(() => { window.__street.scene.traverse((o) => { if (o.isLight) o.castShadow = false; }); });
  // (--debug=<glsl>: the eyes' fragment ends by showing it, a vec3, to find what differs between the two ways)
  const dbg = opt('debug', '');
  if (dbg) await page.evaluate((dbg) => {
    for (const p of window.__street.people) {
      const f = p.h.figure, k = f.parts.findIndex((x) => x.kind === 'eyes'), m = k >= 0 ? f.partMats[k] : null;
      if (!m || m.__dbg) continue;
      const before = m.onBeforeCompile, key = m.customProgramCacheKey();
      m.onBeforeCompile = (sh, r) => { before.call(m, sh, r); sh.fragmentShader = sh.fragmentShader.replace(/}\s*$/, `\tgl_FragColor = vec4(${dbg}, 1.0);\n}`); };
      m.customProgramCacheKey = () => key + '-dbg';
      m.__dbg = true; m.needsUpdate = true;
    }
  }, dbg);
  const shoot = async (suffix) => {
    for (const v of views) {
      await page.evaluate((v) => { const s = window.__street; s.camera.position.set(...v.p); s.controls.target.set(...v.t); s.camera.lookAt(...v.t); s.controls.update(); }, v);
      await page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(ok)))));
      await page.screenshot({ path: OUT + `${level}-${v.id}-${suffix}.png`, timeout: 300000 });
    }
  };
  // (--toggle=once: the pose as the page drew it, shot once)
  if (opt('toggle', '') === 'once') {
    await shoot('as');
    writeFileSync(OUT + `${level}-views.json`, JSON.stringify(views));
    return;
  }
  // (--toggle=small: the same pose with the small parts casting shadows (the base layer, the jewellery: ladder.ts
  // SMALL_SHADOWS) and then without, nothing else changed between the two)
  if (opt('toggle', '') === 'small') {
    const cast = (on) => page.evaluate((on) => { for (const p of window.__street.people) { p.h.figure.baseMesh.castShadow = on; p.h.jewels?.castShadows(on); } }, on);
    await cast(true);
    await shoot('on');
    await cast(false);
    await shoot('off');
    writeFileSync(OUT + `${level}-views.json`, JSON.stringify(views));
    return;
  }
  // (--toggle=twins: the same pose cast through shadow twins (src/human/shadowTwin.ts) and then by three's draw a group,
  // the twins held off: the shadows should be the same to the pixel)
  if (opt('toggle', '') === 'twins') {
    const n = await page.evaluate(() => { let n = 0; for (const p of window.__street.people) n += p.h.twins?.twins.size ?? 0; return n; });
    console.log('twins:', n);
    await shoot('on');
    await page.evaluate(() => {
      for (const p of window.__street.people) {
        const tw = p.h.twins; if (!tw) continue;
        tw.frame = () => {};
        for (const [m, t] of tw.twins) { t.castShadow = false; m.castShadow = t.wanted; }
      }
    });
    await shoot('off');
    writeFileSync(OUT + `${level}-views.json`, JSON.stringify(views));
    return;
  }
  // (--toggle=resthide: the GPU's pose drawn with the hide made with its press at rest (placed.ts pressRest, as since
  // 14 Dec 2026), then with the hide the workers make for this pose (what a fit kept when a walking pose was drawn
  // before the press at rest came in): the triangles the two differ by printed a person)
  if (opt('toggle', '') === 'resthide') {
    const set = (which) => page.evaluate(async (which) => {
      const out = [];
      for (const p of window.__street.people) {
        const h = p.h, f = h.figure;
        if (!f.gpuPalette?.slots || !h.object.visible || !h.restPress?.hide) continue;
        const own = which === 'rest' ? h.restPress.hide : (await window.__cpuPose(h)).posed.finished?.shoeHide;
        if (!own) continue;
        let n = 0; for (let i = 0; i < own.length; i++) { let x = own[i] ^ h.restPress.hide[i]; while (x) { n += x & 1; x >>>= 1; } }
        f.setShoeHide(own);
        out.push(`${h.dna.name} [${h.shoes?.shoe?.model}]: ${n} triangles' hide differ`);
      }
      return out;
    }, which);
    await set('rest');
    await shoot('rest');
    for (const l of await set('walk')) console.log(l);
    await shoot('walk');
    writeFileSync(OUT + `${level}-views.json`, JSON.stringify(views));
    return;
  }
  // (the workers' pose first, drawn as the CPU path draws it; then the GPU's again, the same pose)
  const held = await page.evaluate(async () => {
    const out = [];
    window.__held = [];
    for (const p of window.__street.people) {
      const h = p.h, f = h.figure;
      if (!f.gpuPalette?.slots || !h.object.visible) continue;
      const c = await window.__cpuPose(h);
      window.__held.push({ h, c });
      const pose = { position: c.posed.position, normal: c.posed.normal, head: c.head, hair: 'follow', street: c.street, bones: c.posed.bones, finished: c.posed.finished };
      f.setPosed(pose);
      h.view.setPosed(c.garments);
      out.push(h.dna.name);
    }
    return out;
  });
  console.log('drawn by the workers:', held.length);
  await shoot('cpu');
  const back = await page.evaluate(async () => {
    let n = 0;
    // (back on the GPU: its street rest asked again, which comes in a moment: tried until it takes)
    for (const { h, c } of window.__held) {
      const r = await h.body.ask({ type: 'bones', dna: h.text, street: c.street, extra: c.extra });
      for (let k = 0; k < 50; k++) {
        if (h.nearPosed(c.street, c.head, r.bones)) { n++; break; }
        await new Promise((ok) => setTimeout(ok, 200));
      }
    }
    return n;
  });
  console.log('drawn by the GPU again:', back);
  await shoot('gpu');
  writeFileSync(OUT + `${level}-views.json`, JSON.stringify(views));
}
