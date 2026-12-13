// Adam's near levels skinned on the GPU (src/human/gpuSkin.ts FullPalette, Quality.humanGpuSkinNear, 13 Dec 2026),
// checked in the street-life playground with everyone at one level:
//   --what=pos    each person's buffers as the GPU skins them (its street rest, the full skin's eight bones and weights
//                 a vertex, the palette's slots: the vertex stage done here in JavaScript), against the same pose asked
//                 of the workers (the body's, finished: the shoes' press; the clothes'); positions (mm) and normals
//                 (degrees), the body's feet apart, each garment apart; the palette's bones against the workers'
//   --what=look   the same pose drawn both ways (the workers', then the GPU's): a ring round each of a few people and
//                 close views (face, hands, feet, from below), saved as near-<view>-cpu.png / -gpu.png
//   node tools/human/scale/nearcheck.mjs --what=pos|look [--level=near|middle] [--people=12] [--out=<folder>] [--port=4309]
//   [--toggle=small]  (look: the small parts' shadows on, then off, the same pose: ladder.ts SMALL_SHADOWS)
//   [--toggle=twins]  (look: the shadows cast through twins, then by three's draw a group: src/human/shadowTwin.ts)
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
  await page.goto(`http://127.0.0.1:${port}/street-life.html?panel=0&people=${people}&seed=7&sounds=0&pool=4&sharedfar=0&gpuskinnear=1&qset=humanLadder:${ladder}`);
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
  if (what === 'pos') await pos(page); else await look(page);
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
      v.push({ id: `p${i}-below`, p: P(0.7, 0.4, 0.12), t: [at.x, 1.2, at.z] });
      v.push({ id: `p${i}-above`, p: P(0.6, 0.2, 2.9), t: [at.x, 1.0, at.z] });
    });
    v.push({ id: 'all', p: [c.x + 7, 2.2, c.z + 7], t: [c.x, 0.9, c.z] });
    return v;
  }, [Number(opt('look', '3')), opt('who', '')]);
  // (--only=<text>: the views whose id has it; --shadows=0: drawn with no shadows, to tell a shadow's difference)
  for (const v of views.filter((x) => x.who)) console.log(v.id.replace('-who', ''), v.who);
  views.splice(0, views.length, ...views.filter((x) => !x.who));
  const only = opt('only', ''); if (only) views.splice(0, views.length, ...views.filter((v) => v.id.includes(only)));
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
      await page.screenshot({ path: OUT + `${level}-${v.id}-${suffix}.png` });
    }
  };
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
