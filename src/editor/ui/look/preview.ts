// Swatches for the look panel (./LookPanel.tsx): a material (src/render/surfaceMaterial.ts MaterialSpec) on a sphere,
// rendered once into a small picture and kept. One small renderer of its own, made on the first swatch asked for (the
// editor's alone: the shipped game has no editor), a lit room as what the sphere reflects (three's RoomEnvironment) and a
// key light for the highlight, the textures drawn by the same GLSL as on the cars (PATTERN_GLSL) on a sphere of 14 cm,
// so a texture's size reads as it will on a car. Asked-for swatches are drawn a few a frame and kept by what they show
// (at most 400): a list of materials costs its first frames once, and nothing after.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { PATTERN_GLSL, type MaterialSpec } from '../../../render/surfaceMaterial';

const SIZE = 128;
const RADIUS = 0.07;
const KEEP = 400;
const PER_FRAME = 4;

interface Stage { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; mat: THREE.MeshPhysicalMaterial; pat: THREE.Vector4; con: { value: number } }
let stage: Stage | null = null;
const kept = new Map<string, string>();
const waiting = new Map<string, { spec: MaterialSpec; done: ((url: string) => void)[] }>();
let frame = 0;

function make(): Stage {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(SIZE, SIZE, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.02).texture;
  pm.dispose();
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(-1, 1.4, 1.2);
  scene.add(key);
  const pat = new THREE.Vector4(), con = { value: 1 };
  const mat = new THREE.MeshPhysicalMaterial({ clearcoatRoughness: 0.05 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uPat = { value: pat };
    sh.uniforms.uCon = con;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObj; varying vec3 vObjN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position; vObjN = normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vObj; varying vec3 vObjN;\nuniform vec4 uPat; uniform float uCon;\n${PATTERN_GLSL}`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
        if (uPat.x > 0.5) {
          float lPw;
          vec3 lPr = surfacePattern(uPat.x, vObj, normalize(vObjN), uPat.y, uPat.z, lPw);
          diffuseColor.rgb *= max(0.0, 1.0 + (lPr.x - 1.0) * uCon);
          roughnessFactor = clamp(roughnessFactor + lPr.y * uCon, 0.02, 1.0);
          if (lPr.z != 0.0 && uPat.w > 0.0) normal = surfaceBump(-vViewPosition, normal, lPr.z * uPat.w);
        }`);
  };
  mat.customProgramCacheKey = () => 'look-swatch';
  const ball = new THREE.Mesh(new THREE.SphereGeometry(RADIUS, 64, 48), mat);
  scene.add(ball);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 2);
  camera.position.set(0, 0.04, RADIUS / Math.tan((15 * Math.PI) / 180) * 1.12);
  camera.lookAt(0, 0, 0);
  return { renderer, scene, camera, mat, pat, con };
}

/** what a swatch shows, as a key (its name and library id aside) */
const keyOf = (m: MaterialSpec, glass: boolean) => JSON.stringify([glass, m.colour, m.rough, m.metal, m.coat, m.reflect, m.clear, m.glow, m.pattern, m.scale, m.rotate, m.relief, m.contrast]);

function draw(s: Stage, m: MaterialSpec, glass: boolean): string {
  const c = new THREE.Color(m.colour);
  s.mat.color.copy(c);
  s.mat.roughness = glass ? 0.02 + 0.2 * m.rough : m.rough;
  s.mat.metalness = glass ? 0 : m.metal;
  s.mat.clearcoat = glass ? 1 : m.coat;
  s.mat.envMapIntensity = 1 + m.reflect * (glass ? 0.5 : 1);
  s.mat.emissive.copy(c).multiplyScalar(m.glow * 0.6);
  // (glass: as much of what is behind it shows as it lets through, its tint in what it reflects)
  s.mat.transparent = glass;
  s.mat.opacity = glass ? Math.min(1, 0.35 + 0.65 * (1 - m.clear)) : 1;
  s.mat.depthWrite = !glass;
  s.pat.set(glass ? 0 : m.pattern, Math.max(0.001, m.scale), (m.rotate * Math.PI) / 180, m.relief);
  s.con.value = m.contrast;
  s.renderer.render(s.scene, s.camera);
  return s.renderer.domElement.toDataURL('image/png');
}

function pump(): void {
  frame = 0;
  if (!waiting.size) return;
  stage ??= make();
  let n = 0;
  for (const [key, w] of waiting) {
    if (n++ >= PER_FRAME) break;
    waiting.delete(key);
    const url = draw(stage, w.spec, key.startsWith('[true'));
    if (kept.size >= KEEP) kept.delete(kept.keys().next().value!);
    kept.set(key, url);
    for (const f of w.done) f(url);
  }
  if (waiting.size) frame = requestAnimationFrame(pump);
}

/** the swatch of `m` (a picture's URL) at once if it was drawn before, else undefined and `done` called when it is */
export function swatch(m: MaterialSpec, glass: boolean, done: (url: string) => void): string | undefined {
  const key = keyOf(m, glass), got = kept.get(key);
  if (got) { kept.delete(key); kept.set(key, got); return got; }
  const w = waiting.get(key);
  if (w) w.done.push(done); else waiting.set(key, { spec: m, done: [done] });
  if (!frame) frame = requestAnimationFrame(pump);
  return undefined;
}
