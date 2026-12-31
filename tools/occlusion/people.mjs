// The street's people left out of the picture (Quality.lifeCull), held against the truth: while the camera walks, runs and turns, every frame, the graphics card is asked whether any
// person the game left out would have put a pixel in front of the city. Then the same frame with everyone drawn and as the game draws it, pixel for pixel (their hair and shadows too).
//   node tools/occlusion/people.mjs [--q=high] [--at=makola,street] [--secs=8] [--extra=night=1] [--plant]       --plant: the last of each group is left out as well: the check must find some
import { launchGpuBrowser, waitForApp } from '../lib.mjs';
import { CITY } from '../perf/waste.mjs';
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, plant = process.argv.includes('--plant'), q = arg('q', 'high'), b = await launchGpuBrowser(); let bad = 0;
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); await p.route('**/__world**', (r) => (r.request().method() === 'GET' ? r.continue() : r.abort())); p.on('pageerror', (e) => { bad++; console.log('page error', e.message.slice(0, 300)); });
  p.on('console', (m) => { if (m.type() === 'error') console.log(m.text().slice(0, 300)); });
  await p.goto(`${arg('base', 'http://127.0.0.1:5271').replace(/\/$/, '')}/?harness=1&q=${q}&qset=sounds:0,engineVoices:0,sfxVoices:0${arg('extra', '') ? '&' + arg('extra', '') : ''}`); await waitForApp(p);
  for (const at of arg('at', 'makola,street').split(',')) {
    await p.evaluate((c) => window.__accra.look(...c), CITY[at]); await p.evaluate(() => window.__accra.idle(20000)); await p.waitForFunction(() => window.__accra.life?.snapped, null, { timeout: 30000 }); await p.waitForTimeout(2500);
    const r = await p.evaluate(async ([c, secs, plant]) => {
      const THREE = await import(performance.getEntriesByType('resource').map((e) => e.name).find((n) => /\/deps\/three\.js\?/.test(n))), V = window.__accra, life = V.life, f = () => new Promise((r) => requestAnimationFrame(r));
      let scene = life.group; while (scene.parent) scene = scene.parent; let R = null, cam = null, asked = [], out = { frames: 0, all: 0, drawn: 0, wrong: 0, shades: 0, who: [], whole: 0, moved: 0 };
      const G = life.groups.filter((g) => /^life_ped\d+_/.test(g.mesh.name)), K = life.groups.filter((g) => /^life_pedcast_/.test(g.mesh.name)), last = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3)), new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, colorWrite: false }));
      last.name = 'people_last'; last.frustumCulled = false; last.renderOrder = 1e7; last.layers.mask = life.group.children[0].layers.mask;
      last.onAfterRender = (r, s, k) => {
        if (!k.isPerspectiveCamera || k.far < 20000 || Math.abs(k.aspect - innerWidth / innerHeight) > 0.02) return; const gl = r.getContext(); out.frames++; if (life.bin >= 5) out.whole++;
        for (const g of G) {
          if (!(g.n > 0)) continue; let n = g.mesh.visible ? g.geom.instanceCount : 0; out.all += g.n; out.drawn += n; if (plant && n > 0) n--; if (n >= g.n) continue;
          // (each of those left out drawn alone, by its own record's start: into nothing, the depth test on)
          const a = g.start, was = [a.array[0], g.geom.instanceCount], m = g.mesh.material, dw = m.depthWrite, F = life.snapped; m.depthWrite = false; r.state.buffers.color.setMask(false); gl.colorMask(false, false, false, false); g.geom.instanceCount = 1;
          // (three makes this only for what it draws itself: a group left out whole has the view of the last frame it was drawn in)
          g.mesh.modelViewMatrix.multiplyMatrices(k.matrixWorldInverse, g.mesh.matrixWorld);
          for (let i = n; i < g.n; i++) { const at = was[0] + i * 6, Q = gl.createQuery(); a.array[0] = at; push(r, a); gl.beginQuery(gl.ANY_SAMPLES_PASSED, Q); r.renderBufferDirect(k, s, g.geom, m, g.mesh, null); gl.endQuery(gl.ANY_SAMPLES_PASSED);
            const o = at * 4, C = k.position, P = life.group.position; asked.push([g.mesh.name, Q, { in: i - n, of: g.n - n, bin: life.bin, d: +Math.hypot(F[o + 4] + P.x - C.x, F[o + 6] + P.z - C.z).toFixed(1), x: +(F[o + 4] + P.x).toFixed(2), y: +-(F[o + 6] + P.z).toFixed(2), z: +F[o + 5].toFixed(2), size: +F[o + 14].toFixed(2), row: F[o + 8] % 65536, eye: [C.x, -C.z, C.y].map((v) => +v.toFixed(2)) }]); }
          m.depthWrite = dw; gl.colorMask(true, true, true, true); r.state.buffers.color.setMask(true); a.array[0] = was[0]; push(r, a); g.geom.instanceCount = was[1];
        }
        // (and the shadows of a variant whose people throw none into the picture: all of them at once. An offset that does not grow with the slant, as carcheck.js has it: far off and edge on the game's own shines through walls)
        for (const g of K) {
          if (!(g.n > 0) || (g.mesh.visible && g.geom.instanceCount > 0) || !life.sunny) continue;
          const Q = gl.createQuery(), m = g.mesh.material, was = g.geom.instanceCount, of = [m.polygonOffsetFactor, m.polygonOffsetUnits]; m.polygonOffsetFactor = 0; m.polygonOffsetUnits = -64; g.geom.instanceCount = g.n; g.mesh.modelViewMatrix.multiplyMatrices(k.matrixWorldInverse, g.mesh.matrixWorld);
          const cw = m.colorWrite; m.colorWrite = false; push(r, g.start); gl.beginQuery(gl.ANY_SAMPLES_PASSED, Q); r.renderBufferDirect(k, s, g.geom, m, g.mesh, null); gl.endQuery(gl.ANY_SAMPLES_PASSED); m.colorWrite = cw; [m.polygonOffsetFactor, m.polygonOffsetUnits] = of; g.geom.instanceCount = was; out.shades++; asked.push([g.mesh.name, Q, { of: g.n, bin: life.bin }]);
        }
      };
      // (three sends an attribute once a frame, before the draws: here it is written straight into the buffer it made)
      const bufs = new Map(), gl0 = V.lighting?.o.renderer.getContext() ?? V.mall().h.renderer.getContext(), bufferData = gl0.bufferData;
      void bufferData; const push = (r, a) => { const gl = r.getContext(), B = bufs.get(a); if (!B) throw new Error('no buffer'); const old = gl.getParameter(gl.ARRAY_BUFFER_BINDING); gl.bindBuffer(gl.ARRAY_BUFFER, B); gl.bufferSubData(gl.ARRAY_BUFFER, 0, a.array); gl.bindBuffer(gl.ARRAY_BUFFER, old); };
      { const sub = gl0.bufferSubData, data = gl0.bufferData; const seen = (d) => { const a = [...G, ...K].find((g) => g.start.array === d)?.start; if (a) bufs.set(a, gl0.getParameter(gl0.ARRAY_BUFFER_BINDING)); };
        gl0.bufferSubData = function (t, o, d, ...e) { seen(d); return sub.call(this, t, o, d, ...e); }; gl0.bufferData = function (t, d, ...e) { seen(d); return data.call(this, t, d, ...e); };
        for (const g of [...G, ...K]) g.start.needsUpdate = true; for (const g of G) g.start.version++; }
      life.debugCull(false); for (const g of [...G, ...K]) g.start.needsUpdate = true; await f(); await f(); for (const g of [...G, ...K]) g.start.needsUpdate = true; await f(); await f(); life.debugCull(true); await f(); await f();
      const ready = G.filter((g) => bufs.has(g.start)); G.length = 0; G.push(...ready); { const l = K.filter((g) => bufs.has(g.start)); K.length = 0; K.push(...l); } scene.add(last);
      const read = () => { asked = asked.filter(([n, Q, w]) => { if (!gl0.getQueryParameter(Q, gl0.QUERY_RESULT_AVAILABLE)) return true; if (gl0.getQueryParameter(Q, gl0.QUERY_RESULT)) { out.wrong++; if (out.who.length < 12) out.who.push(n + ' ' + JSON.stringify(w)); } gl0.deleteQuery(Q); return false; }); };
      const t0 = performance.now(); let x = c[0], y = c[1], t = 0;
      while ((t = (performance.now() - t0) / 1000) < secs) { const hd = c[3] + 60 * Math.sin(t * 0.9) + 20 * Math.sin(t * 3.1), v = t % 4 < 2 ? 0.024 : 0.09, a = hd * Math.PI / 180; x += Math.sin(a) * v; y += Math.cos(a) * v; if (Math.hypot(x - c[0], y - c[1]) > 14) [x, y] = c; V.look(x, y, c[2], hd, c[4]); await f(); read(); }
      for (let i = 0; i < 30; i++) { await f(); read(); } scene.remove(last); out.groups = G.length; delete gl0.bufferSubData; delete gl0.bufferData; return out;
    }, [CITY[at], +arg('secs', 8), plant]);
    if (plant ? r.wrong === 0 : r.wrong > 0) bad++;
    console.log(`${q} ${at}: ${r.frames} frames, ${r.groups} groups; ${(r.all / r.frames).toFixed(0)} people a frame within range, ${(r.drawn / r.frames).toFixed(0)} drawn (${(100 * r.whole / r.frames).toFixed(0)}% of the frames past the walls' answer); ${(r.shades / r.frames).toFixed(0)} groups of shadows left out; left out and would have shown: ${r.wrong}`); for (const w of r.who) console.log('   ', w);
  }
} finally { await b.close(); }
process.exit(bad ? 1 : 0);
