// Where the people's vertex stage goes (Adam at scale, open item 2, 14 Dec 2026): a crowd on a preset's ladder walking
// round the camera, held after it settles; every mesh of every person drawn this frame counted by kind (body, base
// layer, garments, shoes, jewellery, hair, far stand-in), with the vertices it draws (its index's range), the
// influences its skinning reads a vertex (three's 4, ADAM_SKIN8's 8, or none: posed by the workers), how its bones are
// read (three's bone texture: 4 texels a bone; a uniform array: 3 vec4), the influences its data carries a vertex
// (weights over 0), and whether it casts a shadow (its vertices drawn twice).
//   node tools/human/scale/vtxinv.mjs [--people=60] [--q=high] [--port=4583] [--secs=40]
const ROOT = new URL('../../../', import.meta.url).pathname;
const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const people = Number(opt('people', '60')), preset = opt('q', 'high'), port = Number(opt('port', '4583')), secs = Number(opt('secs', '40'));
const { launchGpuBrowser } = await import(ROOT + 'tools/human/lib.mjs');
const { createServer } = await import(ROOT + 'node_modules/vite/dist/node/index.js');
process.env.HMR = '0';
const server = await createServer({ configFile: ROOT + 'tools/vite.human.config.ts', configLoader: 'native', logLevel: 'warn', server: { port, host: '127.0.0.1', strictPort: true, hmr: false } });
await server.listen();
const browser = await launchGpuBrowser({ uncapped: true });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
  page.on('pageerror', (e) => console.log('pageerror', String(e)));
  await page.goto(`http://127.0.0.1:${port}/street-life.html?panel=0&people=${people}&level=ladder&seed=7&sounds=0&pool=4&q=${preset}`, { timeout: 900000 });
  for (;;) { const ok = await page.evaluate((n) => { const s = window.__street; return s && s.state.ready && s.people.length >= n; }, people).catch(() => false); if (ok) break; await page.waitForTimeout(1000); }
  await page.waitForTimeout(secs * 1000);
  await page.evaluate(() => { const s = window.__street; s.ladder.pick = () => {}; for (const p of s.people) { p.h.update = () => {}; p.h.see = () => p.h.seen; p.held = p.held || 'cmp'; } });
  await page.waitForTimeout(1500);
  const r = await page.evaluate(() => {
    const s = window.__street, rows = {}, levels = {};
    const kindOf = (o, h) => {
      const f = h.figure;
      if (o === f.body || o === f.bodyMesh) return 'body';
      if (o === f.baseMesh) return 'layer';
      for (let x = o; x; x = x.parent) {
        if (x.name === 'placed shoes') return 'shoes';
        if (x.name === 'far-stand-in') return 'stand-in';
        if (x === f.garments) return 'garments';
        if (x.name === 'hair' || x.name === 'body-hair') return 'hair';
        if (h.jewels && x === h.jewels.group) return 'jewels';
      }
      return 'other';
    };
    const visible = (o) => { for (let x = o; x; x = x.parent) if (!x.visible) return false; return true; };
    for (const p of s.people) {
      const h = p.h;
      if (!h.object.visible) continue;
      const lv = `L${h.ladderLevel}${h.ladderLow ? 'low' : ''}`;
      levels[lv] = (levels[lv] ?? 0) + 1;
      h.object.traverse((o) => {
        if (!o.isMesh || !visible(o) || !o.geometry) return;
        const g = o.geometry, a = g.attributes, ix = g.index;
        // (the vertices its index draws: the range of its groups / draw range, counted once)
        let n = a.position?.count ?? 0;
        if (ix) {
          const seen = new Uint8Array(n), start = g.drawRange.start, end = Math.min(ix.count, g.drawRange.start + g.drawRange.count);
          let c = 0;
          for (let i = start; i < end; i++) { const v = ix.array[i]; if (!seen[v]) { seen[v] = 1; c++; } }
          n = c;
        }
        const skinned = !!o.isSkinnedMesh, eight = skinned && !!a.skinIndex1 && !!(Array.isArray(o.material) ? o.material[0] : o.material)?.defines?.ADAM_SKIN8;
        const read = !skinned ? 0 : eight ? 8 : 4;
        const tex = skinned && !!o.skeleton?.boneTexture;
        // (the influences its data carries, by the weights over 0)
        let carried = 0, cnt = 0;
        if (skinned && a.skinWeight) {
          const w = [a.skinWeight, a.skinWeight1].filter(Boolean);
          for (let v = 0; v < a.skinWeight.count; v += 7) { let k = 0; for (const x of w) for (let j = 0; j < 4; j++) if (x.array[4 * v + j] > 0) k++; carried += k; cnt++; }
        }
        const key = `${kindOf(o, h)}|${lv}|read ${read}${tex ? ' tex' : skinned ? ' uni' : ''}`;
        const e = (rows[key] ??= { meshes: 0, verts: 0, shadowVerts: 0, carried: 0, carriedN: 0 });
        e.meshes++; e.verts += n; if (o.castShadow) e.shadowVerts += n; e.carried += carried; e.carriedN += cnt;
      });
    }
    return { rows, levels, tris: s.renderer.info.render.triangles, calls: s.renderer.info.render.calls };
  });
  console.log(`people by level ${JSON.stringify(r.levels)}; the renderer's last frame: ${r.calls} draws, ${r.tris} triangles`);
  console.log('kind|level|skinning read: meshes, vertices drawn (main), cast into the shadow, influences carried a vertex (mean)');
  const tot = {};
  for (const [k, e] of Object.entries(r.rows).sort((a, b) => b[1].verts + b[1].shadowVerts - a[1].verts - a[1].shadowVerts)) {
    console.log(`  ${k.padEnd(34)} ${String(e.meshes).padStart(4)} ${String(e.verts).padStart(8)} ${String(e.shadowVerts).padStart(8)}   ${e.carriedN ? (e.carried / e.carriedN).toFixed(2) : '-'}`);
    const kind = k.split('|')[0];
    tot[kind] = (tot[kind] ?? 0) + e.verts + e.shadowVerts;
  }
  console.log('vertex invocations a frame by kind (main + shadow):', JSON.stringify(tot));
} finally { await browser.close(); await server.close(); }
