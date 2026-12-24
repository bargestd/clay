// node tools/sea/framecheck.mjs [--bench]: what the sea's host has from Rust in place of loops of JavaScript, against those loops, to the bit:
// the noise its waves, ripples and foam are made of (vendor/noise.js: noise.rs); the grid's and the ribbon's corners and triangles, as the host
// draws them (vendor/ocean.js: grid.rs, sea.ts gridMesh, host.ts drawGrid); the frame's sums of the two fields and of the layers (vendor/waveField.js,
// vendor/ocean.js: frame.rs), over cameras, clocks and settings of every kind; and that the
// window of the whitecaps never rests where it is read (host.ts foamRests).
// --bench: the sums and the noise timed both ways, after the check.
import { rolldown } from 'rolldown';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ROOT = new URL('../..', import.meta.url).pathname, HERE = `${ROOT}src/render/gpuocean/`, BENCH = process.argv.includes('--bench');
globalThis.GPUTextureUsage = { TEXTURE_BINDING: 4, COPY_DST: 2, RENDER_ATTACHMENT: 16, STORAGE_BINDING: 8 };
globalThis.GPUBufferUsage = { INDEX: 16, UNIFORM: 64, COPY_DST: 8, VERTEX: 32, STORAGE: 128 };
globalThis.GPUShaderStage = { VERTEX: 1, FRAGMENT: 2, COMPUTE: 4 };
const out = mkdtempSync(join(tmpdir(), 'framecheck-')), entry = join(out, 'entry.ts');
writeFileSync(entry, `export * from '${HERE}sea.ts';\nexport { GpuOcean } from '${HERE}host.ts';\nexport { OCEAN_PARAMS } from '${HERE}params.ts';
export { Ocean } from '${HERE}vendor/ocean.js';\nexport { WaveField } from '${HERE}vendor/waveField.js';\nexport * as noise from '${HERE}vendor/noise.js';\nexport * as built from '${ROOT}src/wasm/sea/accra_sea.js';\n`);
const raw = { name: 'raw', load(id) { return id.endsWith('?raw') ? { code: `export default ${JSON.stringify(readFileSync(id.slice(0, -4), 'utf8'))};`, moduleType: 'js' } : null; },
  resolveId(id, from) { return id.endsWith('?raw') && from ? new URL(id, `file://${from}`).pathname + '?raw' : null; } };
const b = await rolldown({ input: entry, platform: 'node', logLevel: 'silent', plugins: [raw], resolve: { alias: { '@sculptor': `${ROOT}src/editor/vendor/sculptor`, three: `${ROOT}node_modules/three` } } });
await b.write({ file: join(out, 'all.mjs'), format: 'esm', codeSplitting: false });
const S = await import(join(out, 'all.mjs')), K = S.built;
await S.initSea(readFileSync(`${ROOT}src/wasm/sea/accra_sea_bg.wasm`));

let bad = 0, done = 0;
const same = (what, a, b) => {
  let d = a.length === b.length ? 0 : 1;
  for (let i = 0; i < a.length && a.length === b.length; i++) if (!Object.is(a[i], b[i]) && !(a[i] === 0 && b[i] === 0)) d++;
  done += a.length;
  if (d) { bad++; if (bad < 20) console.log(`NOT THE SAME: ${what}: ${d} of ${a.length} (${b.length})`); }
};
// a card that keeps what it is sent
const gpu = () => ({
  createTexture: (d) => ({ d, sent: [], createView: () => ({}), destroy() {} }), createShaderModule: () => ({}), createSampler: () => ({}), createBindGroup: () => ({}), createBindGroupLayout: () => ({}), createPipelineLayout: () => ({}),
  createRenderPipeline: () => ({ getBindGroupLayout: () => ({}) }), createComputePipeline: () => ({ getBindGroupLayout: () => ({}) }),
  createBuffer: (d) => { const data = new ArrayBuffer(d.size); return { data, getMappedRange: () => data, unmap() {}, destroy() {} }; },
  queue: { writeTexture({ texture }, data, at, [w, h]) { texture.sent.push(new Uint8Array(data.buffer ?? data, (data.byteOffset ?? 0) + (at.offset ?? 0), at.bytesPerRow * h).slice()); },
    writeBuffer(b, o, data, from = 0, n = data.length - from) { new Uint8Array(b.data).set(new Uint8Array(data.buffer, data.byteOffset + from * data.BYTES_PER_ELEMENT, n * data.BYTES_PER_ELEMENT), o); } },
});

