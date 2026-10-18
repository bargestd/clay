// The face library's pictures (src/editor/ui/PeopleLibrary.tsx, the Assets panel's People): the Sketchfab man and woman
// (tools/npc/people/lowpoly.py) at their close level (as the camera sees them up close), in the rest pose, shaped by a
// face's numbers as the people's shader shapes them in the game: the face parts and the hair on the CPU (src/npc/faces.ts
// shapeFace, wornBy; hair.ts shapeHair), the head's shape in the vertex shader and its grooves per pixel by the game's
// own GLSL (src/npc/headMorph.ts); lit plainly and drawn with a WebGL renderer of their own, which lives only while the
// library is on screen. Editor only: the game never loads this.
import * as THREE from 'three';
import { BEARDS, face, faceTexture, irisColour, isMan, lipColour, shapeFace, wornBy, type FaceParams } from '../npc/faces';
import { HEAD_LMS, HEAD_Q, headGlsl } from '../npc/headMorph';
import { FADES, hair, hairColour, linear, shapeHair } from '../npc/hair';
import { SHELL_GLSL, TWIST_GLSL } from '../npc/hairShell';
import { skirt } from '../npc/clothing';

/** the people's regions (tools/npc/people/rig.py) */
const R = { skin: 0, top: 1, bottom: 2, shoes: 3, hair: 4, outer: 5, acc: 6, dark: 7, white: 8, screen: 9, phone: 10, lip: 11, eye: 12, face: 13, sole: 14, gold: 15, palm: 16, sclera: 17 };

/** what the preview shows besides the face (nothing of it is saved): skin 0 deep .. 1 light, a hairstyle of the eight,
 *  a hair colour of the four (src/npc/hair.ts, as the hair library has them), the top's colour */
export interface PreviewLook {
  skin: number; style: number; hair: number; top: string;
  /** the bottom's colour, and which of the Sketchfab outfits (its variant's name: the man's tee or the woman's top and
   *  trousers when none) */
  bottom?: string; outfit?: string;
}
/** the four Sketchfab outfits, the man's first */
export const OUTFIT_KITS = ['lp_m_tee', 'lp_f_casual', 'lp_f_dress', 'lp_f_beach'];
/** the simulation's skins, deep to light (wasm/accra-sim ped.rs SKIN) */
const SKINS: [number, number, number][] = [[0.1, 0.034, 0.016], [0.15, 0.051, 0.024], [0.2, 0.068, 0.031], [0.245, 0.082, 0.038], [0.3, 0.104, 0.05]];

function skinAt(t: number): [number, number, number] {
  const x = Math.max(0, Math.min(1, t)) * (SKINS.length - 1), k = Math.min(SKINS.length - 2, Math.floor(x)), f = x - k;
  return [0, 1, 2].map((c) => SKINS[k][c] + (SKINS[k + 1][c] - SKINS[k][c]) * f) as [number, number, number];
}

/** one of the two at its nearest level: its vertices as packed (pack_models.py VERTEX), and the hairstyles' names */
interface Kit {
  n: number; pos: Float32Array; nrm: Float32Array; reg: Uint8Array; ao: Uint8Array; opt: Uint8Array; hair: Uint16Array; off: Float32Array;
  /** how much of a hairstyle vertex the hair library moves (0 .. 1) */
  ramp: Float32Array;
  tri: Uint16Array; styles: string[];
  /** the middle of the face (between the eyes, a little back) */
  centre: THREE.Vector3;
}

type Kits = { man: Kit; woman: Kit; all: Record<string, Kit>; heads: { m: number[]; f: number[] } | null };
let kits: Promise<Kits> | null = null;

