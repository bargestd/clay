// The stone material on its own (Kobina, 9 Dec 2026: working on one system, every other system off in its tests): a
// bank of stone pitching at 1 in 1.5 and an apron of stones on the level, in a bare scene with a sun and a sky light, so
// what each depth technique costs and how it looks can be seen apart from the city (docs/research/stone-surfaces/
// README.md, D6). On the look server: http://127.0.0.1:5271/tools/stone/stone.html?pose=bank&relief=8&method=3
//
// URL: kind (pitch | riprap), shape (0 polygonal, 1 rounded, 2 squared, 3 flagstone), relief (ST_RELIEF: 0, 1, steps),
// method (ST_METHOD 0..5), pose (bank, face, down25, down60, down150, oblique30, along), tex (the arrays' folder),
// size (px, for the canvas: e.g. 2560x1440), off (1: the plain flat colour, the cost's zero).
// window.__st: setPose(name), frames(n) -> the median, p90 and worst frame interval of the next n frames, shot(name).
import * as THREE from 'three';
import { loadKtx2 } from '../../src/render/ktx2';
import { ANTI_TILE_GLSL, AT_CELL } from '../../src/render/antiTile';
import { MORTAR_TILE, STONE_GLSL, STONE_KINDS } from '../../src/surface/stone';

const q = new URLSearchParams(location.search);
const kindName = (q.get('kind') ?? 'pitch') as 'pitch' | 'riprap';
const look = { ...STONE_KINDS[kindName] };
if (q.has('shape')) look.shape = Number(q.get('shape'));
const relief = Number(q.get('relief') ?? 8), method = Number(q.get('method') ?? 3), off = q.get('off') === '1';
const tex = q.get('tex') ?? '/textures/';
const [W, H] = (q.get('size') ?? '').split('x').map(Number);

const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
renderer.setPixelRatio(W ? 1 : Math.min(devicePixelRatio, 2));
if (W) renderer.setSize(W, H, false); else renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fc2e0);
const sun = new THREE.DirectionalLight(0xfff1dc, 3.2);
sun.position.set(-30, 40, 25);
scene.add(sun, new THREE.HemisphereLight(0xbcd4ec, 0x6b5a48, 0.9));
const camera = new THREE.PerspectiveCamera(60, (W || innerWidth) / (H || innerHeight), 0.05, 2000);

// the bank: 60 m along x, rising 8 m over 12 m inland (-z) at 1 in 1.5; the apron: 120 x 120 m on the level in front
const bankRise = 8, bankRun = 12;
const bank = new THREE.PlaneGeometry(60, Math.hypot(bankRise, bankRun), 60, 12);
bank.rotateX(-Math.PI / 2 + Math.atan2(bankRise, bankRun));
bank.translate(0, bankRise / 2, -bankRun / 2);
const apron = new THREE.PlaneGeometry(120, 120, 1, 1);
apron.rotateX(-Math.PI / 2);
apron.translate(0, 0, 60);

