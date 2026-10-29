// The face library's pictures (src/editor/ui/PeopleLibrary.tsx, the Assets panel's People): the Sketchfab man and woman
// (tools/npc/people/lowpoly.py) at their close level (as the camera sees them up close), in the rest pose, shaped by a
// face's numbers as the people's shader shapes them in the game: the face parts and the hair on the CPU (src/npc/faces.ts
// shapeFace, wornBy; hair.ts shapeHair), the head's shape in the vertex shader and its grooves per pixel by the game's
// own GLSL (src/npc/headMorph.ts); lit plainly and drawn with a WebGL renderer of their own, which lives only while the
// library is on screen. Editor only: the game never loads this.
import * as THREE from 'three';
import { BEARDS, face, faceTexture, irisColour, isMan, lipColour, shapeFace, wornBy, type FaceParams } from '../npc/faces';
import { HEAD_LMS, HEAD_Q, headGlsl } from '../npc/headMorph';
import { HANGS, LINE_KNOTS, hair, hairColour, hairLine, hairLineUniform, hairLookUniform, linear, pieceCentres, pieces, pieceTexture, setPieceCentres, shapeHair,
  type HairParams, type PieceEdit } from '../npc/hair';
import { SHELL_GLSL } from '../npc/hairShell';
import { HK, LIFT_UNIT, SHEET_UNIT, S_UNIT, hairLookGlsl, type HairMeta } from '../npc/hairLook';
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
  /** no hairstyle (the face library's picture: Kobina, 19 Oct 2026, "when editing face hide hair by default"); a
   *  beard stays, being the face's */
  bald?: boolean;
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
  /** a braid's (or a sheet of them) plait coordinates: round it (or braids across), along it (m); a brow's or a lash
   *  strip's place on it */
  uv: Float32Array;
  /** a style's piece's id (0: none), and a hairstyle's surface's or a beard's height over the head (m) */
  piece: Uint8Array; lift: Float32Array;
  tri: Uint16Array; styles: string[];
  /** the middle of the face (between the eyes, a little back) */
  centre: THREE.Vector3;
  /** the head's middle the hair library sizes a hairstyle about (lowpoly.py head_c) */
  hc: THREE.Vector3;
}

type Kits = { man: Kit; woman: Kit; all: Record<string, Kit>; heads: { m: number[]; f: number[] } | null; hair: HairMeta | null };
let kits: Promise<Kits> | null = null;
/** the level the kits are of: the close one (3) as the library shows them; the face sheet looks at the others too
 *  (tools/npc/facesheet.ts: 0 near, 1 middle, 2 far, which have no eyes, brows or lips past the near one) */
let kitLevel = 3;
export function previewLevel(level: number): void {
  if (level !== kitLevel) { kitLevel = level; kits = null; }
}

/** the man's and the woman's kits (fetched once a session: people.json and the close levels' file) */
export function loadKits(root: string): Promise<Kits> {
  kits ??= (async () => {
    const meta = await (await fetch(`${root}people.json`)).json() as {
      vertex: number; childUnit?: number; hairUnit?: number; skirtUnit?: number; closeFile?: string; heads?: { m: number[]; f: number[] }; hair?: HairMeta;
      variants: { name: string; styles?: string[]; lods: { nv: number; nt: number; v: number; i: number }[] }[] };
    // (the close level where the pack has one: people00.bin, the fourth level; else the near one)
    const close = !!meta.closeFile && kitLevel === 3;
    const level = close ? 3 : kitLevel === 3 ? 0 : kitLevel;
    const buf = await (await fetch(`${root}${close ? meta.closeFile : level === 0 ? 'people0.bin' : 'people.bin'}`)).arrayBuffer();
    const unit = meta.childUnit ?? 0.0005, hairUnit = meta.hairUnit ?? 0, skirtUnit = meta.skirtUnit ?? 0, stride = meta.vertex;
    const make = (name: string): Kit => {
      const V = meta.variants.find((x) => x.name === name);
      if (!V) throw new Error(`no ${name} in people.json: run tools/npc/pack_models.py`);
      const L = V.lods[close && V.lods[3] ? 3 : level], n = L.nv, dv = new DataView(buf, L.v, n * stride), u8 = new Uint8Array(buf, L.v, n * stride);
      const k: Kit = { n, pos: new Float32Array(n * 3), nrm: new Float32Array(n * 3), reg: new Uint8Array(n), ao: new Uint8Array(n), opt: new Uint8Array(n),
        hair: new Uint16Array(n), off: new Float32Array(n * 3), ramp: new Float32Array(n), uv: new Float32Array(n * 2), piece: new Uint8Array(n), lift: new Float32Array(n),
        tri: new Uint16Array(buf.slice(L.i, L.i + L.nt * 6)), styles: V.styles ?? [],
        centre: new THREE.Vector3(), hc: new THREE.Vector3() };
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
        // (the hair and face hair keep data in those two bytes, pack_models.py person_vertices; none has an optional part)
        const kind = k.hair[i] >> 8, style = (k.hair[i] & 255) > 0, a = u8[o + 25], b = u8[o + 31];
        if (style || kind > 0) k.opt[i] = 0;
        if (style && (kind === HK.braid || kind === HK.sheet)) {
          k.uv[i * 2] = (a / 255) * (kind === HK.sheet ? SHEET_UNIT : 1);
          k.uv[i * 2 + 1] = b * S_UNIT;
          k.ramp[i] = 1;
          k.piece[i] = 1;
        } else if (style && (kind === HK.loc || kind === HK.fall || kind === HK.piece)) {
          k.piece[i] = b;
          k.ramp[i] = 1;
        } else if (!style && kind === HK.brows) {
          k.uv[i * 2] = (a / 255) * 1.5 - 0.25;
          k.uv[i * 2 + 1] = (b - 128) * 0.00025;
        } else if (!style && kind === HK.lashes) {
          k.uv[i * 2] = a / 255;
          k.uv[i * 2 + 1] = b / 255;
        } else if ((style && (kind === 0 || (kind >= HK.sleek && kind <= HK.boxes))) || (kind >= 6 && kind <= 8)) k.lift[i] = a * LIFT_UNIT;
        if (k.hair[i] >> 8 === 1) eyes.push(i);
      }
      for (const i of eyes) k.centre.add(new THREE.Vector3(k.pos[i * 3], k.pos[i * 3 + 1], k.pos[i * 3 + 2]));
      k.centre.multiplyScalar(1 / Math.max(1, eyes.length)).add(new THREE.Vector3(0, -0.005, -0.04));
      // (a hairstyle's vertex's place from the head's middle is its offset: the middle is where it is less that)
      let nh = 0;
      for (let i = 0; i < n; i++) if ((k.hair[i] & 255) > 0 && (k.hair[i] >> 8) === 0) { k.hc.add(new THREE.Vector3(k.pos[i * 3] - k.off[i * 3], k.pos[i * 3 + 1] - k.off[i * 3 + 1], k.pos[i * 3 + 2] - k.off[i * 3 + 2])); nh++; }
      k.hc.multiplyScalar(1 / Math.max(1, nh));
      // (the middle and far levels have no eyes: their faces' height from the top of the head)
      if (!eyes.length) { let top = 0; for (let i = 0; i < n; i++) top = Math.max(top, k.pos[i * 3 + 1]); k.centre.set(0, top - 0.135, -0.04); }
      return k;
    };
    const all = Object.fromEntries(OUTFIT_KITS.map((n) => [n, make(n)]));
    setPieceCentres(meta.hair);
    return { man: all.lp_m_tee, woman: all.lp_f_casual, all, heads: meta.heads ?? null, hair: meta.hair ?? null };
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

/** the hair's layers in the picture (the game's close level has at most sixteen: Ultra) */
const SHELLS = 16;

/** a kit as a mesh for one face and look: places, colours and the triangles worn */
class Head {
  readonly geom = new THREE.BufferGeometry();
  /** the hairstyle's surface, the beard, the brows and the lashes, drawn apart and cut away where they are not hair
   *  (as the game's: assets.ts cutGeometry) */
  readonly cut = new THREE.BufferGeometry();
  /** the hair's layers: the worn style's and beard's triangles, drawn once a layer (an instance each) */
  readonly shells = new THREE.InstancedBufferGeometry();
  private readonly p: Float32Array;
  /** the rest place (a piece's as the hair library has moved and sized it), which the head's shape is laid out from */
  readonly rest: Float32Array;
  private readonly col: Float32Array;
  /** a hair vertex's (length m, density, curl) */
  private readonly sh: Float32Array;
  /** a hairstyle's or beard's vertex, a brow's, a lash's: (its kind + 1, its place on it (a plait's, a brow's, a lash
   *  strip's), how much of it is hair from its edge), as the game's shader has them (materials.ts vPHairK); 0 elsewhere */
  private readonly hk: Float32Array;
  /** the triangles drawn (for picking a piece): the body's and the cut ones', and each vertex's piece (0 none) */
  shown: Uint16Array = new Uint16Array(0);
  constructor(readonly kit: Kit) {
    this.p = new Float32Array(kit.n * 3);
    this.rest = Float32Array.from(kit.pos);
    this.col = new Float32Array(kit.n * 3);
    this.sh = new Float32Array(kit.n * 3);
    this.hk = new Float32Array(kit.n * 4);
    this.geom.setAttribute('position', new THREE.BufferAttribute(this.p, 3));
    this.geom.setAttribute('normal', new THREE.BufferAttribute(kit.nrm, 3));
    this.geom.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    // (the rest place, which the head's shape is laid out from, and whether it is skin, which has the grooves)
    this.geom.setAttribute('aRest', new THREE.BufferAttribute(this.rest, 3));
    this.geom.setAttribute('aSkin', new THREE.BufferAttribute(Float32Array.from(kit.reg, (r) => (r === R.skin ? 1 : 0)), 1));
    this.geom.setAttribute('aHairK', new THREE.BufferAttribute(this.hk, 4));
    this.geom.setAttribute('aLift', new THREE.BufferAttribute(kit.lift, 1));
    for (const a of ['position', 'normal', 'color', 'aRest', 'aSkin', 'aHairK', 'aLift']) { this.shells.setAttribute(a, this.geom.attributes[a]); this.cut.setAttribute(a, this.geom.attributes[a]); }
    this.shells.setAttribute('aShell', new THREE.BufferAttribute(this.sh, 3));
    this.shells.instanceCount = SHELLS;
  }

  set(q: FaceParams, look: PreviewLook, man: boolean, fields = false): void {
    const k = this.kit, out = [0, 0, 0], pp = [0, 0, 0], oo = [0, 0, 0];
    const sk = skinAt(look.skin), hr = linear(hairColour(Math.max(0, Math.min(3, look.hair))));
    const slot = (man ? 0 : 8) + look.style, hs = hair(slot);
    const moved = pieces(slot), centres = pieceCentres(slot);
    const top = new THREE.Color(look.top), bottom = new THREE.Color(look.bottom ?? '#16233c'), lip = lipColour(sk, q), iris = irisColour(q);
    // (three's colours from hex are sRGB, held linear: as the game's)
    const skirtLen = skirt();
    const shown = new Uint8Array(k.n), layered = new Uint8Array(k.n), cut = new Uint8Array(k.n);
    for (let i = 0; i < k.n; i++) {
      const kind = k.hair[i] >> 8, style = k.hair[i] & 255, r = k.reg[i];
      for (let c = 0; c < 3; c++) { pp[c] = k.pos[i * 3 + c]; oo[c] = k.off[i * 3 + c]; }
      // (a piece as the hair library has moved and sized it: hair.ts pieces, as the game's shader does it)
      const e = style > 0 && k.piece[i] > 0 ? moved[k.piece[i]] : undefined, c0 = e ? centres[k.piece[i] - 1] : undefined;
      if (e && c0) for (let c = 0; c < 3; c++) pp[c] = c0[c] + (pp[c] - c0[c]) * e[3] + e[c];
      this.rest.set(pp, i * 3);
      if (style > 0 && (kind === 0 || kind >= 10)) shapeHair(pp, oo, k.ramp[i], kind === HK.braid || kind === HK.sheet || kind === HK.fall, hs, out);
      else if (kind === 11) { out[0] = pp[0]; out[1] = pp[1] + oo[1] * (skirtLen - 1); out[2] = pp[2]; }
      else shapeFace(kind, pp, oo, q, out, fields);
      this.p.set(out, i * 3);
      const styled = style === 0 || (!look.bald && ((style >> look.style) & 1) === 1);
      shown[i] = +(styled && wornBy(kind, q) && k.opt[i] === 0 && r !== R.screen && r !== R.phone);
      this.hk.set([0, 0, 0, 0], i * 4);
      let c: readonly number[] = [0.5, 0.5, 0.5];
      if (r === R.skin || r === R.face) c = sk;
      else if (r === R.top) c = [top.r, top.g, top.b];
      else if (r === R.bottom) c = [bottom.r, bottom.g, bottom.b];
      else if (r === R.shoes) c = [0.7, 0.69, 0.66];
      else if (r === R.hair) {
        // (a hairstyle's or beard's surface, a brow, a lash: its colour, how much of it is hair and what is drawn on it are
        // the shader's, as the game's: materials.ts, hairLook.ts; its layers over it, but for braids, cornrows, laid hair,
        // brows and lashes)
        const beard = kind >= 6 && kind <= 8, face = kind === HK.brows || kind === HK.lashes;
        if (style > 0 || beard || face) {
          const piece = (kind >= HK.loc && kind <= HK.sheet) || kind >= HK.fall || face;
          const ee = Math.min(1, Math.max(0, k.ramp[i] / 0.7)), cover = piece ? 1 : ee * ee * (3 - 2 * ee);
          this.hk.set([kind + 1, k.uv[i * 2], k.uv[i * 2 + 1], cover], i * 4);
          c = [1, 1, 1];
          cut[i] = +((style > 0 && (kind === 0 || (kind >= HK.sleek && kind <= HK.boxes))) || beard || face);
          if (!face && (kind < HK.braid || kind > HK.boxes)) {
            this.sh.set([beard ? q.beardLen / 1000 : hs.hairLen / 1000, beard ? q.beardDense : hs.density, beard ? 1 : hs.curl], i * 3);
            layered[i] = 1;
          }
        } else c = hr;
      }
      else if (r === R.dark) c = [0.012, 0.012, 0.012];
      else if (r === R.white) c = [0.72, 0.72, 0.72];
      else if (r === R.lip) c = lip;
      else if (r === R.eye) c = iris;
      else if (r === R.sole) c = [0.7, 0.69, 0.66];
      else if (r === R.palm) c = [sk[0] * 1.35 + 0.02, sk[1] * 1.35 + 0.02, sk[2] * 1.35 + 0.02];
      else if (r === R.sclera) c = [0.36, 0.33, 0.3];
      // (skin is shaded less deeply than cloth, as in the game: materials.ts lShade; a hair surface has the skin's shade,
      // and the shader the hair's where it is hair, so here it is the shade alone)
      const soft = r === R.skin || r > 12 || this.hk[i * 4] > 0;
      const shade = (soft ? 0.5 : 0.35) + (soft ? 0.5 : 0.65) * k.ao[i] / 255;
      this.col.set([c[0] * shade, c[1] * shade, c[2] * shade], i * 3);
    }
    const idx: number[] = [], cidx: number[] = [];
    for (let t = 0; t < k.tri.length; t += 3) {
      const a = k.tri[t], b = k.tri[t + 1], d = k.tri[t + 2];
      if (shown[a] && shown[b] && shown[d]) (cut[a] && cut[b] && cut[d] ? cidx : idx).push(a, b, d);
    }
    this.geom.setIndex(idx);
    this.cut.setIndex(cidx);
    this.shown = Uint16Array.from([...idx, ...cidx]);
    const hidx: number[] = [];
    for (const list of [idx, cidx]) for (let t = 0; t < list.length; t += 3) if (layered[list[t]] && layered[list[t + 1]] && layered[list[t + 2]]) hidx.push(list[t], list[t + 1], list[t + 2]);
    this.shells.setIndex(hidx);
    for (const a of ['aShell', 'aHairK', 'position', 'color', 'aRest']) ((this.geom.attributes[a] ?? this.shells.attributes[a]) as THREE.BufferAttribute).needsUpdate = true;
    this.geom.computeBoundingSphere();
    this.cut.boundingSphere = this.geom.boundingSphere;
  }
}

/** the picture's tools on the hair tab (Kobina, 19 Oct 2026: "add hair control tools so I can hand edit the hair"):
 *  turn it; fit (rings round the hair to pull out or in: its width, depth, height and how far it hangs); the men's
 *  hairline (a path on the head, its knots moved where they are wanted); a style's pieces (picked, moved, sized) */
export type HairTool = 'turn' | 'fit' | 'line' | 'pieces';
/** what the tools change, which the library keeps (src/editor/ui/PeopleLibrary.tsx): `done` at the end of a drag */
export interface ToolHooks {
  fit?(key: 'width' | 'height' | 'depth' | 'length', value: number, done: boolean): void;
  line?(knots: number[], done: boolean): void;
  pick?(piece: number): void;
  move?(piece: number, edit: PieceEdit, done: boolean): void;
}

/** the lowest the men's hairline may be at an angle round the head (lowhair.py LINE_MIN), 0 where unknown */
function lineMin(floor: number[][], a: number): number {
  if (floor.length < 2) return 0;
  let y = floor[0][1];
  for (let k = 1; k < floor.length; k++) if (a > floor[k - 1][0]) y = floor[k - 1][1] + (floor[k][1] - floor[k - 1][1]) * Math.min(1, (a - floor[k - 1][0]) / Math.max(1e-3, floor[k][0] - floor[k - 1][0]));
  return y;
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
  /** the hairstyle's surface, the beard, the brows and the lashes, cut away where they are not hair */
  private readonly cutMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0 });
  private cutMesh: THREE.Mesh | null = null;
  /** the face's brows (thickness, raised m, arched m) and long lashes, and whether it is a woman's */
  private readonly faceU = { value: new THREE.Vector4(1, 0, 0, 0) };
  private readonly womanU = { value: 0 };
  private readonly hairU = { value: new THREE.Vector3() };
  /** the picture's skin colour and hairstyle (0 .. 15), for what the shader draws on the hair (hairLook.ts) */
  private readonly skinU = { value: new THREE.Vector3() };
  private readonly styleU = { value: 0 };
  private hairMeta: HairMeta | null = null;
  /** the lowest the men's hairline may go (lowhair.py LINE_MIN: the surface under it reaches no further) */
  private lineFloor: number[][] = [];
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
  /** the tool the picture's drags are for, what they change, the piece picked (0 none) */
  tool: HairTool = 'turn';
  hooks: ToolHooks = {};
  selected = 0;
  /** what the tools draw over the head (in its own frame: a child of its mesh), and the head drawn */
  private readonly overlay = new THREE.Group();
  private head: Head | null = null;
  private slot = 0;
  private hairNow: HairParams | null = null;
  /** a drag in hand: what it moves and how it started */
  private drag: { kind: 'fit'; key: 'width' | 'height' | 'depth' | 'length'; from: THREE.Vector2; dir: THREE.Vector2; len: number; v0: number }
    | { kind: 'line'; knot: number; knots: number[] } | { kind: 'piece'; id: number; plane: THREE.Plane; at: THREE.Vector3; e0: PieceEdit } | null = null;
  private readonly ray = new THREE.Raycaster();
  /** the bald head of each kit, for the hairline's knots to land on (its rest place) */
  private readonly bald = new Map<Kit, THREE.Mesh>();
  private readonly pickMesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));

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
    this.hairMeta = k.hair;
    this.lineFloor = k.hair?.m?.lineMin ?? [];
    if (k.heads) { this.shapeHeads(k.heads); this.shaped = true; }
  }

  /** the head's shape and grooves, by the game's GLSL (headMorph.ts), as the people's shader runs it (materials.ts);
   *  and the hair's layers, by its hairShell.ts */
  private shapeHeads(heads: { m: number[]; f: number[] }): void {
    const glsl = headGlsl(heads), hl = hairLookGlsl(this.hairMeta);
    const make = (mat: THREE.MeshStandardMaterial, mode: 'body' | 'cut' | 'shells') => {
      const shells = mode === 'shells';
      mat.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, { uFaceTex: { value: faceTexture() }, uSlot: this.slotU, uHairCol: this.hairU, uSkinC: this.skinU, uStyle: this.styleU, uHairLook: hairLookUniform,
          uHairLine: hairLineUniform, uHairPieces: { value: pieceTexture() }, uFace: this.faceU, uWoman: this.womanU });
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', `#include <common>
            ${glsl}
            ${hl}
            attribute vec3 aRest; attribute float aSkin; attribute vec4 aHairK; attribute float aLift; uniform float uSlot; uniform float uStyle;
            varying vec3 vRest; varying float vSkin; varying vec4 vHairK;
            ${shells ? 'attribute vec3 aShell; varying vec4 vShell; varying vec3 vShellN;' : ''}`)
          .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
            vec3 lMo = vec3(0.0);
            int lFi = int(uSlot + 0.5);
            vRest = aRest; vSkin = aSkin;
            // (a hairstyle's: how much is hair from its vertices, a lined-up style's fade: as materials.ts)
            vHairK = aHairK;
            float lK = aHairK.x - 1.0;
            vec4 lLook = uHairLook[int(uStyle + 0.5)];
            bool lLined = aHairK.x > 0.5 && (lK < 0.5 || (lK > 13.5 && lK < 16.5)) && lLook.x > 0.5;
            if (lLined) vHairK.w = hairFade(aRest, lLook);
            ${shells ? 'vShellN = objectNormal;' : ''}
            if (aRest.y > headLow(lFi > 7)) {
              vec4 lHL[${HEAD_LMS}]; vec4 lHQ[${HEAD_Q}]; vec3 lN;
              headLoad(lFi, lFi > 7, lHL, lHQ);
              // (a hairstyle's surface and a beard as the head under them goes: materials.ts)
              lMo = headMorphN(aRest - objectNormal * aLift, objectNormal, lHL, lHQ, lN);
              objectNormal = lN;
            }`)
          .replace('#include <begin_vertex>', `#include <begin_vertex>
            transformed += lMo;${shells ? `
            // (this layer: an instance each, out along the way out at the root; shorter and fewer down a fade and to an edge)
            float lT = float(gl_InstanceID + 1) / ${SHELLS.toFixed(1)};
            transformed += normalize(objectNormal) * aShell.x * mix(0.15, 1.0, vHairK.w * vHairK.w) * lT;
            vShell = vec4(lT, aShell.y * vHairK.w * vHairK.w, aShell.z, lLined ? 1.0 : 0.0);` : ''}`);
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', `#include <common>
            ${glsl}
            ${hl}
            uniform float uSlot; uniform float uStyle; uniform vec3 uHairCol; uniform vec3 uSkinC; uniform vec4 uFace; uniform float uWoman;
            varying vec3 vRest; varying float vSkin; varying vec4 vHairK; float lRoughK = 1.0; float lSpecK = 1.0; vec3 lRelief = vec3(0.0);
            ${shells ? `${SHELL_GLSL}\n            varying vec4 vShell; varying vec3 vShellN;` : ''}`)
          .replace('#include <color_fragment>', shells ? `#include <color_fragment>
            {
              vec3 lSx = dFdx(vRest), lSy = dFdy(vRest);
              float lFoot = length(abs(lSx) + abs(lSy));
              float lShade;
              if (vShell.w > 0.5 && hairLine(vRest, lSx, lSy) < 0.5) discard;
              if (hairStrand(vRest, normalize(vShellN), vShell.x, max(0.0009, 1.6 * lFoot), vShell.y, vShell.z, lShade) < 0.5) discard;
              diffuseColor.rgb = uHairCol * lShade;
            }` : `#include <color_fragment>
            {
              vec3 lDx = dFdx(vRest), lDy = dFdy(vRest);
              vec2 lUx = dFdx(vHairK.yz), lUy = dFdy(vHairK.yz);
              float lFoot = length(lDx) + length(lDy);
              if (vHairK.x > 0.5) {
                // a hairstyle or beard, a brow, a lash: the colour per pixel, as the game's (materials.ts); the vertex
                // colour is its shade
                float lK = vHairK.x - 1.0;
                vec4 lH = hairPixel(lK, vRest, lDx, lDy, vHairK.yz, lUx, lUy, int(uStyle + 0.5), vHairK.w, lFoot, uFace, uWoman > 0.5, lRelief);${mode === 'cut' ? `
                if (hairCut(lH.x, gl_FragCoord.xy)) discard;` : ''}
                vec3 lRoot = uHairCol * (lK > 11.5 && lK < 16.5 ? 0.95 : 0.7);
                diffuseColor.rgb = mix(uSkinC * diffuseColor.r, lRoot * lH.y * (1.3 * diffuseColor.r - 0.3), lH.x);
                lRoughK = mix(1.0, lH.z, lH.x);
                lSpecK = mix(1.0, lH.w, lH.x);
                lRelief *= lH.x;
              }
            }`)
          .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n            roughnessFactor = clamp(roughnessFactor * lRoughK, 0.05, 1.0);')
          .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n            material.specularColor *= lSpecK; material.specularColorBlended *= lSpecK; material.specularF90 *= lSpecK;')
          .replace('#include <normal_fragment_maps>', shells ? '#include <normal_fragment_maps>' : `#include <normal_fragment_maps>
            {
              vec3 lQx = dFdx(vRest), lQy = dFdy(vRest), lVx = dFdx(-vViewPosition), lVy = dFdy(-vViewPosition);
              int lFi = int(uSlot + 0.5);
              vec4 lHL[${HEAD_LMS}]; vec4 lHQ[${HEAD_Q}];
              if (vSkin > 0.5) {
                headLoad(lFi, lFi > 7, lHL, lHQ);
                if (headFineHere(vRest, lHL)) normal = headBump(normal, vRest, lQx, lQy, lVx, lVy, faceDirection, lHL, lHQ);
              }
              if (vHairK.x > 0.5) normal = hairBump(normal, lRelief, lVx, lVy, faceDirection);
            }`);
      };
      mat.customProgramCacheKey = () => `face-preview-head-4-${mode}`;
      mat.needsUpdate = true;
    };
    make(this.mat, 'body');
    make(this.cutMat, 'cut');
    make(this.shellMat, 'shells');
  }

  /** draw face `slot` with `q` (its numbers now) and the look, at `w` x `h` pixels */
  draw(slot: number, q: FaceParams, look: PreviewLook, w: number, h: number): void {
    if (!this.heads) return;
    const name = look.outfit && this.heads[look.outfit] ? look.outfit : isMan(slot) ? 'lp_m_tee' : 'lp_f_casual';
    const head = this.heads[name];
    head.set(q, look, isMan(slot), this.shaped);
    this.slotU.value = slot;
    this.hairU.value.set(...linear(hairColour(Math.max(0, Math.min(3, look.hair)))));
    this.skinU.value.set(...skinAt(look.skin));
    this.styleU.value = (isMan(slot) ? 0 : 8) + look.style;
    this.faceU.value.set(q.browThick, q.browLift / 1000, q.browArch / 1000, q.lashes ? 1 : 0);
    this.womanU.value = isMan(slot) ? 0 : 1;
    if (!this.mesh || this.mesh.geometry !== head.geom) {
      if (this.mesh) this.pivot.remove(this.mesh);
      this.mesh = new THREE.Mesh(head.geom, this.mat);
      this.pivot.add(this.mesh);
      this.cutMesh = new THREE.Mesh(head.cut, this.cutMat);
      this.cutMesh.frustumCulled = false;
      this.mesh.add(this.cutMesh);
      this.shellMesh = this.shaped ? new THREE.Mesh(head.shells, this.shellMat) : null;
      if (this.shellMesh) { this.shellMesh.frustumCulled = false; this.mesh.add(this.shellMesh); }
      this.mesh.add(this.overlay);
    }
    this.head = head;
    this.slot = (isMan(slot) ? 0 : 8) + look.style;
    this.hairNow = hair(this.slot);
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
    this.drawTools(look);
    this.renderer.render(this.scene, this.camera);
  }

  // ---- the tools
  /** the hair worn, its vertices (the head's current places), the head's middle */
  private styleVerts(): number[] {
    const h = this.head;
    if (!h) return [];
    const k = h.kit, bit = 1 << (this.slot % 8), out: number[] = [];
    for (let i = 0; i < k.n; i++) if ((k.hair[i] & 255) & bit) out.push(i);
    return out;
  }
  /** the fit's rings: round the hair across (its width and depth) and up and down it (its height, how far it hangs) */
  private rings(): { hc: THREE.Vector3; rx: number; rz: number; top: number; bottom: number } | null {
    const h = this.head, q = this.hairNow;
    if (!h || !q) return null;
    const hc = h.kit.hc, pos = h.geom.attributes.position.array as Float32Array;
    let rx = 0, rz = 0, top = 0, bottom = 0;
    for (const i of this.styleVerts()) {
      rx = Math.max(rx, Math.abs(pos[i * 3] - hc.x)); rz = Math.max(rz, Math.abs(pos[i * 3 + 2] - hc.z));
      top = Math.max(top, pos[i * 3 + 1] - hc.y); bottom = Math.min(bottom, pos[i * 3 + 1] - hc.y);
    }
    return rx > 0 ? { hc, rx: rx + 0.004, rz: rz + 0.004, top: top + 0.004, bottom: bottom - 0.004 } : null;
  }
  /** the men's hairline on the head, one side's (+1 the person's left): its knots' places, and the path every 2 degrees */
  private linePath(knots: number[], side: number): { knots: THREE.Vector3[]; path: THREE.Vector3[]; seen: boolean[]; knotSeen: boolean[] } {
    const h = this.head!, hc = h.kit.hc;
    // (in the head's frame; whether the camera sees it: the side of the head facing it, not round the back)
    const eye = this.mesh!.worldToLocal(this.camera.position.clone());
    const at = (a: number, y: number): [THREE.Vector3, boolean] => {
      const d = new THREE.Vector3(side * Math.sin((a * Math.PI) / 180), 0, Math.cos((a * Math.PI) / 180));
      const from = new THREE.Vector3(hc.x, y, hc.z).addScaledVector(d, 0.3);
      this.ray.set(from.applyMatrix4(this.mesh!.matrixWorld), d.clone().transformDirection(this.mesh!.matrixWorld).negate());
      const hit = this.ray.intersectObject(this.baldOf(h.kit), false)[0];
      const p = hit ? this.mesh!.worldToLocal(hit.point.clone()).addScaledVector(d, 0.0015) : new THREE.Vector3(hc.x, y, hc.z).addScaledVector(d, 0.09);
      return [p, d.dot(eye.clone().sub(p)) > 0];
    };
    const yAt = (a: number) => {
      let y = knots[1];
      for (let k = 1; k < LINE_KNOTS; k++) if (a > knots[(k - 1) * 2]) y = knots[(k - 1) * 2 + 1] + (knots[k * 2 + 1] - knots[(k - 1) * 2 + 1]) * Math.min(1, Math.max(0, (a - knots[(k - 1) * 2]) / Math.max(1e-3, knots[k * 2] - knots[(k - 1) * 2])));
      return y;
    };
    const path: THREE.Vector3[] = [], seen: boolean[] = [];
    for (let a = 0; a <= 180; a += 2) { const [p, v] = at(a, yAt(a)); path.push(p); seen.push(v); }
    const ks = Array.from({ length: LINE_KNOTS }, (_, k) => at(knots[k * 2], knots[k * 2 + 1]));
    return { knots: ks.map((x) => x[0]), path, seen, knotSeen: ks.map((x) => x[1]) };
  }
  /** the kit's bald head (its skin, at rest: the line's knots land on it) */
  private baldOf(k: Kit): THREE.Mesh {
    let m = this.bald.get(k);
    if (!m) {
      const idx: number[] = [];
      for (let t = 0; t < k.tri.length; t += 3) {
        const a = k.tri[t], b = k.tri[t + 1], c = k.tri[t + 2];
        if (k.reg[a] === R.skin && k.hair[a] === 0 && k.pos[a * 3 + 1] > k.hc.y - 0.12) idx.push(a, b, c);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(k.pos, 3));
      g.setIndex(idx);
      m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
      this.bald.set(k, m);
    }
    m.matrixWorld.copy(this.mesh!.matrixWorld);
    return m;
  }
  /** what the tools draw over the head */
  private drawTools(look: PreviewLook): void {
    for (const o of [...this.overlay.children]) { this.overlay.remove(o); (o as THREE.Line).geometry?.dispose(); }
    if (!this.head || this.tool === 'turn' || this.framing !== 'head') return;
    this.mesh!.updateMatrixWorld(true);
    const accent = 0xff7a1a, line = (pts: THREE.Vector3[], loop: boolean, color = accent) => {
      const g = new THREE.BufferGeometry().setFromPoints(pts);
      const l = new (loop ? THREE.LineLoop : THREE.Line)(g, new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true, opacity: 0.85 }));
      l.renderOrder = 10;
      this.overlay.add(l);
    };
    const dots = (pts: THREE.Vector3[], size = 10, color = 0xffffff) => {
      const g = new THREE.BufferGeometry().setFromPoints(pts);
      const p = new THREE.Points(g, new THREE.PointsMaterial({ color, size, sizeAttenuation: false, depthTest: false, transparent: true }));
      p.renderOrder = 11;
      this.overlay.add(p);
    };
    if (this.tool === 'fit') {
      const r = this.rings();
      if (!r) return;
      const { hc, rx, rz, top, bottom } = r, across: THREE.Vector3[] = [], upDown: THREE.Vector3[] = [];
      for (let k = 0; k < 64; k++) {
        const a = (k / 64) * Math.PI * 2;
        across.push(new THREE.Vector3(hc.x + Math.sin(a) * rx, hc.y, hc.z + Math.cos(a) * rz));
        const ry = Math.cos(a) > 0 ? top : -bottom;
        upDown.push(new THREE.Vector3(hc.x + Math.sin(a) * rx, hc.y + Math.cos(a) * ry, hc.z));
      }
      line(across, true);
      line(upDown, true, 0x4ab0ff);
      const hs = [new THREE.Vector3(hc.x + rx, hc.y, hc.z), new THREE.Vector3(hc.x - rx, hc.y, hc.z), new THREE.Vector3(hc.x, hc.y, hc.z + rz), new THREE.Vector3(hc.x, hc.y, hc.z - rz),
        new THREE.Vector3(hc.x, hc.y + top, hc.z)];
      if (HANGS.has(this.slot)) hs.push(new THREE.Vector3(hc.x, hc.y + bottom, hc.z));
      dots(hs, 12);
    } else if (this.tool === 'line' && this.slot < 8 && !look.bald) {
      const knots = this.drag?.kind === 'line' ? this.drag.knots : hairLine();
      for (const side of [1, -1]) {
        const p = this.linePath(knots, side);
        // (the runs of it the camera sees)
        let run: THREE.Vector3[] = [];
        p.path.forEach((x, i) => { if (p.seen[i]) run.push(x); else { if (run.length > 1) line(run, false); run = []; } });
        if (run.length > 1) line(run, false);
        dots(p.knots.filter((_, k) => p.knotSeen[k]), 10);
      }
    } else if (this.tool === 'pieces' && this.selected > 0) {
      const c = pieceCentres(this.slot)[this.selected - 1], e = pieces(this.slot)[this.selected];
      if (c) dots([new THREE.Vector3(c[0] + (e?.[0] ?? 0), c[1] + (e?.[1] ?? 0), c[2] + (e?.[2] ?? 0))], 14, accent);
    }
  }
  /** a point of the canvas (CSS pixels) as a ray from the camera */
  private aim(x: number, y: number, w: number, h: number): void {
    this.ray.setFromCamera(new THREE.Vector2((x / w) * 2 - 1, -(y / h) * 2 + 1), this.camera);
  }
  /** a place in the head's frame on the canvas (CSS pixels) */
  private onScreen(p: THREE.Vector3, w: number, h: number): THREE.Vector2 {
    const v = p.clone().applyMatrix4(this.mesh!.matrixWorld).project(this.camera);
    return new THREE.Vector2((v.x + 1) * 0.5 * w, (1 - v.y) * 0.5 * h);
  }
  /** a press on the picture: whether a tool takes it (else it turns the head) */
  down(x: number, y: number, w: number, h: number): boolean {
    if (!this.head || !this.mesh || this.tool === 'turn') return false;
    this.mesh.updateMatrixWorld(true);
    const at = new THREE.Vector2(x, y);
    if (this.tool === 'fit') {
      const r = this.rings(), q = this.hairNow;
      if (!r || !q) return false;
      const { hc, rx, rz, top, bottom } = r, c = this.onScreen(hc, w, h);
      const handles: [THREE.Vector3, 'width' | 'height' | 'depth' | 'length'][] = [[new THREE.Vector3(hc.x + rx, hc.y, hc.z), 'width'], [new THREE.Vector3(hc.x - rx, hc.y, hc.z), 'width'],
        [new THREE.Vector3(hc.x, hc.y, hc.z + rz), 'depth'], [new THREE.Vector3(hc.x, hc.y, hc.z - rz), 'depth'], [new THREE.Vector3(hc.x, hc.y + top, hc.z), 'height']];
      if (HANGS.has(this.slot)) handles.push([new THREE.Vector3(hc.x, hc.y + bottom, hc.z), 'length']);
      let best: { key: 'width' | 'height' | 'depth' | 'length'; s: THREE.Vector2 } | null = null, bd = 14;
      for (const [p, key] of handles) { const sp = this.onScreen(p, w, h), d = sp.distanceTo(at); if (d < bd) { bd = d; best = { key, s: sp }; } }
      if (!best) return false;
      const dir = best.s.clone().sub(c), len = Math.max(dir.length(), 1);
      this.drag = { kind: 'fit', key: best.key, from: c, dir: dir.normalize(), len, v0: q[best.key] };
      return true;
    }
    if (this.tool === 'line') {
      if (this.slot >= 8) return false;
      const knots = hairLine();
      let best = -1, bd = 12;
      for (const side of [1, -1]) {
        const lp = this.linePath(knots, side);
        lp.knots.forEach((p, k) => { const d = this.onScreen(p, w, h).distanceTo(at); if (lp.knotSeen[k] && d < bd) { bd = d; best = k; } });
      }
      if (best < 0) return false;
      this.drag = { kind: 'line', knot: best, knots };
      return true;
    }
    // pieces: the one under the pointer, picked and taken
    const k = this.head.kit;
    this.pickMesh.geometry.setAttribute('position', this.head.geom.attributes.position);
    this.pickMesh.geometry.setIndex(Array.from(this.head.shown));
    this.pickMesh.matrixWorld.copy(this.mesh.matrixWorld);
    this.aim(x, y, w, h);
    const hit = this.ray.intersectObject(this.pickMesh, false)[0];
    const bit = 1 << (this.slot % 8);
    const v = hit?.face ? [hit.face.a, hit.face.b, hit.face.c].find((i) => k.piece[i] > 0 && ((k.hair[i] & 255) & bit)) : undefined;
    const id = v !== undefined ? k.piece[v] : 0;
    this.selected = id;
    this.hooks.pick?.(id);
    if (!id || !hit) return id > 0;
    const n = new THREE.Vector3();
    this.camera.getWorldDirection(n);
    this.drag = { kind: 'piece', id, plane: new THREE.Plane().setFromNormalAndCoplanarPoint(n, hit.point), at: hit.point.clone(), e0: [...(pieces(this.slot)[id] ?? [0, 0, 0, 1])] as PieceEdit };
    return true;
  }
  /** the pointer moving with a tool's drag in hand */
  move(x: number, y: number, w: number, h: number): void {
    const d = this.drag;
    if (!d || !this.mesh) return;
    if (d.kind === 'fit') {
      const along = new THREE.Vector2(x, y).sub(d.from).dot(d.dir);
      this.hooks.fit?.(d.key, Math.max(0.2, d.v0 * (along / d.len)), false);
    } else if (d.kind === 'line') {
      this.aim(x, y, w, h);
      const hit = this.ray.intersectObject(this.baldOf(this.head!.kit), false)[0];
      if (!hit) return;
      const p = this.mesh.worldToLocal(hit.point.clone()), hc = this.head!.kit.hc;
      const k = d.knot, out = [...d.knots];
      let a = Math.abs((Math.atan2(p.x - hc.x, p.z - hc.z) * 180) / Math.PI);
      if (k === 0) a = 0;
      else if (k === LINE_KNOTS - 1) a = 180;
      else a = Math.min(Math.max(a, out[(k - 1) * 2] + 0.5), out[(k + 1) * 2] - 0.5);
      out[k * 2] = +a.toFixed(2);
      out[k * 2 + 1] = +Math.max(p.y, lineMin(this.lineFloor, a)).toFixed(4);
      d.knots = out;
      this.hooks.line?.(out, false);
    } else {
      this.aim(x, y, w, h);
      const at = this.ray.ray.intersectPlane(d.plane, new THREE.Vector3());
      if (!at) return;
      const inv = new THREE.Matrix3().setFromMatrix4(this.mesh.matrixWorld).invert();
      const delta = at.clone().sub(d.at).applyMatrix3(inv);
      this.hooks.move?.(d.id, [d.e0[0] + delta.x, d.e0[1] + delta.y, d.e0[2] + delta.z, d.e0[3]], false);
    }
  }
  /** the drag let go: what it changed, kept */
  up(): void {
    const d = this.drag;
    this.drag = null;
    if (!d) return;
    if (d.kind === 'fit') this.hooks.fit?.(d.key, this.hairNow?.[d.key] ?? d.v0, true);
    else if (d.kind === 'line') this.hooks.line?.(d.knots, true);
    else this.hooks.move?.(d.id, pieces(this.slot)[d.id] ?? d.e0, true);
  }
  /** whether a drag of a tool's is in hand */
  get dragging(): boolean { return this.drag !== null; }

  /** `lose`: give the context back at once (a canvas of the stage's own; never one a component may mount again, as
   *  React's development mode does: it would get the lost context back) */
  dispose(lose = false): void {
    for (const h of Object.values(this.heads ?? {})) { h.geom.dispose(); h.shells.dispose(); h.cut.dispose(); }
    this.mat.dispose();
    this.shellMat.dispose();
    this.cutMat.dispose();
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