/** the man's and the woman's kits (fetched once a session: people.json and the close levels' file) */
export function loadKits(root: string): Promise<Kits> {
  kits ??= (async () => {
    const meta = await (await fetch(`${root}people.json`)).json() as {
      vertex: number; childUnit?: number; hairUnit?: number; skirtUnit?: number; closeFile?: string; heads?: { m: number[]; f: number[] };
      variants: { name: string; styles?: string[]; lods: { nv: number; nt: number; v: number; i: number }[] }[] };
    // (the close level where the pack has one: people00.bin, the fourth level; else the near one)
    const close = !!meta.closeFile;
    const buf = await (await fetch(`${root}${meta.closeFile ?? 'people0.bin'}`)).arrayBuffer();
    const unit = meta.childUnit ?? 0.0005, hairUnit = meta.hairUnit ?? 0, skirtUnit = meta.skirtUnit ?? 0, stride = meta.vertex;
    const make = (name: string): Kit => {
      const V = meta.variants.find((x) => x.name === name);
      if (!V) throw new Error(`no ${name} in people.json: run tools/npc/pack_models.py`);
      const L = V.lods[close && V.lods[3] ? 3 : 0], n = L.nv, dv = new DataView(buf, L.v, n * stride), u8 = new Uint8Array(buf, L.v, n * stride);
      const k: Kit = { n, pos: new Float32Array(n * 3), nrm: new Float32Array(n * 3), reg: new Uint8Array(n), ao: new Uint8Array(n), opt: new Uint8Array(n),
        hair: new Uint16Array(n), off: new Float32Array(n * 3), ramp: new Float32Array(n), tri: new Uint16Array(buf.slice(L.i, L.i + L.nt * 6)), styles: V.styles ?? [],
        centre: new THREE.Vector3() };
      const eyes: number[] = [];
      for (let i = 0; i < n; i++) {
        const o = i * stride;
        // (the top bit of `hair` marks a Sketchfab person's vertex: all of these are)
        k.reg[i] = u8[o + 15]; k.ao[i] = u8[o + 24]; k.opt[i] = u8[o + 25]; k.hair[i] = dv.getUint16(o + 26, true) & 0x7fff;
        // (a hairstyle's place from the head's centre is in hairUnit steps, a face part's from its own in childUnit)
        const u = (k.hair[i] & 255) > 0 && hairUnit > 0 ? hairUnit : k.hair[i] >> 8 === 11 && skirtUnit > 0 ? skirtUnit : unit;
        for (let c = 0; c < 3; c++) {
          k.pos[i * 3 + c] = dv.getFloat32(o + c * 4, true);
          k.nrm[i * 3 + c] = ((u8[o + 12 + c] << 24) >> 24) / 127;
          k.off[i * 3 + c] = ((u8[o + 28 + c] << 24) >> 24) * u;
        }
        k.ramp[i] = hairUnit > 0 ? u8[o + 31] / 255 : 0;
        if (k.hair[i] >> 8 === 1) eyes.push(i);
      }
      for (const i of eyes) k.centre.add(new THREE.Vector3(k.pos[i * 3], k.pos[i * 3 + 1], k.pos[i * 3 + 2]));
      k.centre.multiplyScalar(1 / Math.max(1, eyes.length)).add(new THREE.Vector3(0, -0.005, -0.04));
      return k;
    };
    const all = Object.fromEntries(OUTFIT_KITS.map((n) => [n, make(n)]));
    return { man: all.lp_m_tee, woman: all.lp_f_casual, all, heads: meta.heads ?? null };
  })();
  kits.catch(() => { kits = null; });
  return kits;
}

/** the hairstyles' names, the man's and the woman's (in the simulation's order) */
export async function styleNames(root: string): Promise<{ man: string[]; woman: string[] }> {
  // (the names of a sex's eight)
  const k = await loadKits(root);
  return { man: k.man.styles, woman: k.woman.styles };
}

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** the hair's layers in the picture (the game's close level has at most sixteen: Ultra) */
const SHELLS = 16;

