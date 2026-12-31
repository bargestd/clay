// The proof that the core's list leaves out only what nobody can see (src/core/scene, Quality.seen; CLAUDE.md "The core decides what runs" 6): at each place, turned all round and then walked,
// the same moment is drawn with everything in and with what the core leaves out, and the two pictures are held against each other (and the same picture against itself: water, sky). Where they
// differ, what was left out is put back one by one and named.
//   node tools/core/seen.mjs [--q=high] [--at=street,makola,nima,mall,low] [--turns=8] [--steps=12] [--size=960x540] [--qset=..] [--extra=night=1] [--shots=DIR]
import { mkdirSync, writeFileSync } from 'node:fs';
import { launchGpuBrowser, waitForApp } from '../lib.mjs';
import { CITY, TURNER } from '../perf/waste.mjs';
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, q = arg('q', 'high'), [w, h] = arg('size', '960x540').split('x').map(Number), dir = arg('shots', '');
if (dir) mkdirSync(dir, { recursive: true });
const b = await launchGpuBrowser(); let bad = 0, views = 0;
try {
  const p = await b.newPage({ viewport: { width: w, height: h } }); await p.route('**/__world**', (r) => (r.request().method() === 'GET' ? r.continue() : r.abort()));
  p.on('pageerror', (e) => { bad++; console.log('page error', e.message.slice(0, 300)); }); p.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load/.test(m.text())) console.log('console', m.text().slice(0, 300)); });
  await p.goto(`${arg('url', 'http://127.0.0.1:5271/')}?harness=1&q=${q}&qset=sounds:0,engineVoices:0,sfxVoices:0${arg('qset', '') ? ',' + arg('qset', '') : ''}${arg('extra', '') ? '&' + arg('extra', '') : ''}`); await waitForApp(p); await p.evaluate(TURNER);
  for (const at of arg('at', 'street,makola,nima,mall,low').split(',')) {
    const look = () => p.evaluate(([at, c]) => { const V = window.__accra; if (c) V.look(...c); else if (!V.goto(at, 'low')) throw new Error(`no such place: ${at}`); }, [at, CITY[at] ?? null]);
    await look(); await p.evaluate(() => window.__accra.idle(20000)); await look(); await p.waitForTimeout(1000);
    const { rows: got, proven } = await p.evaluate(async ([turns, steps, pics]) => {
      // (Low and Medium have no light chain: the scene drawn as main.ts draws it there)
      async function plain() {
        const { renderer, scene } = window.__accra.mall().h, { mainCull } = await import('/src/render/mainCull.ts'), was = renderer.renderBufferDirect; let camera = null;
        renderer.renderBufferDirect = function (c, sc, ...a) { if (!camera && sc === scene && c.isPerspectiveCamera) camera = c; return was.call(this, c, sc, ...a); };
        for (let i = 0; i < 60 && !camera; i++) await new Promise((r) => requestAnimationFrame(() => r())); renderer.renderBufferDirect = was;
        return { o: { renderer, scene, camera }, render() { mainCull.begin(scene, camera); renderer.render(scene, camera); mainCull.end(); } };
      }
      const V = window.__accra, L = V.lighting ?? await plain(), R = L.o.renderer, gl = R.getContext(), cam = L.o.camera, { drawn } = await import('/src/core/scene/index.ts'), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, U = cam.up.clone().set(0, 1, 0);
      if (!drawn.on) throw new Error('the list is off');
      const frame = () => new Promise((r) => requestAnimationFrame(() => r())), buf = [0, 1, 2, 3, 4].map(() => new Uint8Array(W * H * 4));
      const shot = (k) => { L.render(0); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, buf[k]); return buf[k]; };
      const LEAST = 3; let proven = 0;
      const name = (o) => { let s = ''; for (let x = o; x && x !== L.o.scene; x = x.parent) s = `${x.name || x.type}${s ? '/' + s : ''}`; return s; }, real = drawn.look, rows = [];
      const jpg = (u) => { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), d = x.createImageData(W, H); for (let y = 0; y < H; y++) d.data.set(u.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4); for (let i = 3; i < d.data.length; i += 4) d.data[i] = 255; x.putImageData(d, 0, 0); return c.toDataURL('image/jpeg', 0.85); };
      const judge = async (what) => {
        // (a pixel counts where the picture without them differs from the one before it and the one after it, and those two are the same there: the sky and the wind go on between them)
        // the clock and the sky stand still meanwhile; and the control: the same count with nothing left out
        const T = performance.now(), sky = L.vsky, sun = L.shadow; if (sun) sun.stagger = false; performance.now = () => T; if (sky) { sky.render = () => {}; sky.update = () => {}; } if (L.probe) L.probe.step = () => {};
        drawn.enabled = false; shot(0); shot(0); const a2 = shot(0), ctl = shot(4); drawn.enabled = true; const c = shot(2), st = drawn.stats(), dim = drawn.last.none, near = drawn.last.near; drawn.enabled = false; const a3 = shot(1); drawn.enabled = true;
        const F = []; let noise = 0, none = 0; for (let i = 0; i < c.length; i += 4) { const d = (a, b) => Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])); if (d(a2, a3) > 3) noise++; else if (d(a2, ctl) > 10) none++; else if (d(a2, c) > 10 && d(a3, c) > 10) F.push(i); }
        // (and once a place that the test can fail: some of what is seen is left out too, and it must show)
        if (!proven) { const kept = []; drawn.look = function (cm, hide) { const s = new Set(); real.call(this, cm, (o) => { s.add(o); hide(o); }); this.each((o, how) => { if (how !== 'always' && o.visible && !s.has(o) && !o.children.length && kept.length < 40) { kept.push(o); hide(o); } }); }; const u = shot(3); delete drawn.look; for (let i = 0; i < u.length; i += 4) if (Math.abs(a2[i] - u[i]) > 10) proven++; if (proven < 200) throw new Error(`the test cannot fail: ${kept.length} seen things left out changed ${proven} pixels`); drawn.enabled = true; }
        const off = F.length, r = { what, noise, none, off, out: st.out, judged: st.judged, inView: st.inView, hidden: st.hidden, keep: st.keepUs, look: st.lookUs, dim, near, who: [] };
        if (off > LEAST) { // which of them it is: a few at a time left out, then alone
          // (the shadows drawn whole meanwhile, or what they do wrong is laid to everything)
          drawn.shade = () => null;
          const out = []; drawn.look = function (cm, hide) { real.call(this, cm, (o) => { out.push(o); hide(o); }); }; shot(3);
          const without = (l) => { const s = new Set(l); drawn.look = function (cm, hide) { for (const o of s) if (o.visible) hide(o); }; const u = shot(3); let k = 0; for (const i of F) if (Math.abs(a2[i] - u[i]) > 10 || Math.abs(a2[i + 1] - u[i + 1]) > 10 || Math.abs(a2[i + 2] - u[i + 2]) > 10) k++; return k; };
          const dig = (l, d) => { const n = without(l); if (n <= 3) return; if (l.length === 1) { r.who.push([name(l[0]), n]); return; } if (r.who.length > 14 || d > 14) return; const m = l.length >> 1; dig(l.slice(0, m), d + 1); dig(l.slice(m), d + 1); };
          dig(out, 0); delete drawn.look; delete drawn.shade;
          // (or of the shadows: which caster, of which cascade)
          const shade = drawn.shade, off = []; drawn.shade = function (...a) { const s = shade.apply(this, a); if (s) this.unshaded.forEach((l, i) => l.forEach((o) => off.push([i, o]))); return s; }; shot(3); const all = off.slice(), lists = drawn.unshaded.map((l) => l.slice());
          const only = (l) => { drawn.shade = function (...a) { const s = shade.apply(this, a); if (s) this.unshaded.forEach((x, i) => { x.length = 0; for (const [k, o] of l) if (k === i) x.push(o); }); return s; }; const u = shot(3); let k = 0; for (const i of F) if (Math.abs(a2[i] - u[i]) > 10) k++; return k; };
          const seek = (l, d) => { if (!l.length || d > 14 || r.who.length > 14) return; const n = only(l); if (n <= 3) return; if (l.length === 1) { r.who.push([`the shadow in cascade ${l[0][0]} of ${name(l[0][1])}`, n]); return; } const m = l.length >> 1; seek(l.slice(0, m), d + 1); seek(l.slice(m), d + 1); };
          drawn.look = function () {}; seek(all, 0); delete drawn.look; delete drawn.shade; drawn.unshaded.forEach((x, i) => { x.length = 0; x.push(...(lists[i] ?? [])); }); if (pics) r.pics = [jpg(a2), jpg(c)];
        }
        if (sun) sun.stagger = true; rows.push(r); delete performance.now; if (sky) { delete sky.render; delete sky.update; } if (L.probe) delete L.probe.step;
      };
      const turn = window.turner(cam); for (let k = 0; k < turns; k++) { turn((360 * k) / turns); await frame(); await frame(); const keep = cam.quaternion.clone(), at = cam.position.clone(); for (let i = 0; i < 8; i++) { cam.quaternion.copy(keep); cam.position.copy(at); await frame(); } cam.quaternion.copy(keep); cam.position.copy(at); await judge(`turn ${Math.round((360 * k) / turns)}`); }
      // on the way: 30 cm and 3 degrees a frame, then walking pace and a quick look round (11 degrees), the walls' answer some frames old
      for (let k = 0; k < steps; k++) { for (let i = 0; i < 3; i++) { await frame(); cam.rotateOnWorldAxis(U, k % 2 ? 0.2 : 0.052); cam.translateZ(k % 2 ? -0.03 : -0.3); cam.updateMatrixWorld(); } await judge(`step ${k}`); }
      rows.proven = proven; return { rows, proven };
    }, [+arg('turns', 8), +arg('steps', 12), !!dir]);
    const mean = (k) => (got.reduce((s, r) => s + r[k], 0) / got.length).toFixed(0), wrong = got.filter((r) => r.who.length || r.off > 3); views += got.length; bad += wrong.length;
    console.log(`${wrong.length ? 'FAIL' : 'ok'} ${q} ${at}: ${got.length} views, ${wrong.length} differ; left out ${mean('out')} of ${mean('judged')} judged; casters left out of every cascade ${mean('dim')}, of the first ${mean('near')}; boxes in view ${mean('inView')}, behind walls ${mean('hidden')}; keeping ${mean('keep')} us, asking ${mean('look')} us (pixels that move by themselves: up to ${Math.max(...got.map((r) => r.noise))}, leaving out 40 that are seen: ${proven}; in the control: ${Math.max(...got.map((r) => r.none))}, with things left out: ${Math.max(...got.map((r) => r.off))})`);
    for (const r of wrong) { console.log(`   ${r.what}: ${r.off} px ${r.who.map(([n, k]) => `${n} ${k}`).join('; ')}`); if (r.pics) r.pics.forEach((d, i) => writeFileSync(`${dir}/${at}-${r.what.replace(' ', '')}-${i ? 'core' : 'all'}.jpg`, Buffer.from(d.split(',')[1], 'base64'))); }
  }
} finally { await b.close(); }
console.log(bad ? `FAIL: ${bad} of ${views} views` : `ok: ${views} views, nothing seen is left out`); process.exit(bad ? 1 : 0);