// ---- the noise
{
  const dev = gpu(), t0 = performance.now(), g = S.noise.generateGravityNoiseSet(dev), c = S.noise.generateCapillaryNoiseTexture(dev), p = S.noise.generateFoamPatternTexture(dev), t1 = performance.now();
  const k = new K.SeaNoiseMade(), t2 = performance.now();
  const m = { numbers: k.numbers(), gravity: k.gravity(), heights: k.heights(), ripples: k.ripples(), rippleHeight: k.ripple_height(), pattern: k.pattern() }, t = S.noiseTextures(dev, m), again = S.noiseHeights(g.size, null);
  g.textures.forEach((x, i) => { same(`waves ${i}`, x.sent[0], t.noise.textures[i].sent[0]); same(`waves' heights ${i}`, g.heights[i], S.noiseHeights(g.size, m.heights)[i]); same(`and again ${i}`, g.heights[i], again[i]); });
  same('ripples', c.texture.sent[0], t.capNoise.texture.sent[0]); same('ripples\' heights', c.channels.height, m.rippleHeight);
  p.texture.sent.forEach((x, i) => same(`foam's pattern ${i}`, x, t.foamPattern.texture.sent[i]));
  same('numbers', [g.size, g.wavesPerTile, g.dispGradPerTexel, c.wavesPerTile, c.dispGradPerTexel ?? 0], [t.noise.size, t.noise.wavesPerTile, t.noise.dispGradPerTexel, t.capNoise.wavesPerTile, t.capNoise.dispGradPerTexel]);
  if (BENCH) console.log(`the noise, once: JavaScript ${(t1 - t0).toFixed(0)} ms, Rust ${(t2 - t1).toFixed(0)} ms`);
}

// ---- the grid and the ribbon, corner by corner, as they come out of the draws
{
  const src = readFileSync(`${HERE}vendor/ocean.js`, 'utf8'), from = src.indexOf('function warpAxis('), to = src.indexOf('// Island ribbon'), i0 = src.indexOf('function buildIndices('), i1 = src.indexOf('\nfunction createIndexBuffer(');
  const was = new Function(`${src.match(/^const (GRID_N|CELL|LINEAR_CELLS|CELL_GROWTH|RIBBON_SPAN) = .*$/gm).join('\n')}\n${src.slice(from, to)}\n${src.slice(i0, i1)}\nreturn { buildVertices, buildRibbonVertices, buildIndices };`)();
  const noise = new K.SeaNoise(256);
  for (const [n, cell, linear, across] of [[418, 0.55, 105, 105], [512, 0.4, 140, 140], [656, 0.28, 190, 190], ...qualities()]) {
    const g = S.gridMesh(gpu(), n, cell), of = new Uint16Array(g.index.data), v = new Float32Array(g.vertices.data), k = new K.Sea(noise, n, cell, linear);
    same(`grid ${n}, corners`, was.buildVertices(n, cell), v);
    const full = new Uint32Array(n * n * 6); let o = 0;
    for (let r = 0; r < 16; r++) { const t = k.indices(r); full.set(t, o); o += t.length; }
    // (all of it, and runs of blocks as the view cuts them)
    const size = Math.ceil(n / 16), first = [0];
    for (let r = 0; r < 16; r++) for (let c = 0; c < 16; c++) first.push(first.at(-1) + 6 * Math.max(0, Math.min(n, (c + 1) * size) - c * size) * Math.max(0, Math.min(n, (r + 1) * size) - r * size));
    const cuts = [[0, first[256]]];
    for (let t = 0; t < 60; t++) { const a = Math.floor(Math.random() * 256), z = Math.min(256, a + 1 + Math.floor(Math.random() ** 3 * 200)); cuts.push([first[a], first[z] - first[a]]); }
    for (const [a, c] of cuts) {
      const got = new Uint32Array(c); let at = 0;
      S.GpuOcean.prototype.drawGrid.call({ grid: g, sea: { runs: [a, c] } }, { setVertexBuffer() {}, setIndexBuffer() {}, drawIndexed(m, _, f, base) { for (let j = 0; j < m; j++) got[at++] = of[f + j] + base; } });
      same(`grid ${n}, triangles from ${a}`, full.subarray(a, a + c), got);
    }
    const r = S.ribbonMesh(gpu(), across, n, cell, linear), half = new Uint16Array(r.index.data).subarray(0, r.count), all = new Uint32Array(r.count * 2);
    all.set(half); for (let j = 0; j < r.count; j++) all[r.count + j] = half[j] + r.half;
    same(`ribbon ${n}, corners`, was.buildRibbonVertices(across, n, cell, linear), new Float32Array(r.vertices.data));
    same(`ribbon ${n}, triangles`, was.buildIndices(across, n)[0], all);
    k.free();
  }
}
/** (the presets as host.ts has them now) */
function qualities() {
  return [...readFileSync(`${HERE}host.ts`, 'utf8').matchAll(/gridN: (\d+), cell: ([\d.]+), linearCells: (\d+), ribbonCells: (\d+)/g)].map((m) => m.slice(1).map(Number));
}