/** a kit as a mesh for one face and look: places, colours and the triangles worn */
class Head {
  readonly geom = new THREE.BufferGeometry();
  /** the hair's layers: the worn style's and beard's triangles, drawn once a layer (an instance each) */
  readonly shells = new THREE.InstancedBufferGeometry();
  private readonly p: Float32Array;
  private readonly col: Float32Array;
  /** a hair vertex's (length m, density, curl) */
  private readonly sh: Float32Array;
  constructor(readonly kit: Kit) {
    this.p = new Float32Array(kit.n * 3);
    this.col = new Float32Array(kit.n * 3);
    this.sh = new Float32Array(kit.n * 3);
    this.geom.setAttribute('position', new THREE.BufferAttribute(this.p, 3));
    this.geom.setAttribute('normal', new THREE.BufferAttribute(kit.nrm, 3));
    this.geom.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    // (the rest place, which the head's shape is laid out from, and whether it is skin, which has the grooves)
    this.geom.setAttribute('aRest', new THREE.BufferAttribute(kit.pos, 3));
    this.geom.setAttribute('aSkin', new THREE.BufferAttribute(Float32Array.from(kit.reg, (r) => (r === R.skin ? 1 : 0)), 1));
    // (and whether it is a plait or a loc, which has a twist painted along it)
    this.geom.setAttribute('aStrand', new THREE.BufferAttribute(Float32Array.from(kit.hair, (h) => (h >> 8 === 10 && (h & 255) > 0 ? 1 : 0)), 1));
    for (const a of ['position', 'normal', 'color', 'aRest', 'aSkin']) this.shells.setAttribute(a, this.geom.attributes[a]);
    this.shells.setAttribute('aShell', new THREE.BufferAttribute(this.sh, 3));
    this.shells.instanceCount = SHELLS;
  }

