// The crack fracture test page (tools/crack/run.html). Not part of the game.
import * as THREE from 'three';
import type { Blow, CrackPattern } from '../../src/destruct/crackPattern';
import { fracture, mergeBroken, type Broken, type FaceFrame, type Fractured, type Solid } from '../../src/destruct/crackFracture';
import { jerseyFracture, wallFracture, type FractureLook } from '../../src/destruct/blows';
import { CRACK_GLSL, crackStrips, reach } from '../../src/destruct/crackStrips';
import { initFractureKernel } from '../../src/destruct/kernel';
import genWasmUrl from '../../src/wasm/pkg/accra_gen_bg.wasm?url';

// (the Rust kernels, as the walls job has them; ?ts=1 the TypeScript's)
if (new URLSearchParams(location.search).get('ts') !== '1') await initFractureKernel(genWasmUrl);

const q = new URLSearchParams(location.search);
const what = q.get('what') ?? 'wall', level = Number(q.get('level') ?? 3), kJ = Number(q.get('kJ') ?? 60);
const seed = Number(q.get('seed') ?? 7), apart = Number(q.get('apart') ?? 0.6), view = q.get('view') ?? 'oblique';

// ---- the record's fracture, as the walls job makes it (src/destruct/blows.ts) ----
const T = 0.2, H = 2.0;
const fLook: FractureLook = { cap: Number(q.get('cap') ?? 28), rubbleCap: Number(q.get('rubble') ?? 24), rough: q.get('rough') === '0' ? 0 : Number(q.get('len') ?? 0.04),
  minCrack: Number(q.get('min') ?? 0.00015) };
const hit = { level, kJ, h: Number(q.get('h') ?? (what === 'jersey' ? 0.5 : 0.55)), seed };
const placed = what === 'jersey' ? jerseyFracture(hit, fLook) : wallFracture(hit, H, T, q.get("bond") === "0" ? null : [0.45, 0.225], fLook);
const solid: Solid | Solid[] = placed.spec.solid, frame: FaceFrame = placed.spec.frame, blow: Blow = placed.spec.blow;
const t0 = performance.now();
const fr: Fractured = fracture(placed.spec);
const t1 = performance.now();
const pat: CrackPattern = fr.pattern, rest = fr.rest;
const tris = (b: Broken | null) => (b ? b.indices.length / 3 : 0);

// ---- drawing ----
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fb4c8);
const cam = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.01, 200);
// (a small orbit of our own: a new dependency would make the shared look server rebuild and reload other pages)
const ctl = {
  target: new THREE.Vector3(), r: 4, az: 0, el: 0.3,
  set(from: THREE.Vector3, to: THREE.Vector3) { this.target.copy(to); const d = from.clone().sub(to); this.r = d.length(); this.az = Math.atan2(d.x, d.z); this.el = Math.asin(d.y / this.r); },
  update() { cam.position.set(this.target.x + this.r * Math.cos(this.el) * Math.sin(this.az), this.target.y + this.r * Math.sin(this.el), this.target.z + this.r * Math.cos(this.el) * Math.cos(this.az)); cam.lookAt(this.target); },
};
{
  let drag: [number, number] | null = null;
  renderer.domElement.addEventListener('pointerdown', (e) => { drag = [e.clientX, e.clientY]; });
  addEventListener('pointerup', () => { drag = null; });
  addEventListener('pointermove', (e) => { if (!drag) return; ctl.az -= (e.clientX - drag[0]) * 0.008; ctl.el = Math.max(-1.4, Math.min(1.5, ctl.el + (e.clientY - drag[1]) * 0.008)); drag = [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener('wheel', (e) => { ctl.r *= Math.exp(e.deltaY * 0.001); e.preventDefault(); }, { passive: false });
}
scene.add(new THREE.HemisphereLight(0xdfe8f0, 0x6b5a44, 1.1));
const sun = new THREE.DirectionalLight(0xfff2dc, 2.6);
sun.position.set(-3, 6, 5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6 });
scene.add(sun);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ color: 0x8a7a62, roughness: 1 }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

// the render's stipple and the broken block's grain, painted once
function grain(base: [number, number, number], amp: number, seedN: number): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d')!, img = g.createImageData(256, 256);
  let s = seedN;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let k = 0; k < 256 * 256; k++) { const n = (rnd() - 0.5) * amp; img.data.set([base[0] + n, base[1] + n, base[2] + n * 0.9, 255], k * 4); }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.repeat.set(4, 4);
  return t;
}
const outerMat = new THREE.MeshStandardMaterial({ map: grain(what === 'jersey' ? [196, 194, 188] : [214, 208, 192], 26, 1), roughness: 0.95 });
const innerMat = new THREE.MeshStandardMaterial({ map: grain([146, 140, 128], 60, 2), roughness: 1 });