const u = { uAlbedo: { value: null as THREE.Texture | null }, uNormal: { value: null as THREE.Texture | null }, uOrm: { value: null as THREE.Texture | null } };
function stoneMaterial(slope: boolean): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
  const k = look;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vW;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vW;
        uniform mediump sampler2DArray uAlbedo; uniform mediump sampler2DArray uNormal; uniform mediump sampler2DArray uOrm;
        #define ST_N uNormal
        #define ST_RELIEF ${off ? 0 : relief}
        #define ST_METHOD ${method}
        ${ANTI_TILE_GLSL}
        ${STONE_GLSL}
        StOut stO;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          // the face's frame: x along, y up its slope, z out of it; metres along and up
          vec3 T = vec3(1.0, 0.0, 0.0);
          vec3 N = ${slope ? 'normalize(vec3(0.0, ' + bankRun + '.0, ' + bankRise + '.0))' : 'vec3(0.0, 1.0, 0.0)'};
          vec3 B = cross(N, T);
          vec2 pm = vec2(dot(vW, T), dot(vW, B));
          vec2 dx = dFdx(pm), dy = dFdy(pm);
          vec3 V = normalize(cameraPosition - vW);
          vec3 Vt = vec3(dot(V, T), dot(V, B), dot(V, N));
          vec3 L = normalize(vec3(${sun.position.x}, ${sun.position.y}, ${sun.position.z}));
          vec3 Lt = vec3(dot(L, T), dot(L, B), dot(L, N));
          float dist = length(cameraPosition - vW);
          float px = max(length(dx), length(dy));
          float nearK = ${off ? "0.0" : "1.0 - smoothstep(0.08, 0.15, px)"};
          float reliefK = 1.0 - smoothstep(15.0, 25.0, dist);
          StSurf s = StSurf(${k.kind.toFixed(1)}, ${k.shape.toFixed(1)}, ${k.size}, ${k.depth}, ${k.joint}, ${k.mortar}, ${k.round});
          // the mortar's scan, as the road shader reads it: the old concrete, anti-tiled
          vec3 mK = vec3(1.0);
          if (nearK > 0.0) {
            vec2 mq = pm / ${MORTAR_TILE.toFixed(1)};
            AtS ma = atAt(atHex(pm / (${MORTAR_TILE.toFixed(1)} * ${AT_CELL.toFixed(2)})), mq, vec2(0.0), true);
            vec3 mean = textureLod(uAlbedo, vec3(0.5, 0.5, ST_L_MORTAR), 16.0).rgb, sc;
            AT_ALBM(sc, ma, uAlbedo, ST_L_MORTAR, dx / ${MORTAR_TILE.toFixed(1)}, dy / ${MORTAR_TILE.toFixed(1)}, mean);
            mK = sc / max(mean, vec3(0.02));
          }
          stO = stoneSurface(s, pm, dx, dy, Vt, Lt, nearK, reliefK, mK);
          diffuseColor.rgb = stO.col;
          stO.tn = normalize(T * stO.tn.x + B * stO.tn.y + N * stO.tn.z);
        }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = stO.rough;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize((viewMatrix * vec4(stO.tn, 0.0)).xyz);');
  };
  m.customProgramCacheKey = () => `stone-${slope}-${relief}-${method}-${off}-${kindName}-${k.shape}`;
  return m;
}
scene.add(new THREE.Mesh(bank, stoneMaterial(true)), new THREE.Mesh(apron, stoneMaterial(false)));

// the poses: the bank at a driver's eye beside it and along it (the worst: it fills the side of the view at a grazing
// angle), face-on close, the apron straight down from 25, 60 and 150 m (the repeat check), an oblique from 30 m
const POSES: Record<string, [number[], number[]]> = {
  bank: [[0, 1.3, 4], [-25, 2.5, -4]],
  along: [[-25, 1.3, 2.5], [25, 2.0, -3]],
  face: [[0, 3.2, 1.2], [0, 3.6, -4]],
  close: [[0, 1.5, 1.0], [0, 1.2, -1.0]],
  down25: [[0, 25, 60], [0, 0, 60.001]],
  down60: [[0, 60, 60], [0, 0, 60.001]],
  down150: [[0, 150, 60], [0, 0, 60.001]],
  oblique30: [[-20, 30, 100], [5, 0, 60]],
  full: [[0, 4.5, 3.5], [0, 2.0, -6]],
};
function setPose(name: string): void {
  const [p, t] = POSES[name] ?? POSES.bank;
  camera.position.set(p[0], p[1], p[2]);
  camera.lookAt(t[0], t[1], t[2]);
}
setPose(q.get('pose') ?? 'bank');

const hud = document.getElementById('hud')!;
const times: number[] = [];
let last = performance.now(), want = 0, done: ((r: object) => void) | null = null;
function frame(): void {
  const t = performance.now();
  if (want > 0) {
    times.push(t - last);
    if (times.length >= want && done) {
      const s = [...times].sort((a, b) => a - b);
      done({ median: s[s.length >> 1], p90: s[Math.floor(s.length * 0.9)], worst: s[s.length - 1], n: s.length });
      want = 0; done = null;
    }
  }
  last = t;
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
const ready = loadKtx2(renderer, ['roads_albedo.ktx2', 'roads_normal_stones.ktx2', 'roads_orm.ktx2'].map((f) => tex + f),
  { repeat: true, color: [true, false, false], aniso: 4 }).then((r) => {
  [u.uAlbedo.value, u.uNormal.value, u.uOrm.value] = r.textures;
  hud.textContent = `${kindName} shape ${look.shape} relief ${relief} method ${method}${off ? ' OFF' : ''}`;
  if (q.get('hud') === '0') hud.style.display = 'none';
  return renderer.compileAsync(scene, camera);
});
requestAnimationFrame(frame);

(window as unknown as { __st: object }).__st = {
  ready,
  setPose,
  frames: (n: number) => new Promise((r) => { times.length = 0; want = n; done = r; }),
  shot: async (name: string) => {
    renderer.render(scene, camera);
    const url = renderer.domElement.toDataURL('image/jpeg', 0.9);
    await fetch(`/__shot/${name}.jpg`, { method: 'POST', body: url });
  },
  info: () => ({ calls: renderer.info.render.calls, programs: renderer.info.programs?.length }),
};