  set(q: FaceParams, look: PreviewLook, man: boolean, fields = false): void {
    const k = this.kit, out = [0, 0, 0], pp = [0, 0, 0], oo = [0, 0, 0];
    const sk = skinAt(look.skin), hr = linear(hairColour(Math.max(0, Math.min(3, look.hair))));
    const hs = hair((man ? 0 : 8) + look.style);
    const top = new THREE.Color(look.top), bottom = new THREE.Color(look.bottom ?? '#16233c'), lip = lipColour(sk, q), iris = irisColour(q);
    // (three's colours from hex are sRGB, held linear: as the game's)
    const skirtLen = skirt();
    const shown = new Uint8Array(k.n), layered = new Uint8Array(k.n);
    const st = hair((man ? 0 : 8) + look.style), fade = FADES.has((man ? 0 : 8) + look.style);
    for (let i = 0; i < k.n; i++) {
      const kind = k.hair[i] >> 8, style = k.hair[i] & 255, r = k.reg[i];
      for (let c = 0; c < 3; c++) { pp[c] = k.pos[i * 3 + c]; oo[c] = k.off[i * 3 + c]; }
      if (style > 0 && (kind === 0 || kind === 10)) shapeHair(pp, oo, k.ramp[i], kind === 10, hs, out);
      else if (kind === 11) { out[0] = pp[0]; out[1] = pp[1] + oo[1] * (skirtLen - 1); out[2] = pp[2]; }
      else shapeFace(kind, pp, oo, q, out, fields);
      this.p.set(out, i * 3);
      const styled = style === 0 || ((style >> look.style) & 1) === 1;
      shown[i] = +(styled && wornBy(kind, q) && k.opt[i] === 0 && r !== R.screen && r !== R.phone);
      let c: readonly number[] = [0.5, 0.5, 0.5];
      if (r === R.skin || r === R.face) c = sk;
      else if (r === R.top) c = [top.r, top.g, top.b];
      else if (r === R.bottom) c = [bottom.r, bottom.g, bottom.b];
      else if (r === R.shoes) c = [0.7, 0.69, 0.66];
      else if (r === R.hair) {
        // (a hairstyle's or beard's surface comes down to the skin's colour at its edge, and is its roots' darker
        // colour under its hairs, as the game's shader has it: materials.ts; its layers over it)
        const beard = kind >= 6 && kind <= 8;
        if (style > 0 || beard) {
          const e = Math.min(1, Math.max(0, k.ramp[i] / 0.7)), cover = e * e * (3 - 2 * e);
          c = [0, 1, 2].map((j) => sk[j] + (hr[j] * 0.7 - sk[j]) * cover);
          const len = beard ? q.beardLen / 1000 : (st.hairLen / 1000) * (fade ? 0.12 + 0.88 * smooth(-0.03, 0.04, oo[1]) : 1);
          this.sh.set([len, (beard ? q.beardDense : st.density) * cover, beard ? 1 : st.curl], i * 3);
          layered[i] = 1;
        } else c = hr;
      }
      else if (r === R.dark) c = [0.012, 0.012, 0.012];
      else if (r === R.white) c = [0.72, 0.72, 0.72];
      else if (r === R.lip) c = lip;
      else if (r === R.eye) c = iris;
      else if (r === R.sole) c = [0.7, 0.69, 0.66];
      else if (r === R.palm) c = [sk[0] * 1.35 + 0.02, sk[1] * 1.35 + 0.02, sk[2] * 1.35 + 0.02];
      else if (r === R.sclera) c = [0.36, 0.33, 0.3];
      // (skin is shaded less deeply than cloth, as in the game: materials.ts lShade; a hair surface as the skin at its edge)
      const soft = r === R.skin || r > 12;
      let shade = (soft ? 0.5 : 0.35) + (soft ? 0.5 : 0.65) * k.ao[i] / 255;
      if (layered[i]) { const e = Math.min(1, Math.max(0, k.ramp[i] / 0.7)), cov = e * e * (3 - 2 * e); shade = 0.5 + 0.5 * k.ao[i] / 255 + (shade - 0.5 - 0.5 * k.ao[i] / 255) * cov; }
      this.col.set([c[0] * shade, c[1] * shade, c[2] * shade], i * 3);
    }
    const idx: number[] = [];
    for (let t = 0; t < k.tri.length; t += 3) if (shown[k.tri[t]] && shown[k.tri[t + 1]] && shown[k.tri[t + 2]]) idx.push(k.tri[t], k.tri[t + 1], k.tri[t + 2]);
    this.geom.setIndex(idx);
    const hidx: number[] = [];
    for (let t = 0; t < idx.length; t += 3) if (layered[idx[t]] && layered[idx[t + 1]] && layered[idx[t + 2]]) hidx.push(idx[t], idx[t + 1], idx[t + 2]);
    this.shells.setIndex(hidx);
    (this.shells.attributes.aShell as THREE.BufferAttribute).needsUpdate = true;
    (this.geom.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.geom.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    this.geom.computeBoundingSphere();
  }
}

/** a stage: the head, its lights and a camera on it, drawn into `canvas` */
export class FaceStage {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(26, 1, 0.05, 20);
  private readonly pivot = new THREE.Group();
  private readonly mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0 });
  /** the hair's layers (made when the heads' landmarks are known: the pack has them) */
  private readonly shellMat = new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0 });
  private readonly hairU = { value: new THREE.Vector3() };
  private shellMesh: THREE.Mesh | null = null;
  private shaped = false;
  private heads: Record<string, Head> | null = null;
  /** the face drawn (the shader's row of the faces' texture) */
  private readonly slotU = { value: 0 };
  /** 'head': the face fills the view; 'body': the whole person */
  framing: 'head' | 'body' = 'head';
  private mesh: THREE.Mesh | null = null;
  /** the turn about the head (radians) and how close the camera is (1: the face fills the view) */
  turn = 0.35;
  zoom = 1;
  /** how much lower (m) the picture's middle is than the stage puts it (the face sheet's: tools/npc/facesheet.ts) */
  lower = 0;
  private centre = new THREE.Vector3(0, 1.62, 0);

  constructor(readonly canvas: HTMLCanvasElement | OffscreenCanvas, private readonly root: string) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.scene.add(new THREE.HemisphereLight(0xdde8f4, 0x4a3a2c, 1.5));
    const key = new THREE.DirectionalLight(0xfff1df, 2.4);
    key.position.set(0.6, 0.9, 1.1);
    const rim = new THREE.DirectionalLight(0xbfd4ff, 0.9);
    rim.position.set(-0.8, 0.4, -0.9);
    this.scene.add(key, rim, this.pivot);
  }

  async ready(): Promise<void> {
    if (this.heads) return;
    const k = await loadKits(this.root);
    this.heads = Object.fromEntries(Object.entries(k.all).map(([n, kit]) => [n, new Head(kit)]));
    if (k.heads) { this.shapeHeads(k.heads); this.shaped = true; }
  }

  /** the head's shape and grooves, by the game's GLSL (headMorph.ts), as the people's shader runs it (materials.ts);
   *  and the hair's layers, by its hairShell.ts */
  private shapeHeads(heads: { m: number[]; f: number[] }): void {
    const glsl = headGlsl(heads);
    const make = (mat: THREE.MeshStandardMaterial, shells: boolean) => {
      mat.onBeforeCompile = (sh) => {
        sh.uniforms.uFaceTex = { value: faceTexture() };
        sh.uniforms.uSlot = this.slotU;
        if (shells) sh.uniforms.uHairCol = this.hairU;
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', `#include <common>
            ${glsl}
            attribute vec3 aRest; attribute float aSkin; uniform float uSlot; varying vec3 vRest; varying float vSkin;
            ${shells ? 'attribute vec3 aShell; varying vec4 vShell; varying vec3 vShellN;' : 'attribute float aStrand; varying float vStrand;'}`)
          .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
            vec3 lMo = vec3(0.0);
            int lFi = int(uSlot + 0.5);
            vRest = aRest; vSkin = aSkin;
            ${shells ? 'vShellN = objectNormal;' : 'vStrand = aStrand;'}
            if (aRest.y > headLow(lFi > 7)) {
              vec4 lHL[${HEAD_LMS}]; vec4 lHQ[${HEAD_Q}]; vec3 lN;
              headLoad(lFi, lFi > 7, lHL, lHQ);
              lMo = headMorphN(aRest, objectNormal, lHL, lHQ, lN);
              objectNormal = lN;
            }`)
          .replace('#include <begin_vertex>', `#include <begin_vertex>
            transformed += lMo;${shells ? `
            // (this layer: an instance each, out along the way out at the root)
            float lT = float(gl_InstanceID + 1) / ${SHELLS.toFixed(1)};
            transformed += normalize(objectNormal) * aShell.x * lT;
            vShell = vec4(lT, aShell.y, aShell.z, 0.0);` : ''}`);
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', `#include <common>
            ${glsl}
            uniform float uSlot; varying vec3 vRest; varying float vSkin;
            ${shells ? `${SHELL_GLSL}\n            uniform vec3 uHairCol; varying vec4 vShell; varying vec3 vShellN;` : `${TWIST_GLSL}\n            varying float vStrand;`}`)
          .replace('#include <color_fragment>', shells ? `#include <color_fragment>
            {
              float lFoot = length(fwidth(vRest));
              float lShade;
              if (hairStrand(vRest, normalize(vShellN), vShell.x, max(0.0009, 1.6 * lFoot), vShell.y, vShell.z, lShade) < 0.5) discard;
              diffuseColor.rgb = uHairCol * lShade;
            }` : `#include <color_fragment>
            if (vStrand > 0.5) diffuseColor.rgb *= hairTwist(vRest, length(fwidth(vRest)));`)
          .replace('#include <normal_fragment_maps>', shells ? '#include <normal_fragment_maps>' : `#include <normal_fragment_maps>
            {
              vec3 lQx = dFdx(vRest), lQy = dFdy(vRest), lVx = dFdx(-vViewPosition), lVy = dFdy(-vViewPosition);
              int lFi = int(uSlot + 0.5);
              vec4 lHL[${HEAD_LMS}]; vec4 lHQ[${HEAD_Q}];
              if (vSkin > 0.5) {
                headLoad(lFi, lFi > 7, lHL, lHQ);
                if (headFineHere(vRest, lHL)) normal = headBump(normal, vRest, lQx, lQy, lVx, lVy, faceDirection, lHL, lHQ);
              }
            }`);
      };
      mat.customProgramCacheKey = () => `face-preview-head-2-${shells ? 1 : 0}`;
      mat.needsUpdate = true;
    };
    make(this.mat, false);
    make(this.shellMat, true);
  }

  /** draw face `slot` with `q` (its numbers now) and the look, at `w` x `h` pixels */
  draw(slot: number, q: FaceParams, look: PreviewLook, w: number, h: number): void {
    if (!this.heads) return;
    const name = look.outfit && this.heads[look.outfit] ? look.outfit : isMan(slot) ? 'lp_m_tee' : 'lp_f_casual';
    const head = this.heads[name];
    head.set(q, look, isMan(slot), this.shaped);
    this.slotU.value = slot;
    this.hairU.value.set(...linear(hairColour(Math.max(0, Math.min(3, look.hair)))));
    if (!this.mesh || this.mesh.geometry !== head.geom) {
      if (this.mesh) this.pivot.remove(this.mesh);
      if (this.shellMesh) this.mesh?.remove(this.shellMesh);
      this.mesh = new THREE.Mesh(head.geom, this.mat);
      this.pivot.add(this.mesh);
      this.shellMesh = this.shaped ? new THREE.Mesh(head.shells, this.shellMat) : null;
      if (this.shellMesh) { this.shellMesh.frustumCulled = false; this.mesh.add(this.shellMesh); }
    }
    // (the whole head and the neck at zoom 1, the eyes a little above the middle; or the whole person)
    // (closer in, the middle of the picture comes down from the eyes to the nose: the mouth and chin stay in view)
    if (this.framing === 'body') this.centre.set(0, head.kit.centre.y * 0.53, 0);
    else { this.centre.copy(head.kit.centre); this.centre.y -= 0.032 * Math.min(1, Math.max(0, (this.zoom - 1) / 1.2)); }
    this.centre.y -= this.lower;
    this.mesh.position.set(-this.centre.x, -this.centre.y, -this.centre.z);
    this.pivot.rotation.y = this.turn;
    const dist = (this.framing === 'body' ? 4.4 : 0.8) / Math.max(0.35, this.zoom);
    this.camera.position.set(0, 0.03, dist);
    this.camera.lookAt(0, 0.0, 0);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(typeof devicePixelRatio === 'number' ? Math.min(2, devicePixelRatio) : 1);
    this.renderer.setSize(w, h, false);
    this.renderer.render(this.scene, this.camera);
  }

  /** `lose`: give the context back at once (a canvas of the stage's own; never one a component may mount again, as
   *  React's development mode does: it would get the lost context back) */
  dispose(lose = false): void {
    for (const h of Object.values(this.heads ?? {})) { h.geom.dispose(); h.shells.dispose(); }
    this.mat.dispose();
    this.shellMat.dispose();
    this.renderer.dispose();
    if (lose) this.renderer.forceContextLoss();
  }
}

/** the default look a face is shown with in the library (a man's top, a woman's; her hair in rows, his low) */
export function defaultLook(slot: number): PreviewLook {
  return isMan(slot) ? { skin: 0.45, style: 1, hair: 0, top: '#b9542f' } : { skin: 0.45, style: 4, hair: 0, top: '#2f7f8a' };
}

/** a card's picture: a face (`slot`) in a look, turned (radians) */
export interface Shot { slot: number; look: PreviewLook; turn?: number; zoom?: number; body?: boolean }

/** pictures for the cards: each shot drawn on a stage of its own, as data URLs by its key */
export async function pictures(root: string, shots: Map<string, Shot>, size = 112): Promise<Map<string, string>> {
  const canvas = document.createElement('canvas');
  const stage = new FaceStage(canvas, root);
  const out = new Map<string, string>();
  try {
    await stage.ready();
    for (const [key, s] of shots) {
      stage.turn = s.turn ?? 0.3;
      stage.zoom = s.zoom ?? 1.25;
      stage.framing = s.body ? 'body' : 'head';
      stage.draw(s.slot, face(s.slot), s.look, size, size);
      out.set(key, canvas.toDataURL('image/png'));
    }
  } finally {
    stage.dispose(true);
  }
  return out;
}

/** pictures of faces for the cards, by face */
export async function thumbnails(root: string, slots: number[], size = 112): Promise<Map<number, string>> {
  const got = await pictures(root, new Map(slots.map((s) => [String(s), { slot: s, look: defaultLook(s) }])), size);
  return new Map([...got].map(([k, v]) => [Number(k), v]));
}

export { BEARDS };
