// White box and normals (the status bar's view modes, src/editor/tools.ts viewMode): while editing, everything in the
// city is drawn without its materials' painting: the ground, the roads, the buildings, the hand-built models, the
// trees and grass, the vehicles, people and birds, the sea life, the cables and the street furniture. White box lights
// them a plain white (the roads grey, glass pale blue, the sea a flat grey-blue); normals colours them by which way
// their surfaces face, in the camera's frame (three's MeshNormalMaterial colours). What only paints on something else
// is not drawn: the decals, the road markings, the blob shadows, smoke, rain. The sky is left as it is.
//
// Each model keeps its own vertex shader, since that is where its shape comes from (the terrain's heights, the street
// life's places from the simulation's snapshot, the wind in the trees, the packed faces of the authored buildings).
// While plain, a material's program is a second one beside its own (another cache key): for three's lit materials its
// fragment shader is a few lines (the normal, then the colour), so the first switch compiles little; what cuts holes
// (alpha-tested leaves) or is a shader of its own keeps its fragment shader with the colour replaced at the end. White
// box or normals is one uniform shared by every material. Back to textured, every material is on its own program
// again, untouched (both stay compiled, so later switches compile nothing). gpuocean is a pass of its own: while plain,
// it is off and the plain sea plane under it shows. Chunks that stream in meanwhile are seen to as they arrive: a frame
// compares a few child counts and looks only at what changed.
import * as THREE from 'three';
import { useEditor } from '@sculptor/state/store';
import { host } from './host';
import { onFrame } from './frame';
import { useTools, type ViewMode } from './tools';

/** 0: the models' own colours, 1: white box, 2: normals (the one uniform every wrapped material reads) */
const PLAIN = { value: 0 };
const MODE_VALUE: Record<ViewMode, number> = { textured: 0, white: 1, normals: 2 };

/** what is not drawn at all while plain */
const NONE = new THREE.MeshBasicMaterial({ visible: false });
NONE.name = 'whitebox';

/** white box's colours: a solid, a road surface, glass, the sea, a cable */
type Albedo = 'w' | 'r' | 'g' | 's' | 'l';
const ALBEDO: Record<Albedo, string> = {
  w: 'vec3(0.88, 0.87, 0.85)', r: 'vec3(0.5, 0.51, 0.53)', g: 'vec3(0.66, 0.74, 0.8)', s: 'vec3(0.42, 0.53, 0.58)', l: 'vec3(0.25)',
};

/** the end of a fragment shader while plain: lit white from a fixed sky direction, or the normal as a colour. Without a
 *  normal (unlit or custom shaders: the far tree impostors, the far traffic, cables) the surface faces the camera. */
function plainEnd(albedo: Albedo, hasNormal: boolean): string {
  return `
  if (uPlainMode > 0.5) {
    vec3 plainN = ${hasNormal ? 'normalize(normal)' : 'vec3(0.0, 0.0, 1.0)'};
    if (uPlainMode < 1.5) {
      vec3 plainL = normalize((viewMatrix * vec4(0.35, 0.85, 0.4, 0.0)).xyz);
      gl_FragColor = vec4(${ALBEDO[albedo]} * (0.42 + 0.58 * max(dot(plainN, plainL), 0.0)), 1.0);
    } else gl_FragColor = vec4(plainN * 0.5 + 0.5, 1.0);
  }
`;
}

/** a lit material's whole fragment shader while plain: the face's normal from the screen, or the vertex normal where
 *  there is one; then white box's light or the normal as a colour */
function plainFrag(albedo: Albedo): string {
  return `uniform float uPlainMode;
varying vec3 vViewPosition;
#ifndef FLAT_SHADED
varying vec3 vNormal;
#endif
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
  #include <clipping_planes_fragment>
  #include <logdepthbuf_fragment>
  vec3 normal = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
  #ifndef FLAT_SHADED
  if (dot(vNormal, vNormal) > 1e-8) {
    normal = normalize(vNormal);
    #ifdef DOUBLE_SIDED
    normal *= gl_FrontFacing ? 1.0 : -1.0;
    #endif
  }
  #endif
  ${plainEnd(albedo, true)}
}
`;
}