function meshOf(b: Broken): THREE.Mesh {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(b.positions, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(b.normals, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(b.uvs, 2));
  g.setIndex(new THREE.BufferAttribute(b.indices, 1));
  g.addGroup(0, b.outer, 0); g.addGroup(b.outer, b.indices.length - b.outer, 1);
  const m = new THREE.Mesh(g, [outerMat, innerMat]);
  m.castShadow = m.receiveShadow = true;
  return m;
}
const whole = rest ?? mergeBroken((Array.isArray(solid) ? solid : [solid]).map((x) => ({ ...x, outer: x.indices.length, hulls: [] })))!;
void T;
scene.add(meshOf(whole));
// the pieces, drawn moved away from the blow (out of the back) and turned a little, to see their shapes
let s = seed * 9301 + 49297;
const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
const back = frame.du.clone().cross(frame.dv).negate();
for (const b of q.get('hide') === 'pieces' ? [] : fr.bodies) {
  const m = meshOf(b.mesh);
  const pivot = new THREE.Group(); pivot.position.set(...b.c); scene.add(pivot); pivot.add(m);
  pivot.position.addScaledVector(back, apart * (0.4 + 0.8 * rnd())).add(new THREE.Vector3((rnd() - 0.5) * apart * 0.6, -apart * 0.2 * rnd(), 0));
  pivot.rotation.set((rnd() - 0.5) * apart * 0.8, (rnd() - 0.5) * apart * 0.8, (rnd() - 0.5) * apart * 0.8);
}
// the rubble boxes, where their pieces were (moved as far)
for (let k = 0; k < fr.rubble.length && q.get('hide') !== 'pieces'; k += 6) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(fr.rubble[k + 3] * 2, fr.rubble[k + 4] * 2, fr.rubble[k + 5] * 2), innerMat);
  m.position.set(fr.rubble[k], fr.rubble[k + 1], fr.rubble[k + 2]).addScaledVector(back, apart * (0.6 + 0.8 * rnd()));
  m.castShadow = true; scene.add(m);
}