// ---- the frame's sums
const R = (a, b) => a + Math.random() * (b - a);
{
  const G = 9.81, SR = 7.4e-5;
  const make = () => {
    const o = Object.create(S.Ocean.prototype);
    Object.assign(o, { device: gpu(), uniformData: new Float32Array(400), uniform: { data: new ArrayBuffer(1600) }, phases: new Float64Array(8), capPhases: new Float64Array(6), layerCache: [], sums: null, foamDown: false, time: 0, origin: [0, 0], tableRange: [-1e9, 1e9], bodies: [], chain: { islandArcStep: 1, tCamSnap: 0, zBase: 0, lastShift: 0 }, cell: 0.4, linearCells: 140 });
    return o;
  };
  const noise = { size: 256, wavesPerTile: 8.017 + Math.random(), dispGradPerTexel: 0.1 }, cap = { size: 256, wavesPerTile: 21.3 + Math.random() };
  let js = 0, rust = 0, frames = 0;
  for (let run = 0; run < 60; run++) {
    const p = { ...S.OCEAN_PARAMS }, a = make(), c = make(), sums = new S.FrameSums(), f = [new S.WaveField(gpu(), '', { size: 256, texture: { createView: () => ({}) } }), new S.WaveField(gpu(), '', { size: 256, texture: { createView: () => ({}) } })], h = [0, 1].map(() => new S.WaveField(gpu(), '', { size: 256, texture: { createView: () => ({}) } }));
    for (let i = 0; i < 400; i++) {
      // (the settings moved while it goes, as the page's sliders do)
      if (i % 40 === 0 && run) Object.assign(p, { wavelength: R(4, 60), spread: R(0, 120), choppiness: R(0, 3), amplitude: R(0, 2), layers: R(1, 8.4), waveDir: R(-180, 180), ripple: R(0, 0.6), rippleScale: R(0.1, 2), rippleAniso: R(0, 1), dispersion: R(0, 2), windSpeed: R(0, 3), lean: R(0, 1) });
      if (i % 50 === 0) a.origin = c.origin = [Math.round(R(-20, 20)) * 1000, Math.round(R(-20, 20)) * 1000];
      const dt = i % 37 === 5 ? 0 : i % 3 ? 1 / 60 : R(0.001, 0.1), most = run % 2 ? 4 : 8, eye = [R(-900, 900), 4, R(-900, 900)], at = [new Float32Array(16), eye, [0, 1, 0], [0, -1, 0], -3, 1, most];
      const t0 = performance.now();
      const l = p.wavelength, k = (2 * Math.PI) / p.rippleScale;
      f[0].update(dt, Math.sqrt((G * l) / (2 * Math.PI)) / (l * noise.wavesPerTile), p.dispersion);
      f[1].update(dt, Math.sqrt(G / k + SR * k) / (p.rippleScale * cap.wavesPerTile), 1.5);
      a.update(dt, p, noise, cap, ...at);
      const t1 = performance.now();
      sums.frame(dt, p, Math.min(Math.round(p.layers), most), noise.wavesPerTile, cap.wavesPerTile, 1.5, ...c.origin);
      h[0].take(sums.waves); h[1].take(sums.ripples);
      c.sums = sums.layers;
      c.update(dt, p, noise, cap, ...at);
      const t2 = performance.now();
      js += t1 - t0; rust += t2 - t1; frames++;
      same('waves\' copies', f[0].data, h[0].data); same('ripples\' copies', f[1].data, h[1].data);
      same('the block', a.uniformData, c.uniformData);
      same('the layers', a.layerCache.flatMap(Object.values), c.layerCache.flatMap(Object.values));
    }
    sums.dispose();
  }
  if (BENCH) console.log(`a frame's sums, with the rest of Ocean.update, ${frames} frames: JavaScript ${((js / frames) * 1000).toFixed(2)} us, Rust ${((rust / frames) * 1000).toFixed(2)} us`);
}

// ---- when the whitecaps' window rests: never where it is read (within 160 m of the eye with sea in it), awake for some seconds before that on the way down
{
  let least = 1e9, slept = 0;
  for (let run = 0; run < 400; run++) {
    const o = { ocean: { foamC: [0, 0], foamDown: false }, params: { foamLife: 4, persistence: 1 }, foamHigh: 0, foamAt: 0, foamSlept: false };
    let y = R(100, 900), v = 0, awake = 99;
    for (let t = 0; t < 120; t += 1 / 60) {
      if (Math.random() < 0.01) v = R(-120, 60);
      y = Math.max(2, Math.min(1500, y + v / 60));
      const rests = S.GpuOcean.prototype.foamRests.call(o, 1 / 60, y, NaN);
      awake = rests ? 0 : awake + 1 / 60; if (rests) slept++;
      if (y < 160) { if (rests) { bad++; console.log('it rests at', y); } least = Math.min(least, awake); }
    }
  }
  console.log(`the whitecaps' window: awake at least ${least.toFixed(1)} s by the time the eye is 160 m up (diving at up to 120 m/s, turning in one frame), ${(slept / 60 / 400 / 1.2).toFixed(0)}% of those flights at rest`);
}
console.log(bad ? `${bad} NOT THE SAME` : `the same, all ${done} numbers`);
process.exit(bad ? 1 : 0);