/** the materials seen, and whether they can be drawn plain */
const wrapped = new WeakMap<THREE.Material, boolean>();
/** the materials on their plain programs now (their own back, and forgotten, on leaving the plain modes) */
const active = new Set<THREE.Material>();

/** a material given a plain program beside its own, which it is on while a plain mode is */
function wrap(m: THREE.Material, albedo: Albedo): void {
  const seen = wrapped.get(m);
  if (seen !== undefined) { if (seen && !active.has(m)) { active.add(m); m.needsUpdate = true; } return; }
  const sm = m as THREE.ShaderMaterial;
  // (a raw shader, or one in GLSL 3 with its own output, has no gl_FragColor to replace)
  const can = !((m as THREE.RawShaderMaterial).isRawShaderMaterial || (sm.isShaderMaterial && (sm.glslVersion === THREE.GLSL3 || !sm.fragmentShader.includes('gl_FragColor'))));
  wrapped.set(m, can);
  if (!can) return;
  const lit = m as THREE.MeshStandardMaterial;
  // (three's lit materials, unless they cut holes, get the short fragment shader; the rest their own, with the end)
  const short = !!((lit.isMeshStandardMaterial || (m as THREE.MeshLambertMaterial).isMeshLambertMaterial || (m as THREE.MeshPhongMaterial).isMeshPhongMaterial)
    && !(lit.alphaTest > 0) && !lit.alphaHash && !lit.alphaMap);
  const own = m.onBeforeCompile, key = m.customProgramCacheKey;
  // (three's own key is the hook's source: taken now, before the hook is this wrapper)
  const ownKey = key === THREE.Material.prototype.customProgramCacheKey ? own.toString() : null;
  const tag = `|plain${albedo}${short ? 's' : 'f'}`;
  m.onBeforeCompile = function (this: THREE.Material, sh, r) {
    own.call(this, sh, r);
    if (!active.has(this)) return;
    sh.uniforms.uPlainMode = PLAIN;
    if (short) { sh.fragmentShader = plainFrag(albedo); return; }
    const f = sh.fragmentShader, end = f.lastIndexOf('}');
    const hasNormal = /#include <normal_fragment_begin>|\bvec3 normal\s*=/.test(f);
    sh.fragmentShader = `uniform float uPlainMode;\n${f.slice(0, end)}${plainEnd(albedo, hasNormal)}${f.slice(end)}`;
  };
  m.customProgramCacheKey = function (this: THREE.Material) { return (ownKey ?? key.call(this)) + (active.has(this) ? tag : ''); };
  active.add(m);
  m.needsUpdate = true;
}

/** every material back on its own program */
function unwrapAll(): void {
  for (const m of active) m.needsUpdate = true;
  active.clear();
}

/** what a mesh of a top-level scene object named `top` is while plain: hidden, left as it is, or white box's colour */
function roleOf(top: string, x: THREE.Mesh, first: boolean, sea: THREE.Object3D): Albedo | 'none' | null {
  const name = x.name, mat = (Array.isArray(x.material) ? x.material[0] : x.material) as THREE.Material;
  if (x === sea) return 's';
  // the sky (the dome, its quad), the editor's own helpers, the stager
  if ((top === '' && (mat as THREE.ShaderMaterial).isShaderMaterial) || /^(skyquad|stager|editor_)/.test(top)) return null;
  // what only paints on something else
  if (/^(decals|drainmask)_|^surfpatch|^fx$/.test(top) || /shadow|cast|^weather_|^sealife_plankton|^fx_/.test(name) || mat.type === 'ShadowMaterial') return 'none';
  // a drawn road's surface goes grey, its street furniture white, its markings away
  if (top === 'drawn_roads') return name === 'bridges' || (x as THREE.InstancedMesh).isInstancedMesh ? 'w' : first ? 'r' : 'none';
  if (/^(roads|detail)_/.test(top)) return 'r';
  if (/^(heroglass|landmarkglass)/.test(top) || /^life_vehglass/.test(name)) return 'g';
  if ((x as unknown as THREE.Line).isLine) return 'l';
  return 'w';
}

/** the meshes hidden while plain, with their own materials */
const hidden = new Map<THREE.Object3D, { mesh: THREE.Mesh; own: THREE.Material | THREE.Material[] }[]>();
/** the containers whose children come and go while the game runs */
const CONTAINERS = ['drawn_roads', 'structures', 'placed_assets', 'life', 'veg', 'sea_life', 'power_lines', 'fx'];
/** the mode drawn now (null: the models' own colours) */
let on: Exclude<ViewMode, 'textured'> | null = null;

function plainOut(o: THREE.Object3D): void {
  let list = hidden.get(o);
  let first = true;
  const sea = host().seaPlane();
  o.traverse((x) => {
    const mesh = x as THREE.Mesh;
    if (!(mesh.isMesh || (x as THREE.Line).isLine || (x as THREE.Points).isPoints)) return;
    const isFirst = first;
    first = false;
    if (mesh.material === NONE) return;
    const r = roleOf(o.name, mesh, isFirst, sea);
    if (!r) return;
    if (r === 'none') {
      if (!list) hidden.set(o, (list = []));
      list.push({ mesh, own: mesh.material });
      mesh.material = NONE;
      return;
    }
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) wrap(m, r);
  });
}

function restore(): void {
  for (const list of hidden.values()) for (const { mesh, own } of list) mesh.material = own;
  hidden.clear();
}

/** gpuocean off while plain, and the plain sea plane in its place (what was on comes back after) */
let water: { sea: boolean; inland: boolean; plane: boolean } | null = null;
function setWater(plain: boolean): void {
  const g = host().gpuSea(), plane = host().seaPlane();
  if (plain && !water && g) {
    water = { sea: g.on, inland: !!g.inland?.on, plane: plane.visible };
    g.on = false;
    if (g.inland) g.inland.on = false;
    plane.visible = water.sea || water.plane;
  } else if (!plain && water) {
    if (g) { g.on = water.sea; if (g.inland) g.inland.on = water.inland; }
    plane.visible = water.plane;
    water = null;
  }
}

let nScene = 0;
let containers: { o: THREE.Object3D; n: number }[] = [];

/** everything in the scene now (and what left it is forgotten: its meshes are the streamer's to dispose) */
function scan(): void {
  const s = host().scene;
  for (const o of hidden.keys()) if (!o.parent) hidden.delete(o);
  for (const o of s.children) plainOut(o);
  nScene = s.children.length;
  containers = CONTAINERS.map((n) => s.getObjectByName(n)).filter((o): o is THREE.Object3D => !!o).map((o) => ({ o, n: o.children.length }));
}

/** per frame while on: a few numbers compared; only what changed is looked at */
function tick(): void {
  const ch = host().scene.children;
  if (ch.length < nScene) scan();
  else if (ch.length > nScene) { for (let i = nScene; i < ch.length; i++) plainOut(ch[i]); nScene = ch.length; if (containers.length < CONTAINERS.length) scan(); }
  for (const c of containers) if (c.o.children.length !== c.n) { c.n = c.o.children.length; plainOut(c.o); }
}

function set(next: ViewMode): void {
  const want = next === 'textured' ? null : next;
  if (want === on) return;
  on = want;
  PLAIN.value = MODE_VALUE[next];
  if (on) scan(); else { restore(); unwrapAll(); }
  setWater(!!on);
}

const MODES: ViewMode[] = ['textured', 'white', 'normals'];

export function installWhiteBox(): void {
  // on while the editor is open, in the status bar's mode
  const follow = () => set(useEditor.getState().editing ? useTools.getState().viewMode : 'textured');
  useEditor.subscribe(follow);
  useTools.subscribe(follow);
  try {
    // (the white box switch this replaced kept 'accra.whiteBox')
    const v = localStorage.getItem('accra.viewMode') ?? (localStorage.getItem('accra.whiteBox') === '1' ? 'white' : null);
    if (v && (MODES as string[]).includes(v)) useTools.getState().set({ viewMode: v as ViewMode });
  } catch { /* private mode */ }
  useTools.subscribe((s) => { try { localStorage.setItem('accra.viewMode', s.viewMode); } catch { /* private mode */ } });
  onFrame(() => { if (on) tick(); });
  follow();
}