// the cracks on what stays: strips over the face, shaded as the game's facade shader does (src/destruct/crackStrips.ts)
{
  const st = crackStrips(fr.lines);
  const n = st.side.length, P = new Float32Array(n * 3), UV = new Float32Array(n * 2), A = new Float32Array(n), W = new Float32Array(n);
  const nrm = frame.du.clone().cross(frame.dv), p = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const u = st.uv[2 * i], v = st.uv[2 * i + 1];
    p.copy(frame.o).addScaledVector(frame.du, u).addScaledVector(frame.dv, v);
    if (placed.spec.faceOff) p.addScaledVector(nrm, placed.spec.faceOff(v));
    P.set([p.x, p.y, p.z], 3 * i); UV[2 * i] = u; UV[2 * i + 1] = v;
    A[i] = st.side[i] ? 1 : -1; W[i] = st.half[i];
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.BufferAttribute(UV, 2));
  g.setAttribute('aSide', new THREE.BufferAttribute(A, 1)); g.setAttribute('aHalf', new THREE.BufferAttribute(W, 1));
  g.setIndex(new THREE.BufferAttribute(st.index, 1)); g.computeVertexNormals();
  const mat = outerMat.clone();
  mat.polygonOffset = true; mat.polygonOffsetFactor = -2; mat.polygonOffsetUnits = -4;
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aSide; attribute float aHalf; varying float vA; varying float vW; varying vec2 vUvM;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvW = aHalf; vA = aSide * ${'(2.6 * aHalf + 0.002)'}; vUvM = uv;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vA; varying float vW; varying vec2 vUvM;
      float vh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f); return mix(mix(vh(i), vh(i + vec2(1, 0)), u.x), mix(vh(i + vec2(0, 1)), vh(i + vec2(1, 1)), u.x), u.y); }
      ${CRACK_GLSL}`)
      .replace('#include <map_fragment>', '#include <map_fragment>\n{ float px = max(max(fwidth(vUvM.x), fwidth(vUvM.y)), 1e-5); diffuseColor.rgb = crackShade(diffuseColor.rgb, vA, vW, px, vUvM); }');
  };
  void reach;
  scene.add(new THREE.Mesh(g, mat));
}

// ---- views ----
const mid = new THREE.Vector3(blow.u, what === 'jersey' ? 0.4 : 0.9, 0);
void solid;
const views: Record<string, [number, number, number]> = {
  front: [blow.u, 1.0, 4.2], oblique: [blow.u + 3.2, 1.6, 3.6], back: [blow.u - 2.4, 1.4, -3.8],
  close: [blow.u + 0.3, blow.v + 0.2, 1.1], top: [blow.u, 5.5, 0.6], low: [blow.u + 1.5, 0.3, 2.4],
  edge: [blow.u - blow.breach + 0.9, 1.25, 0.9], edgeback: [blow.u - blow.breach + 0.9, 1.25, -0.9],
};
function look(name: string) {
  const v = views[name] ?? views.oblique;
  const tgt = name === 'close' ? new THREE.Vector3(blow.u, blow.v, 0) : name.startsWith('edge') ? new THREE.Vector3(blow.u - blow.breach + 0.1, 0.95, 0) : mid;
  ctl.set(new THREE.Vector3(...v), tgt); ctl.update();
}
look(view);
const info = document.getElementById('info')!;
const stats = {
  what, level, kJ, seed, cracks: pat.cracks.length, lines: fr.lines.length, freed: pat.pieces.length, bodies: fr.bodies.length, rubble: fr.rubble.length / 6,
  parts: fr.bodies.reduce((a, b) => a + b.mesh.hulls.length, 0), kg: fr.bodies.map((b) => Math.round(b.mass)).join(' '),
  ms: { cracks: +pat.ms[0].toFixed(1), core: +pat.ms[1].toFixed(1), regions: +pat.ms[2].toFixed(1), pieces: +fr.ms.pieces.toFixed(1), rest: +fr.ms.rest.toFixed(1),
    rough: +fr.ms.rough.toFixed(1), total: +(t1 - t0).toFixed(1) },
  tris: { pieces: fr.bodies.reduce((a, b) => a + tris(b.mesh), 0), rest: tris(rest) },
};
info.textContent = JSON.stringify(stats, null, 1).replace(/[{}"]/g, '').trim();
(window as unknown as { __crack: unknown }).__crack = {
  stats, look, pat, blow, scene, fr,
  shot: async (name: string) => {
    renderer.render(scene, cam);
    const url = renderer.domElement.toDataURL('image/jpeg', 0.9);
    await fetch('/__shot/crack/' + name + '.jpg', { method: 'POST', body: url });
    return name;
  },
};
const loop = () => { ctl.update(); renderer.render(scene, cam); requestAnimationFrame(loop); };
loop();
addEventListener('resize', () => { cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });
