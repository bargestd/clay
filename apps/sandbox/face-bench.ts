// The street face's micro-bench (PLAN.md Phase 6: blink and talk as Quality fields, each measured; ADR-0010): N
// instances of a baked Adam body (the default DNA, every vertex with its three channels: src/human/streetFace.ts)
// in rows before the camera, drawn with the street's chunk compiled four ways: off, blink, talk, both. Each variant:
// 40 frames to warm, then `frames` measured, the GPU's time per frame by EXT_disjoint_timer_query_webgl2 where the
// browser has it, and the frame's wall time; the variants interleaved over `rounds`, each variant's median of its
// rounds' medians. Then the proof it moves: person 0's face close up at a blink and mid-word, and at rest (window
// .__faceBench.show). Adam's people join the street in Phase 10; this prices the channels on Adam's own
// bodies now. tools/human/face_bench.mjs drives it; ?n=<people>&frames=<n>&rounds=<n>&radius=<m>.
import * as THREE from 'three';
import { HumanClient } from '../../src/human/client';
import { DNA_DEFAULT } from '../../src/human/dna.gen';
import { STREET_FACE_PARS, STREET_FACE_POSITION, streetBlink, streetChannels, streetTalk } from '../../src/human/streetFace';
import { hash32 } from '../../src/human/expressions';

type Variant = 'off' | 'blink' | 'talk' | 'both';
interface Row { variant: Variant; frames: number; gpuMs: { p50: number; p90: number; rounds: number[] } | null; wallMs: { p50: number; p90: number } }

const q = new URLSearchParams(location.search);
const N = Number(q.get('n') ?? 64), FRAMES = Number(q.get('frames') ?? 240), RADIUS = Number(q.get('radius') ?? 1000), ROUNDS = Number(q.get('rounds') ?? 3);
const note = document.getElementById('note')!;
const canvas = document.getElementById('view') as HTMLCanvasElement;
const pct = (a: number[], p: number) => { const s = [...a].sort((x, y) => x - y); return +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(3); };

async function main(): Promise<void> {
  const client = new HumanClient();
  const load = await client.ask({ type: 'load', url: new URL('/data/v1/npc/human/', location.href).href });
  if (load.type !== 'load') throw new Error(`load: ${load.type}`);
  const topo = load.topology;
  const r = await client.ask({ type: 'bake', dna: JSON.stringify(DNA_DEFAULT), expr: true });
  if (r.type !== 'bake' || !r.bake.expr) throw new Error(`bake: ${r.type}`);
  const t0 = performance.now();
  const ch = streetChannels(r.bake.expr, topo.expressions);
  const channelsMs = performance.now() - t0;

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(r.bake.position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(r.bake.normal, 3));
  const ib = new THREE.InterleavedBuffer(ch, 9);
  g.setAttribute('aBlinkL', new THREE.InterleavedBufferAttribute(ib, 3, 0));
  g.setAttribute('aBlinkR', new THREE.InterleavedBufferAttribute(ib, 3, 3));
  g.setAttribute('aTalk', new THREE.InterleavedBufferAttribute(ib, 3, 6));
  const bodyIndex = topo.groups.length >= 2 ? topo.index.subarray(0, topo.groups[1]) : topo.index;
  g.setIndex(new THREE.BufferAttribute(bodyIndex, 1));
  const seeds = new Float32Array(N).map((_, i) => hash32(i * 977 + 13) & 0xffffff);
  g.setAttribute('aFaceSeed', new THREE.InstancedBufferAttribute(seeds, 1));

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1);
  renderer.setSize(innerWidth, innerHeight, false);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x8a8378);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x554433, 1.2));
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.position.set(3, 6, 4);
  scene.add(sun);
  const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 200);
  camera.position.set(0, 1.6, 2);
  camera.lookAt(0, 1.4, -10);
  const time = { value: 0 };
  const material = (v: Variant) => {
    const m = new THREE.MeshStandardMaterial({ color: 0x9a6a4f, roughness: 0.6 });
    m.defines = {};
    if (v === 'blink' || v === 'both') m.defines.CHM_FACE_BLINK = '';
    if (v === 'talk' || v === 'both') m.defines.CHM_FACE_TALK = '';
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uFaceTime: time, uFaceBlinkR: { value: RADIUS }, uFaceTalkR: { value: RADIUS } });
      sh.vertexShader = STREET_FACE_PARS + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${STREET_FACE_POSITION}`);
    };
    m.customProgramCacheKey = () => `chm-face-bench-${v}`;
    return m;
  };
  const mesh = new THREE.InstancedMesh<THREE.BufferGeometry, THREE.Material>(g, material('off'), N);
  const per = 8, m4 = new THREE.Matrix4(), rot = new THREE.Quaternion();
  for (let i = 0; i < N; i++) {
    const row = Math.floor(i / per), col = i % per;
    rot.setFromAxisAngle(new THREE.Vector3(0, 1, 0), ((hash32(i) % 60) - 30) * (Math.PI / 180));
    m4.compose(new THREE.Vector3((col - (per - 1) / 2) * 0.9, 0, -1 - row * 1.4), rot, new THREE.Vector3(1, 1, 1));
    mesh.setMatrixAt(i, m4);
  }
  mesh.frustumCulled = false;
  scene.add(mesh);

  const gl = renderer.getContext() as WebGL2RenderingContext;
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2') as { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null;
  const frame = () => new Promise<number>((ok) => requestAnimationFrame(ok));
  const mats = new Map<Variant, THREE.Material>();
  const VARIANTS: Variant[] = ['off', 'blink', 'talk', 'both'];
  for (const v of VARIANTS) mats.set(v, material(v));
  /** one variant's frames: GPU ms (timer) and wall ms */
  const run = async (v: Variant) => {
    mesh.material = mats.get(v)!;
    note.textContent = `${N} people · ${v}`;
    const gpu: number[] = [], wall: number[] = [], pending: WebGLQuery[] = [];
    const drain = () => {
      while (pending.length && gl.getQueryParameter(pending[0], gl.QUERY_RESULT_AVAILABLE)) {
        const qq = pending.shift()!;
        if (!gl.getParameter(ext!.GPU_DISJOINT_EXT)) gpu.push(Number(gl.getQueryParameter(qq, gl.QUERY_RESULT)) / 1e6);
        gl.deleteQuery(qq);
      }
    };
    let last = await frame();
    for (let f = 0; f < 30 + FRAMES; f++) {
      time.value = 3 + f / 60;
      const qy = ext ? gl.createQuery() : null;
      if (qy && ext) gl.beginQuery(ext.TIME_ELAPSED_EXT, qy);
      renderer.render(scene, camera);
      if (qy && ext) { gl.endQuery(ext.TIME_ELAPSED_EXT); if (f >= 30) pending.push(qy); else gl.deleteQuery(qy); }
      const now = await frame();
      if (f >= 30) wall.push(now - last);
      last = now;
      if (ext) drain();
    }
    for (let k = 0; k < 30 && pending.length; k++) { await frame(); drain(); }
    return { gpu, wall };
  };
  const got = new Map<Variant, { gpu: number[]; wall: number[]; rounds: number[] }>(VARIANTS.map((v) => [v, { gpu: [], wall: [], rounds: [] }]));
  for (let r = 0; r < ROUNDS; r++) {
    // (each round in another order: the GPU's clocks drift, and no variant always comes first)
    const order = VARIANTS.map((_, i) => VARIANTS[(i + r) % VARIANTS.length]);
    for (const v of order) {
      const x = await run(v), g = got.get(v)!;
      g.gpu.push(...x.gpu);
      g.wall.push(...x.wall);
      if (x.gpu.length) g.rounds.push(pct(x.gpu, 0.5));
    }
  }
  const rows: Row[] = VARIANTS.map((v) => {
    const g = got.get(v)!;
    return { variant: v, frames: g.wall.length, gpuMs: g.gpu.length ? { p50: pct(g.rounds, 0.5), p90: pct(g.gpu, 0.9), rounds: g.rounds } : null, wallMs: { p50: pct(g.wall, 0.5), p90: pct(g.wall, 0.9) } };
  });

  // ---- the proof it moves: person 0 close up, at its first full blink, mid-word, and at rest
  const seed0 = seeds[0];
  let tBlink = 0, tTalk = 0, tRest = 0;
  for (let t = 0; t < 60 && !(tBlink && tTalk && tRest); t += 0.005) {
    if (!tBlink && streetBlink(t, seed0) >= 0.999) tBlink = t;
    if (!tTalk && streetTalk(t, seed0) > 0.8 && streetBlink(t, seed0) === 0) tTalk = t;
    if (!tRest && t > 1 && streetTalk(t, seed0) === 0 && streetBlink(t, seed0) === 0) tRest = t;
  }
  const head = new THREE.Vector3(), m0 = new THREE.Matrix4();
  mesh.getMatrixAt(0, m0);
  head.set(0, 1.515, 0.1).applyMatrix4(m0);
  const fwd = new THREE.Vector3(0, 0, 1).transformDirection(m0);
  camera.position.copy(head).addScaledVector(fwd, 0.62);
  camera.lookAt(head);
  camera.fov = 30;
  camera.updateProjectionMatrix();
  mesh.material = mats.get('both')!;
  const show = (t: number) => { time.value = t; renderer.render(scene, camera); };
  const tris = (bodyIndex.length / 3) * N;
  const result = { people: N, frames: FRAMES, rounds: ROUNDS, radius: RADIUS, proof: { seed: seed0, blinkAt: +tBlink.toFixed(3), talkAt: +tTalk.toFixed(3), restAt: +tRest.toFixed(3) }, vertices: topo.vertices, triangles: tris, channelsMs: +channelsMs.toFixed(2), timer: !!ext,
    gpu: (gl.getExtension('WEBGL_debug_renderer_info') ? gl.getParameter(0x9246) : gl.getParameter(gl.RENDERER)) as string, rows };
  note.textContent = `${N} people: done`;
  Object.assign(window, { __faceBench: { done: true, result, show } });
}

main().catch((e: unknown) => { note.textContent = String(e); Object.assign(window, { __faceBench: { done: true, error: String(e) } }); });
