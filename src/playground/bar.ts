// One beach bar on a page of its own (playground/bar.html, dev only; Kobina, 22 Dec 2026: "You can make a play ground to
// test things in isolation first"): the bar's model as the game reads it (src/gen/landmarkKernel.ts), whole, in the game's own landmark
// materials (src/render/heroMaterial.ts, set up as src/render/landmarks.ts does), the goods that stand in it
// (src/render/trade.ts), the beach's sand, the sea and a sky. Nothing else of the city, so a bar is looked at seconds
// after it is built (tools/look/barshot.mjs shoots it). The light is the page's own, not the game's: a sun with a soft
// shadow, and a box of light probes round the bar (three's), so that under a roof it is as dim as it is.
//   ?bar=golden-hour [&beach=labadi|laboma]   which, by its id in blender/sites/beach-bars.json
//   &model=/pipeline/cache/barkit/<name>.glb  another file than the beach's own (the whole one the model editor opens, its
//                                             fittings in it), in the same frame ({bar}: the bar's id)
//   &night=1  &sun=<azimuth>,<elevation>  &goods=0  &probes=0  &view=<name>  &c=<counter>  &q=ultra  &ui=0  &dpr=
// window.__bar = { ready, views, bars, show(id, model?), look(view | [cam, to, fov]), night(on), sun(az, el), frame() },
// places in the site's metres (east, north, up) as the bars' records are.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { LightProbeGridWebGL } from 'three/examples/jsm/lighting/LightProbeGridWebGL.js';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { getQuality } from '../core/quality';
import { unzipped } from '../data/unzip';
import type { LandmarkPart } from '../gen/landmark';
import { buildLandmark, initLandmarks } from '../gen/landmarkKernel';
import { LANDMARKS } from '../hero/landmarks.gen';
import { setFade, setFadeReach } from '../render/fade';
import { createHeroMaterials, loadBar, loadThatch, type HeroMaterials } from '../render/heroMaterial';
import { kitTextures } from '../render/kit/material';
import { geometry } from '../render/landmarks';
import { kelvin } from '../render/lights/records';
import type { SharedUniforms } from '../render/materials';
import { Trade, TRADE_REC } from '../render/trade';
import { viewCull } from '../render/viewCull';

type V3 = [number, number, number];
type Pose = [cam: V3, to: V3, fov: number];
interface Shelf { x: number; y: number; z: number; length: number; height: number }
interface Counter { x: number; y: number; z: number; heading: number; length: number; depth: number; top: number; shelf: Shelf | null }
interface Bar { id: string; name: string; site: 'labadi' | 'laboma'; outline: [number, number][]; counters: Counter[]; floors: { z: number; outline: [number, number][] }[]; lamps?: V3[] }
interface Grid { x0: number; y0: number; w: number; step: number; h: number[] }

const params = new URLSearchParams(location.search);
if (!params.has('q')) params.set('q', 'ultra');
const q = getQuality(params), bare = params.get('ui') === '0', DATA = '/data/v1/', D = Math.PI / 180;
const json = <T,>(url: string): Promise<T> => fetch(url, { cache: 'no-store' }).then((r) => { if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`); return r.json() as Promise<T>; });
const at = (p: V3): THREE.Vector3 => new THREE.Vector3(p[0], p[2], -p[1]);
const note = (s: string): void => { document.getElementById('note')!.textContent = s; };
document.body.classList.toggle('bare', bare);

// ---- three
// (where the probes are, they alone light the shade; and what a surface reflects of the sky or the room is as dim as its
// place is against the open: under a counter, behind the bottles)
THREE.ShaderChunk.lights_fragment_maps = THREE.ShaderChunk.lights_fragment_maps
  .replace('#if defined( RE_IndirectDiffuse )', 'float barOpen = 1.0;\n#if defined( RE_IndirectDiffuse )')
  .replace('iblIrradiance += getIBLIrradiance( geometryNormal );', `
    #ifdef USE_LIGHT_PROBES_GRID
      barOpen = clamp(dot(irradiance, vec3(0.3, 0.6, 0.1)) / max(dot(getIBLIrradiance(geometryNormal), vec3(0.3, 0.6, 0.1)), 1e-4), 0.0, 1.0);
    #else
      iblIrradiance += getIBLIrradiance( geometryNormal );
    #endif`)
  .replace('radiance += iblRadiance;', 'radiance += iblRadiance * barOpen;')
  .replace('clearcoatRadiance += getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness );',
    'clearcoatRadiance += getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness ) * barOpen;');

// (a whole step of the grid off the surface, not half: nothing of a roof's sunlit side comes through to its underside)
THREE.ShaderChunk.lightprobes_pars_fragment = THREE.ShaderChunk.lightprobes_pars_fragment.replace('worldNormal * probeSpacing * 0.5', 'worldNormal * probeSpacing');

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Number(params.get('dpr') ?? (bare ? 1 : Math.min(devicePixelRatio, 2))));
renderer.capabilities.maxTextures = renderer.getContext().getParameter(renderer.getContext().MAX_COMBINED_TEXTURE_IMAGE_UNITS) as number;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 0.04, 6000), orbit = new OrbitControls(camera, renderer.domElement);
orbit.zoomSpeed = 0.6;
viewCull.setMargin(0);

const shared: SharedUniforms = { uNight: { value: 0 }, uNightTex: { value: new THREE.DataArrayTexture(new Uint8Array([0, 0, 0, 255, 0, 0, 0, 255]), 1, 1, 2) },
  uGroundRect: { value: new THREE.Vector4(-1250, 1250, 1 / 2500, 1 / 2500) }, uNightWin: { value: new THREE.Vector4(1, 1, 0, 0) }, uNightSize: { value: 1 },
  uHaze: { value: 40000 }, uFadeR: { value: 4000 }, uWet: { value: 0 }, uGrass: { value: new THREE.Vector4(0, 0.4, 0, 0) } };
(shared.uNightTex.value as THREE.DataArrayTexture).needsUpdate = true;

/** the landmarks' materials as src/main.ts makes them at this preset, every small part shown however far. The one place
 *  that knows their arguments and what they load */
async function materials(): Promise<HeroMaterials> {
  setFade(q.fade, q.splatFar);
  setFadeReach('thatchRelief', Math.max(q.thatchFar, 1));
  const m = createHeroMaterials(shared, 1e5, false, q.facadeRelief, q.grassCanopy, q.groundDetail, undefined, null, [q.thatch, q.thatchRelief], q.barTex);
  if (q.thatch > 0) m.thatch.want = () => loadThatch(m, renderer, q.thatch);
  if (q.barTex > 0) m.bar.want = () => loadBar(m, renderer, q.barTex);
  await kitTextures(renderer, 2);
  return m;
}
const matsIn = materials();

// ---- the light
const sun = new THREE.DirectionalLight(0xfff1dd, 5.5), sky = new Sky(), domeSky = new Sky(), dome = new THREE.Scene();
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
sun.shadow.normalBias = 0.012;
sun.shadow.bias = -0.0002;
sun.shadow.radius = 2.2;
/** the bar's bulbs: the nearest to its counter, as bright as the game's (src/render/lights/bars.ts, 0.1 a
 *  candela), whiter than its 3300 K: an eye that has come to them */
const lamps = Array.from({ length: 8 }, () => new THREE.PointLight(new THREE.Color().setRGB(...(kelvin(4300) as V3)), 0, 9, 2));
scene.add(sun, sun.target, sky, ...lamps);
const SKY = { turbidity: 6, rayleigh: 0.8, mieCoefficient: 0.004, mieDirectionalG: 0.8, cloudCoverage: 0.46, cloudDensity: 0.5, cloudElevation: 0.45, cloudScale: 0.0002 };
const uSkyK = { value: 0.62 };
for (const s of [sky, domeSky]) {
  s.scale.setScalar(s === sky ? 4000 : 400);
  for (const [k, v] of Object.entries(SKY)) (s.material.uniforms as Record<string, { value: unknown }>)[k].value = v;
  s.material.uniforms.uSkyK = uSkyK;
  s.material.fragmentShader = s.material.fragmentShader.replace('uniform float time;', 'uniform float time; uniform float uSkyK;')
    .replace('gl_FragColor = vec4( texColor, 1.0 );', 'gl_FragColor = vec4( mix( texColor, vec3( dot( texColor, vec3( 0.25, 0.65, 0.1 ) ) ), 0.3 ) * uSkyK, 1.0 );');
  s.frustumCulled = false;
}
domeSky.material.uniforms.showSunDisc.value = 0;
const domeSand = new THREE.Mesh(new THREE.CircleGeometry(300, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial());
domeSand.position.y = -1.6;
dome.add(domeSky, domeSand);
const pmrem = new THREE.PMREMGenerator(renderer);
let env: THREE.WebGLRenderTarget | null = null, room: THREE.WebGLRenderTarget | null = null, grid: LightProbeGridWebGL | null = null;
let az = 215, el = 50, dark = params.get('night') === '1';
if (params.has('sun')) [az, el] = params.get('sun')!.split(',').map(Number);

// ---- what is there: `shown` as it is drawn, `plain` the same place in few triangles and plain colours for the probes
const shown = new THREE.Group(), plain = new THREE.Group(), model = new THREE.Group();
shown.add(model);
scene.add(shown, plain);
plain.visible = false;
/** colours per vertex (aCol, sRGB as the landmarks' are), lit and shadowed, nothing more */
const flat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
flat.onBeforeCompile = (sh) => {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aCol;\nvarying vec3 vC;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvC = pow(aCol.rgb, vec3(2.2));');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vC;').replace('#include <color_fragment>', 'diffuseColor.rgb = vC;');
};
const SAND = 0xc9b189;
const sandMat = new THREE.MeshStandardMaterial({ color: SAND, roughness: 1 });
sandMat.onBeforeCompile = (sh) => {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSand;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSand = (modelMatrix * vec4(position, 1.0)).xyz;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', /* glsl */ `#include <common>
      varying vec3 vSand;
      float sH(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float sN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(sH(i), sH(i + vec2(1, 0)), f.x), mix(sH(i + vec2(0, 1)), sH(i + vec2(1, 1)), f.x), f.y); }`)
    // (trodden: hollows a foot wide and the grains, both gone with distance)
    .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
      vec2 sP = mat2(0.8, 0.6, -0.6, 0.8) * vSand.xz;
      float sPx = length(fwidth(sP)), sDeep = sN(sP * 3.3) * 0.62 + sN(sP * 7.1 + 9.0) * 0.38;
      {
        float h = sDeep * 0.045 * (1.0 - smoothstep(0.06, 0.2, sPx)) + sN(sP * 55.0) * 0.0035 * (1.0 - smoothstep(0.004, 0.014, sPx));
        vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition), r1 = cross(dy, normal), r2 = cross(normal, dx);
        float det = dot(dx, r1);
        normal = normalize(abs(det) * normal - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2));
      }`)
    .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
      { vec2 p = mat2(0.8, 0.6, -0.6, 0.8) * vSand.xz;
        diffuseColor.rgb *= 0.80 + 0.14 * sN(p * 0.21) + 0.12 * sN(p * 1.3 + 4.0) + 0.10 * sN(p * 6.1);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.20, 0.13, 0.08), 0.35 * smoothstep(0.62, 0.9, sN(p * 0.55 + 31.0)) * sN(p * 9.0)); }`);
};
const sea = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x1c4a50, roughness: 0.12 }));
shown.add(sea);

let grids: Record<string, Grid> = {}, bars: Bar[] = [], bar!: Bar, site = '', url = '', part: LandmarkPart | null = null;
const sandAt = (x: number, y: number): number => {
  const g = grids[site];
  if (!g) return bar.floors[0].z - 0.15;
  const n = g.h.length / g.w, u = Math.min(Math.max((x - g.x0) / g.step, 0), g.w - 1.001), v = Math.min(Math.max((y - g.y0) / g.step, 0), n - 1.001);
  const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * g.w + i;
  return (g.h[k] * (1 - a) + g.h[k + 1] * a) * (1 - b) + (g.h[k + g.w] * (1 - a) + g.h[k + g.w + 1] * a) * b;
};

/** the beach's ground (pipeline/cache/trade/beach/ground.json, every 2 m); without it a level at the bar's floor */
let sand: THREE.Mesh | null = null;
function layGround(): void {
  sand?.geometry.dispose();
  sand?.removeFromParent();
  const g = grids[site], c = middle(), W = g ? g.w : 101, N = g ? g.h.length / g.w : 101, step = g?.step ?? 2, x0 = g?.x0 ?? c[0] - 100, y0 = g?.y0 ?? c[1] - 100;
  const pos = new Float32Array(W * N * 3), ix = new Uint32Array((W - 1) * (N - 1) * 6);
  for (let j = 0, o = 0; j < N; j++) for (let i = 0; i < W; i++, o += 3) { pos[o] = i * step; pos[o + 1] = sandAt(x0 + i * step, y0 + j * step); pos[o + 2] = -j * step; }
  for (let j = 0, o = 0; j < N - 1; j++) for (let i = 0; i < W - 1; i++, o += 6) { const a = j * W + i; ix.set([a, a + 1, a + W, a + 1, a + W + 1, a + W], o); }
  const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3)).setIndex(new THREE.BufferAttribute(ix, 1));
  geo.computeVertexNormals();
  sand = new THREE.Mesh(geo, sandMat);
  sand.position.set(x0, 0, -y0);
  sand.receiveShadow = true;
  shown.add(sand);
}

function middle(): [number, number] {
  const p = bar.outline, x = p.map((v) => v[0]), y = p.map((v) => v[1]);
  return [(Math.min(...x) + Math.max(...x)) / 2, (Math.min(...y) + Math.max(...y)) / 2];
}

/** the model as src/render/landmarks.ts draws it */
async function loadModel(u: string): Promise<void> {
  const [mats, glb] = await Promise.all([matsIn, fetch(u, { cache: 'no-store' }).then((r) => { if (!r.ok) throw new Error(`${u}: HTTP ${r.status}`); return r.arrayBuffer().then(unzipped); }), initLandmarks()]);
  const entry = LANDMARKS.find((l) => l.id === `${bar.site}-beach`)!, [gx, gy] = [entry.anchor[0] + (entry.ground?.[0] ?? 0), entry.anchor[1] + (entry.ground?.[1] ?? 0)];
  const m = buildLandmark(glb, entry.anchor, entry.ground ?? [0, 0], sandAt(gx, gy));
  model.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
  model.clear();
  const bufs: THREE.BufferAttribute[] = [];
  const add = (o: THREE.Mesh, cast: boolean): void => { o.castShadow = cast; o.receiveShadow = true; model.add(o); };
  if (m.thatch) mats.thatch.want();
  if (m.bar) mats.bar.want();
  if (m.opaque) add(new THREE.Mesh(geometry(m.opaque, false, bufs), mats.landmark), true);
  if (m.glass) add(new THREE.Mesh(geometry(m.glass, true, bufs), mats.landmarkGlass), true);
  if (m.clear) add(new THREE.Mesh(geometry(m.clear, false, bufs), mats.landmarkClear), false);
  for (const inst of m.instanced) {
    const o = new THREE.InstancedMesh(geometry(inst.shape, inst.glass, bufs), inst.glass ? mats.landmarkGlass : inst.near ? mats.landmarkDetail : mats.landmark, 0);
    o.instanceMatrix = new THREE.InstancedBufferAttribute(inst.matrices, 16);
    o.count = inst.count;
    o.position.set(entry.anchor[0], m.g0, -entry.anchor[1]);
    o.frustumCulled = false;
    add(o, !inst.glass);
  }
  part = m.opaque;
  for (const [wanted, set] of [[m.thatch && q.thatch > 0, mats.thatch], [m.bar && q.barTex > 0, mats.bar]] as const) if (wanted) for (let k = 0; k < 200 && !set.on.value; k++) await new Promise((r) => setTimeout(r, 40));
}

/** the highest of the model over the bar's outline */
function roofTop(): number {
  const xs = bar.outline.map((p) => p[0]), ys = bar.outline.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  let top = Math.max(...bar.floors.map((f) => f.z)) + 3;
  const p = part?.positions ?? [];
  for (let i = 0; i < p.length; i += 9) if (p[i + 1] > top && p[i] > x0 && p[i] < x1 && -p[i + 2] > y0 && -p[i + 2] < y1) top = p[i + 1];
  return Math.min(top, Math.min(...bar.floors.map((f) => f.z)) + 14);
}

/** what one stands on there: the model's highest face looking up below `most` (a deck, a pool's water), or the sand */
function standAt(x: number, y: number, most: number): number {
  let z = sandAt(x, y);
  const p = part?.positions ?? [];
  for (let i = 0; i < p.length; i += 9) {
    const ax = p[i], ay = -p[i + 2], bx = p[i + 3] - ax, by = -p[i + 5] - ay, cx = p[i + 6] - ax, cy = -p[i + 8] - ay, w = bx * cy - by * cx;
    if (w < 1e-6) continue;
    const u = ((x - ax) * cy - (y - ay) * cx) / w, v = (bx * (y - ay) - by * (x - ax)) / w;
    if (u < 0 || v < 0 || u + v > 1) continue;
    const h = p[i + 1] + u * (p[i + 4] - p[i + 1]) + v * (p[i + 7] - p[i + 1]);
    if (h > z && h < most) z = h;
  }
  return z;
}

/** the place in plain colours for the probes: the model's triangles of a hand's size and more near the bar, the sand */
function layPlain(): void {
  plain.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
  plain.clear();
  const [cx, cy] = middle(), R = 26, put = (pos: Float32Array, nor: Float32Array, col: Uint8Array, n: number): void => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos.subarray(0, n * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor.subarray(0, n * 3), 3));
    g.setAttribute('aCol', new THREE.BufferAttribute(col.subarray(0, n * 4), 4, true));
    const o = new THREE.Mesh(g, flat);
    o.castShadow = o.receiveShadow = true;
    o.frustumCulled = false;
    plain.add(o);
  };
  if (part) {
    const { positions: p, normals: a, colors: c } = part, pos = new Float32Array(p.length), nor = new Float32Array(p.length), col = new Uint8Array(c.length);
    let n = 0;
    for (let t = 0; t < p.length; t += 9) {
      if (Math.abs(p[t] - cx) > R || Math.abs(p[t + 2] + cy) > R) continue;
      const ux = p[t + 3] - p[t], uy = p[t + 4] - p[t + 1], uz = p[t + 5] - p[t + 2], vx = p[t + 6] - p[t], vy = p[t + 7] - p[t + 1], vz = p[t + 8] - p[t + 2];
      if (Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) < 0.02) continue;
      pos.set(p.subarray(t, t + 9), n * 3); nor.set(a.subarray(t, t + 9), n * 3); col.set(c.subarray((t / 3) * 4, (t / 3) * 4 + 12), n * 4);
      n += 3;
    }
    put(pos, nor, col, n);
  }
  const N = 24, S = 6, pos: number[] = [], nor: number[] = [], col: number[] = [];
  for (let j = -N; j < N; j++) for (let i = -N; i < N; i++) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 0], [1, 1], [0, 1]]) {
    const x = cx + (i + a) * S, y = cy + (j + b) * S;
    pos.push(x, sandAt(x, y), -y); nor.push(0, 1, 0); col.push(SAND >> 16, (SAND >> 8) & 255, SAND & 255, 255);
  }
  put(new Float32Array(pos), new Float32Array(nor), new Uint8Array(col), pos.length / 3);
}

/** the sun or the lamps, the sky, and what they make of the shade: the sky's own light for what stands in the open, the
 *  probes round the bar (one bounce and another), and the room as the counter sees it for what shines there */
function relight(): void {
  const [cx, cy] = middle(), z = Math.min(...bar.floors.map((f) => f.z)), top = roofTop() + 1.6, c = main();
  const dir = new THREE.Vector3(Math.sin(az * D) * Math.cos(el * D), Math.sin(el * D), -Math.cos(az * D) * Math.cos(el * D));
  const xs = bar.outline.map((p) => p[0]), ys = bar.outline.map((p) => p[1]), W = Math.max(...xs) - Math.min(...xs) + 6, L = Math.max(...ys) - Math.min(...ys) + 6;
  shared.uNight.value = dark ? 1 : 0;
  sun.color.set(dark ? 0x9db7ff : 0xfff1dd);
  sun.intensity = dark ? 0.3 : 5.5;
  sun.target.position.copy(at([cx, cy, z + 1.5]));
  sun.position.copy(sun.target.position).addScaledVector(dark ? new THREE.Vector3(-0.4, 0.8, 0.45).normalize() : dir, 90);
  const half = Math.max(17, Math.hypot(W, L) / 2 + 4);
  Object.assign(sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 20, far: 170 });
  sun.shadow.camera.updateProjectionMatrix();
  sky.position.copy(sun.target.position);
  sky.visible = domeSky.visible = !dark;
  scene.background = dark ? new THREE.Color().setRGB(0.014, 0.026, 0.066) : null;
  dome.background = scene.background;
  for (const s of [sky, domeSky]) s.material.uniforms.sunPosition.value.copy(dir);
  // (the sand's own light upward, sunlit)
  domeSand.material.color.set(SAND).multiplyScalar(dark ? 0.01 : (5.5 * Math.max(dir.y, 0) + 1) / Math.PI);
  const from = at([c.x, c.y, c.z + 1.5]);
  const near = (bar.lamps ?? []).map(at).sort((a, b) => a.distanceToSquared(from) - b.distanceToSquared(from));
  lamps.forEach((l, i) => { l.intensity = dark && near[i] ? 20 : 0; if (near[i]) l.position.copy(near[i]).y -= 0.12; });
  env?.dispose();
  env = pmrem.fromScene(dome, 0, 0.5, 2000);
  scene.environment = env.texture;
  if (grid) { scene.remove(grid); grid.dispose(); grid = null; }
  room?.dispose();
  room = null;
  if (params.get('probes') === '0') return;
  shown.visible = false; plain.visible = true;
  if (trade) trade.group.visible = false;
  scene.environment = null;
  const H = top - z - 0.25, count = (m: number, s: number): number => Math.max(3, Math.round(m / s) + 1);
  grid = new LightProbeGridWebGL(W, H, L, count(W, 1.9), count(H, 1.3), count(L, 1.9));
  grid.position.copy(at([cx, cy, z + 0.25 + H / 2]));
  scene.add(grid);
  grid.bake(renderer, scene, { cubemapSize: 8, near: 0.05, far: 4500, bounces: 2 });
  scene.environment = env.texture;
  const f = front(c);
  room = pmrem.fromScene(scene, 0, 0.05, 4500, { size: 256, position: at([c.x + f[0] * 0.5, c.y + f[1] * 0.5, c.z + 1.45]) });
  plain.visible = false; shown.visible = true;
  if (trade) trade.group.visible = true;
  adapt = 5;
}

// ---- the goods
let trade: Trade | null = null, stands: Uint8Array | null = null;
async function loadGoods(): Promise<void> {
  const t = new Trade(scene, shared, 300, Math.max(q.tradeNear, 60), (xy, out) => { for (let i = 0; i < out.length; i++) out[i] = sandAt(xy[i * 2], xy[i * 2 + 1]); }, Math.max(q.tradeClose, 30));
  const [b] = await Promise.all([fetch(`${DATA}stands.bin`, { cache: 'no-store' }).then((r) => r.arrayBuffer()), t.load(renderer)]);
  stands = new Uint8Array(b);
  trade = t;
}
/** the city's stands within 25 m of the bar's middle, and none else */
function layGoods(): void {
  if (!trade || !stands) return;
  const [x, y] = middle(), R = 25;
  trade.setCityFile(stands);
  const recs = [...trade.within(x - R, y - R, x + R, y + R)].map((i) => trade!.record(i)!).filter((r) => Math.hypot(r[1] - x, r[2] - y) < R), out = new Float32Array(recs.length * TRADE_REC);
  recs.forEach((r, i) => out.set(r, i * TRADE_REC));
  trade.setCity(out);
}

// ---- the views
/** the counter the views are of: `&c=`, or the first with a back bar, or the first */
const main = (): Counter => bar.counters[Number(params.get('c') ?? -1)] ?? bar.counters.find((c) => c.shelf) ?? bar.counters[0];
/** the way a counter faces its customers */
const front = (c: Counter): [number, number] => [Math.sin(c.heading * D), Math.cos(c.heading * D)];
const VIEWS = ['front', 'counter', 'along', 'close', 'back', 'shelf', 'up', 'top'];
function pose(name: string): Pose {
  const c = main(), f = front(c), t: [number, number] = [f[1], -f[0]], half = c.length / 2;
  /** metres along the counter (to a customer's left), out in front of it, up from its floor */
  const P = (a: number, o: number, u: number): V3 => [c.x + t[0] * a + f[0] * o, c.y + t[1] * a + f[1] * o, c.z + u];
  const back = c.shelf ? (c.shelf.x - c.x) * -f[0] + (c.shelf.y - c.y) * -f[1] : 1.5;
  const [mx, my] = middle(), all = [...bar.outline, ...bar.floors.flatMap((q) => q.outline)], along = all.map((p) => (p[0] - mx) * t[0] + (p[1] - my) * t[1]), deep = all.map((p) => (p[0] - mx) * f[0] + (p[1] - my) * f[1]);
  const W = Math.max(...along) - Math.min(...along), Dp = Math.max(...deep);   // (its terrace too)
  switch (name) {
    case 'counter': return [P(0, c.depth / 2 + 1.6, 1.6), P(0, -Math.min(back, 1.6), 1.06), 62];
    case 'along': return [P(half + 0.7, 0.75, 1.55), P(-half * 0.6, -0.25, 1.0), 58];
    case 'close': return [P(half * 0.8, c.depth / 2 + 0.22, c.top + 0.35), P(half * 0.8 - 1.2, -0.08, c.top + 0.06), 50];
    case 'back': return [P(half * 0.35, 0.35 - Math.min(back, 1.45), 1.68), P(-half * 0.1, 3, 0.95), 66];
    case 'shelf': return [P(0, 0, 0).map((_, i) => (c.shelf ? [c.shelf.x + f[0] * 1.05, c.shelf.y + f[1] * 1.05, c.shelf.z + 1.5][i] : P(0, -0.5, 1.5)[i])) as V3,
      c.shelf ? [c.shelf.x, c.shelf.y, c.shelf.z + 1.36] : P(0, 1, 1.1), 62];
    case 'up': return [P(0, c.depth / 2 + 0.9, 1.45), P(-half * 0.3, -0.6, 3.4), 82];
    case 'top': return [[mx, my - 0.02, c.z + Math.max(W, Dp * 2) * 1.05 + 9], [mx, my, c.z], 50];
    default: {
      const d = Math.max((W / 2) * 1.08 / (Math.tan(30 * D) * Math.max(camera.aspect, 1)), 7.5) + Dp, x = mx + f[0] * d + t[0] * W * 0.18, y = my + f[1] * d + t[1] * W * 0.18;
      // (from the sand, or as much higher as it takes to see the floor's edge over the crest between)
      const ex = mx + f[0] * Dp, ey = my + f[1] * Dp, ez = c.z + 0.1;
      let z = Math.max(standAt(x, y, c.z + 1.2) + 1.7, 1.2);
      for (let k = 1; k < 20; k++) { const s = k / 20, g = sandAt(ex + (x - ex) * s, ey + (y - ey) * s) + 0.35; z = Math.max(z, Math.min(ez + (g - ez) / s, c.z + 9)); }
      return [[x, y, z], [mx + f[0] * Dp * 0.5, my + f[1] * Dp * 0.5, c.z + 1.8], 60];
    }
  }
}
let view = params.get('view') ?? 'counter';
function look(v: string | Pose): void {
  const [cam, to, fov] = typeof v === 'string' ? pose(v) : v;
  view = typeof v === 'string' ? v : '';
  camera.fov = fov;
  camera.updateProjectionMatrix();
  camera.position.copy(at(cam));
  orbit.target.copy(at(to));
  orbit.update();
  adapt = 5;
  draw();
}

// (the exposure an eye would come to there: dim in a bar at noon, dimmer at night, but seen; &ev= holds it)
const eye = Object.assign(document.createElement('canvas'), { width: 64, height: 40 }).getContext('2d', { willReadFrequently: true })!;
let exposure = 0.5, adapt = 3;
function expose(): void {
  if (params.has('ev')) { exposure = Number(params.get('ev')); return; }
  eye.drawImage(renderer.domElement, 0, 0, 64, 40);
  const d = eye.getImageData(0, 0, 64, 40).data;
  let sum = 0;
  const lum = new Float32Array(d.length / 4);
  for (let i = 0; i < lum.length; i++) { lum[i] = ((d[i * 4] * 0.3 + d[i * 4 + 1] * 0.6 + d[i * 4 + 2] * 0.1) / 255) ** 2.2; sum += Math.log(lum[i] + 0.002); }
  const [low, high, mean] = dark ? [0.12, 2.4, 0.07] : [0.3, 1.9, 0.2];
  // (at night for the lit room too, seen from the dark outside: its brightest tenth is not burnt out)
  const k = Math.min(mean / Math.exp(sum / lum.length), dark ? 0.5 / lum.sort()[Math.floor(lum.length * 0.9)] : 9);
  exposure = Math.min(high, Math.max(low, exposure * Math.min(2, Math.max(0.5, k))));
}

/** drawn once, now. In the bar what shines reflects the bar, outside it the sky */
function frame(): void {
  camera.updateMatrixWorld();
  const p = camera.position, xs = bar.outline.map((v) => v[0]), ys = bar.outline.map((v) => v[1]);
  const inside = p.x > Math.min(...xs) && p.x < Math.max(...xs) && -p.z > Math.min(...ys) && -p.z < Math.max(...ys) && p.y < bar.floors[bar.floors.length - 1].z + 4;
  scene.environment = (inside && room ? room : env)?.texture ?? null;
  if (trade) {
    for (let k = 0; k < 4; k++) trade.update(p, dark ? 20.5 : 12);
    let depth: THREE.Material | undefined;
    trade.group.traverse((o) => { depth ??= (o as THREE.Mesh).customDepthMaterial; });
    trade.group.traverse((o) => { const m = o as THREE.InstancedMesh; if (m.isInstancedMesh && !/glass|clear|warm/.test(m.name)) { m.castShadow = m.receiveShadow = true; m.customDepthMaterial ??= depth; } });
  }
  do {
    renderer.toneMappingExposure = exposure;
    renderer.render(scene, camera);
    if (adapt > 0) expose();
  } while (adapt-- > 0);
  adapt = 0;
}

// ---- the page
async function show(id: string, u = params.get('model') ?? ''): Promise<void> {
  const want = id.replace(/^(labadi|laboma)-/, ''), beach = id !== want ? id.split('-')[0] : params.get('beach');
  const b = bars.find((x) => x.id === `${beach}-${want}`) ?? bars.find((x) => x.id === `labadi-${want}` || x.id === `laboma-${want}`);
  if (!b) throw new Error(`no bar ${id}: ${bars.map((x) => x.id).join(', ')}`);
  bar = b;
  if (b.site !== site) { site = b.site; layGround(); }
  const file = u ? u.replace('{bar}', want) : `/__model?kind=landmark&id=${b.site}-beach&full=1`;
  if (file !== url) { await loadModel(file); url = file; }
  layGoods();
  layPlain();
  relight();
  look(view || 'counter');
  draw();
}
const size = (): void => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
addEventListener('resize', size);
size();

function draw(): void {
  if (bare) return;
  const el2 = document.getElementById('panel')!, pick = (h: string, on: boolean, f: () => void): HTMLButtonElement => {
    const b = document.createElement('button');
    b.textContent = h; b.className = on ? 'on' : ''; b.onclick = f;
    return b;
  };
  const head = (s: string): HTMLElement => Object.assign(document.createElement('label'), { textContent: s });
  const row = (cls: string, ...b: HTMLElement[]): HTMLElement => { const r = document.createElement('div'); r.className = cls; r.append(...b); return r; };
  const sel = document.createElement('select'), slide = Object.assign(document.createElement('input'), { type: 'range', min: '8', max: '88', step: '1', value: String(el) });
  for (const beach of ['labadi', 'laboma']) {
    const g = Object.assign(document.createElement('optgroup'), { label: beach === 'labadi' ? 'Labadi' : 'Laboma' });
    for (const b of bars.filter((x) => x.site === beach)) g.append(Object.assign(document.createElement('option'), { value: b.id, textContent: `${b.name} (${b.id.slice(7)})`, selected: b === bar }));
    sel.append(g);
  }
  sel.onchange = () => { note('Loading…'); void show(sel.value).then(() => note('')); };
  slide.onchange = () => { el = Number(slide.value); relight(); };
  el2.replaceChildren(Object.assign(document.createElement('h1'), { textContent: 'Beach bar' }), sel, head('Time'),
    row('row two', pick('Day', !dark, () => night(false)), pick('Night', dark, () => night(true))), head("The sun's height"), slide,
    head('View'), row('row', ...VIEWS.map((v) => pick(v, v === view, () => look(v)))));
}
function night(on: boolean): void { dark = on; relight(); draw(); }

const ready = (async () => {
  const [list, g] = await Promise.all([json<{ bars: Bar[] }>('/blender/sites/beach-bars.json'), json<Record<string, Grid>>('/pipeline/cache/trade/beach/ground.json').catch(() => ({})),
    params.get('goods') === '0' ? null : loadGoods()]);
  bars = list.bars;
  grids = g;
  await show(params.get('bar') ?? 'golden-hour');
  frame();
  note('');
  if (!bare) { renderer.setAnimationLoop(() => { orbit.update(); frame(); }); setInterval(() => { adapt = 1; }, 400); }
})();
ready.catch((e: Error) => note(e.message));
Object.assign(window, { __bar: { ready, views: VIEWS, bars: () => bars.map((b) => b.id), show, look, night, sun: (a: number, e: number) => { az = a; el = e; relight(); }, frame, info: renderer.info } });
