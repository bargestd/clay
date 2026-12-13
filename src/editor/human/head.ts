// Head mode's tools on the picture (ADR-0009; PROMPT.md §4.2): what each does with the pointer, and their handles.
//
// - Sculpt: the face's landmarks as dots; a dot dragged moves in the view's plane. The landmark's offset is
//   (where it was dropped − where it would be unsculpted) / the face's scale, so a dot lands where it is dropped as
//   near as the identity prior lets it (the core's solve, morph.rs). Symmetry mirrors the move to the landmark's twin
//   (x negated); a landmark on the midline moves only up, down, in and out.
// - Transform: a feature (an eye, the nose, the jaw…) moved, scaled or turned as one: a drag moves it, Shift+drag
//   scales it about its centre, Alt+drag turns it about the view's axis. Written as its landmarks' sculpt offsets.
//   The pick goes both ways: a dot pressed picks its feature in the panel, a feature picked in the panel (its row, its
//   slider, a Nose, Lips or Chin setting) marks its dots here (faceSettings.ts has the panel's settings).
//   The eyes and the ears are not sculpted here (Kobina, 24 Nov 2026: the eye's row moved "the ears, even the shoulder
//   and neck"): their dots set their DNA's own per-side fields (faceSettings.ts EYE_SIDE_FIELDS, EAR_SIDE_FIELDS),
//   which move that eye or that ear alone. An eye's corner dots set its width and its lid dots its height (each about
//   the eye's middle, the dot following the pointer), its centre dot (a dot of its own, Transform only) its place, up
//   and down and in and out (its vertical position and spacing); ⇧ + drag scales it, Alt + drag turns it about its
//   centre (its angle). An ear's top dot sets its upper outwardness and its lobe dot the whole ear's (dragged out from
//   the head or in), either one dragged up or down raises it and forward or back moves it; ⇧ + drag sizes it, Alt +
//   drag turns it.
// - Blend: three presets in slots round the picture; a face region (brow, eyes, nose, cheeks, mouth, jaw, chin,
//   ears) pressed and dragged toward a slot takes more of that preset (face.regionBlends; the core blends the region's
//   own controls only).
// - Teeth & Eyelashes: no handles; the section view shows the mouth inside.
// A drag shows its DNA as it goes (a bake, the latest wins) and keeps it on release: one undo step.
import * as THREE from 'three';
import { create } from 'zustand';
import { FACE_REGIONS, type FaceRegion, type HumanDNA, type Vec3 } from '../../human/dna.gen';
import { EYE_HEIGHT_SHOWN, EYE_WIDTH_SHOWN, sideFields, sideValue, withSides, type Side, type SideGroup } from './faceSettings';
import type { HumanStage, StageTool } from './stage';
import type { HumanEditor } from './model';

export type HeadTool = 'head-blend' | 'transform' | 'sculpt' | 'mouth';
export const HEAD_TOOLS: readonly HeadTool[] = ['head-blend', 'transform', 'sculpt', 'mouth'];

/** face.json's landmarks and features, as the tools need them */
export interface FaceInfo {
  landmarks: { id: string; twin: string }[];
  text: Record<string, string>;
  features: { id: string; title: string; landmarks: string[]; mirror: string | null }[];
}

// (the lash sets and the teeth's age are the person's: src/human/person.ts)
export { LASH_CARDS, lashesOf, TEETH_FROM_AGE } from '../../human/person';

export const REGION_TITLES: Record<FaceRegion, string> = {
  brow: 'Brow', eyes: 'Eyes', nose: 'Nose', cheeks: 'Cheeks', mouth: 'Mouth', jaw: 'Jaw', chin: 'Chin', ears: 'Ears',
};

/** where Blend's three slots sit over the picture (fractions of its width and height) */
export const SLOT_AT: readonly [number, number][] = [[0.16, 0.3], [0.84, 0.3], [0.5, 0.8]];

export interface HeadUi {
  symmetry: boolean;
  /** the landmark dots shown (Sculpt and Transform; remembered) */
  dots: boolean;
  /** Blend's slots: preset ids ('' empty) */
  slots: [string, string, string];
  /** under the pointer, or being dragged */
  region: FaceRegion | null;
  feature: string | null;
  landmark: string | null;
  /** a drag under way (the panel says what it does) */
  dragging: boolean;
}
const DOTS_KEY = 'chm.head.dots';
const dotsKept = (): boolean => { try { return localStorage.getItem(DOTS_KEY) !== '0'; } catch { return true; } };
export const useHead = create<HeadUi>(() => ({ symmetry: true, dots: dotsKept(), slots: ['', '', ''], region: null, feature: null, landmark: null, dragging: false }));
/** the dots shown or hidden, remembered across reloads */
export function setDots(on: boolean): void {
  useHead.setState({ dots: on });
  try { localStorage.setItem(DOTS_KEY, on ? '1' : '0'); } catch { /* storage off: this session only */ }
}

const PICK_PX = 14;
const MIRROR = (v: THREE.Vector3) => new THREE.Vector3(-v.x, v.y, v.z);
const round = (x: number) => Math.round(x * 1e6) / 1e6;

/** the landmark dots: drawn over the skin (nudged toward the eye, so the head still hides those behind it) */
class Dots {
  readonly points: THREE.Points;
  private readonly pos: THREE.BufferAttribute;
  private readonly state: THREE.BufferAttribute;
  constructor(n: number) {
    const g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(3 * n), 3);
    this.state = new THREE.BufferAttribute(new Float32Array(n), 1);
    g.setAttribute('position', this.pos);
    g.setAttribute('state', this.state);
    const m = new THREE.ShaderMaterial({
      uniforms: { uSize: { value: 9 } },
      // (state: 0 plain, 1 sculpted, 2 picked, 3 in hand; 10 more for an eye's centre dot, drawn with a dark pip;
      // below 0 not drawn)
      vertexShader: `attribute float state; uniform float uSize; varying float vState;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          mv.xyz += normalize(-mv.xyz) * 0.006;
          gl_Position = projectionMatrix * mv;
          float s = state > 9.5 ? state - 10.0 : state;
          gl_PointSize = state < -0.5 ? 0.0 : uSize * (s > 2.5 ? 1.45 : s > 1.5 ? 1.25 : 1.0) * (state > 9.5 ? 1.15 : 1.0);
          vState = state;
        }`,
      fragmentShader: `varying float vState;
        void main() {
          if (vState < -0.5) discard;
          vec2 p = gl_PointCoord * 2.0 - 1.0;
          float r = dot(p, p);
          if (r > 1.0) discard;
          float s = vState > 9.5 ? vState - 10.0 : vState;
          vec3 fill = s > 2.5 ? vec3(1.0, 0.48, 0.18) : s > 1.5 ? vec3(1.0, 0.72, 0.5) : s > 0.5 ? vec3(1.0, 0.86, 0.62) : vec3(0.97);
          vec3 dark = vec3(0.1, 0.08, 0.07);
          if (vState > 9.5) fill = mix(dark, fill, smoothstep(0.05, 0.12, r));
          gl_FragColor = vec4(mix(fill, dark, smoothstep(0.5, 0.62, r)), 1.0);
        }`,
      depthWrite: false,
      transparent: true,
    });
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
    this.points.renderOrder = 11;
  }
  set(i: number, p: THREE.Vector3): void { this.pos.setXYZ(i, p.x, p.y, p.z); this.pos.needsUpdate = true; }
  mark(states: ArrayLike<number>): void { (this.state.array as Float32Array).set(states); this.state.needsUpdate = true; }
  size(px: number): void { (this.points.material as THREE.ShaderMaterial).uniforms.uSize.value = px; }
  dispose(): void { this.points.geometry.dispose(); (this.points.material as THREE.Material).dispose(); }
}

/** an eye's or an ear's dot in Transform's hand: what it sets (faceSettings.ts EYE_SIDE_FIELDS, EAR_SIDE_FIELDS) */
interface SideGrab {
  g: SideGroup;
  side: Side;
  how: 'width' | 'height' | 'place' | 'scale' | 'tilt' | 'ear' | 'ear-size' | 'ear-turn';
  /** the dot pressed: an ear's top or lobe */
  dot: string;
  /** the side's values at the press */
  v0: Record<string, number>;
  /** the eye's centre (its four dots' middle), the dot's way out from it and how far it is (m) */
  centre: THREE.Vector3;
  dir: THREE.Vector3;
  r: number;
  /** the face's left (+1 or -1 along x) for this side's outward, and its forward along z */
  out: number;
  fwd: number;
}

/** an eye's centre dot: Transform's handle for its place (it has no landmark of its own) */
const CENTRES: readonly [string, string] = ['eye-centre-l', 'eye-centre-r'];
const EYE_DOTS = (side: Side) => [`eye-inner-${side}`, `eye-outer-${side}`, `lid-upper-${side}`, `lid-lower-${side}`];
/** an ear's field per millimetre of its dot's move, at the base head's size (tests/face.rs measures them: the ear 19 mm up
 *  a unit, 12 forward, its lobe 6.5 out; its top's dot sits where the upper outwardness moves nothing, so its own 8 is
 *  the helix's) */
const EAR_MM = { up: 19, forward: 11, out: 6.5, outTop: 8 };

interface Grab {
  kind: 'move' | 'scale' | 'turn' | 'blend' | 'side';
  x0: number;
  y0: number;
  /** the drag's plane (move) */
  plane?: THREE.Plane;
  hit0?: THREE.Vector3;
  /** the landmarks moved, their baked places at the press */
  ids: string[];
  centre?: THREE.Vector3;
  axis?: THREE.Vector3;
  /** every landmark's baked place at the press (the bakes during the drag move them) */
  p0: Map<string, THREE.Vector3>;
  /** blend: the region and the slots' weights at the press */
  region?: FaceRegion;
  w0?: number[];
  /** side: an eye's or an ear's dot */
  side?: SideGrab;
  dna: HumanDNA;
}

/** Head mode's tools on the stage: one object for the four, the tool in hand read from the window's state */
export class HeadTools implements StageTool {
  tool: HeadTool | null = null;
  private readonly dots: Dots;
  private readonly at = new Map<string, number>();
  private grab: Grab | null = null;
  /** each region's body triangles, for the highlight */
  private regionTris: Uint32Array[] = [];
  private shownRegion: FaceRegion | null = null;
  private readonly unsub: () => void;

  constructor(private readonly editor: HumanEditor, private readonly stage: HumanStage, private readonly face: FaceInfo) {
    face.landmarks.forEach((l, i) => this.at.set(l.id, i));
    this.dots = new Dots(face.landmarks.length + CENTRES.length);
    stage.overlay.add(this.dots.points);
    this.buildRegions();
    this.refresh();
    // a feature picked in the panel (its list, a slider, a preset) is picked on the face too: its dots marked, and a
    // drag on one of them takes it (down())
    this.unsub = useHead.subscribe((h, was) => {
      if (h.dots !== was.dots) this.use(this.tool);
      if (h.feature !== was.feature || h.landmark !== was.landmark || h.symmetry !== was.symmetry) this.markDots();
    });
  }

  dispose(): void {
    this.unsub();
    this.stage.overlay.remove(this.dots.points);
    this.dots.dispose();
    this.stage.setHighlight(null);
    if (this.stage.tool === this) this.stage.tool = null;
  }

  /** the tool in hand (null: not Head mode): its handles shown */
  use(t: HeadTool | null): void {
    this.tool = t;
    this.dots.points.visible = (t === 'sculpt' || t === 'transform') && useHead.getState().dots;
    // (the face edited, the arrow over it: a cursor another mode left on the canvas cleared)
    if (t) this.stage.canvas.style.cursor = '';
    this.showRegion(null);
    this.refresh();
  }

  private buildRegions(): void {
    const t = this.editor.topologyNow();
    if (!t?.regions?.length) return;
    const lists: number[][] = FACE_REGIONS.map(() => []);
    const end = t.groups && t.groups.length >= 2 ? t.groups[1] : t.index.length;
    for (let k = 0; k < end; k += 3) {
      const a = t.regions[t.index[k]], b = t.regions[t.index[k + 1]], c = t.regions[t.index[k + 2]];
      const r = a === b || a === c ? a : b === c ? b : 255;
      if (r < FACE_REGIONS.length) lists[r].push(t.index[k], t.index[k + 1], t.index[k + 2]);
    }
    this.regionTris = lists.map((l) => Uint32Array.from(l));
  }

  // ---- the landmarks as baked (and as they would be with no sculpt)
  private baked(id: string): THREE.Vector3 | null {
    const L = this.editor.landmarks, i = this.at.get(id);
    return L && i !== undefined ? new THREE.Vector3(L[3 * i], L[3 * i + 1], L[3 * i + 2]) : null;
  }
  private unsculpted(id: string): THREE.Vector3 | null {
    const L = this.editor.landmarks, i = this.at.get(id), n = this.face.landmarks.length;
    return L && i !== undefined ? new THREE.Vector3(L[3 * (n + i)], L[3 * (n + i) + 1], L[3 * (n + i) + 2]) : null;
  }
  private snapshot(): Map<string, THREE.Vector3> {
    return new Map(this.face.landmarks.map((l) => [l.id, this.baked(l.id)!]));
  }
  private twin(id: string): string { return this.face.landmarks[this.at.get(id) ?? 0]?.twin ?? id; }
  /** an eye's centre: its four dots' middle as baked */
  private centre(side: Side): THREE.Vector3 | null {
    const ps = EYE_DOTS(side).map((id) => this.baked(id));
    if (ps.some((p) => !p)) return null;
    return ps.reduce<THREE.Vector3>((a, p) => a.add(p!), new THREE.Vector3()).multiplyScalar(1 / ps.length);
  }
  /** a dot's place: a landmark's, or an eye's centre */
  private dotPlace(id: string): THREE.Vector3 | null {
    const c = CENTRES.indexOf(id);
    return c >= 0 ? this.centre(c === 0 ? 'l' : 'r') : this.baked(id);
  }
  /** the eye or the ear a dot belongs to while Transform is in hand (null: a feature of the sculpt's) */
  private sideOf(id: string): { g: SideGroup; side: Side } | null {
    const c = CENTRES.indexOf(id);
    if (c >= 0) return { g: 'eyeShape', side: c === 0 ? 'l' : 'r' };
    const side = id.endsWith('-l') ? 'l' : id.endsWith('-r') ? 'r' : null;
    if (!side) return null;
    if (EYE_DOTS(side).includes(id)) return { g: 'eyeShape', side };
    if (id === `ear-top-${side}` || id === `ear-lobe-${side}`) return { g: 'earShape', side };
    return null;
  }

  /** a bake came: the dots go where the landmarks are now, marked by what is sculpted and picked */
  refresh(): void {
    const L = this.editor.landmarks;
    if (L) this.face.landmarks.forEach((l, i) => this.dots.set(i, new THREE.Vector3(L[3 * i], L[3 * i + 1], L[3 * i + 2])));
    if (L) CENTRES.forEach((id, k) => { const c = this.dotPlace(id); if (c) this.dots.set(this.face.landmarks.length + k, c); });
    this.markDots();
    this.dots.size(9 * this.stage.renderer.getPixelRatio());
    this.stage.invalidate();
  }

  private markDots(): void {
    const sculpt = this.editor.dnaNow()?.face.sculpt ?? {};
    const { feature, landmark } = useHead.getState();
    const inFeature = new Set(this.featureIds(feature));
    const s = this.face.landmarks.map((l): number => {
      if (this.grab?.ids.includes(l.id)) return 3;
      if (l.id === landmark || inFeature.has(l.id)) return 2;
      // (Transform's eyes and ears: what is sculpted on them is Sculpt's, not theirs)
      return sculpt[l.id] && !(this.tool === 'transform' && this.sideOf(l.id)) ? 1 : 0;
    });
    // the eyes' centre dots: Transform's only
    const dna = this.editor.dnaNow();
    CENTRES.forEach((id, k) => {
      const side: Side = k === 0 ? 'l' : 'r';
      const moved = !!dna && (sideValue(dna, 'eyeShape', side, 'up') !== 0 || sideValue(dna, 'eyeShape', side, 'apart') !== 0);
      s.push(this.tool !== 'transform' ? -1 : 10 + (this.grab?.ids.includes(id) ? 3 : id === landmark || inFeature.has(`eye-inner-${side}`) ? 2 : moved ? 1 : 0));
    });
    this.dots.mark(s);
    this.stage.invalidate();
  }

  /** a feature's landmarks, and its mirror's while symmetry is on */
  private featureIds(id: string | null): string[] {
    const f = this.face.features.find((x) => x.id === id);
    if (!f) return [];
    const m = useHead.getState().symmetry && f.mirror ? this.face.features.find((x) => x.id === f.mirror) : undefined;
    return [...new Set([...f.landmarks, ...(m?.landmarks ?? [])])];
  }

  /** the dot under the pointer (in front: the head hides those behind it) */
  private dotAt(e: { clientX: number; clientY: number }): string | null {
    const L = this.editor.landmarks;
    if (!L || !this.dots.points.visible) return null;
    const r = this.stage.canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    let best: string | null = null, bd = PICK_PX * PICK_PX;
    const ids = [...this.face.landmarks.map((l) => l.id), ...(this.tool === 'transform' ? CENTRES : [])];
    for (const id of ids) {
      const p = this.dotPlace(id);
      if (!p) continue;
      const s = this.stage.toScreen(p), d = (s.x - x) ** 2 + (s.y - y) ** 2;
      if (d < bd) { bd = d; best = id; }
    }
    if (!best) return null;
    const hit = this.stage.pickBody(this.stage.rayAt(e)), cam = this.stage.camera.position;
    if (hit && hit.point.distanceTo(cam) < this.dotPlace(best)!.distanceTo(cam) - 0.012) return null;
    return best;
  }

  private regionAt(ray: THREE.Ray): FaceRegion | null {
    const hit = this.stage.pickBody(ray), t = this.editor.topologyNow();
    if (!hit || !t?.regions) return null;
    const r = t.regions[hit.vertex];
    return r < FACE_REGIONS.length ? FACE_REGIONS[r] : null;
  }

  private showRegion(r: FaceRegion | null): void {
    if (r === this.shownRegion) return;
    this.shownRegion = r;
    this.stage.setHighlight(r ? this.regionTris[FACE_REGIONS.indexOf(r)] ?? null : null);
    useHead.setState({ region: r });
  }

  // ---- StageTool
  hover(ray: THREE.Ray | null, e?: PointerEvent): void {
    if (this.grab) return;
    if (this.tool === 'head-blend') { this.showRegion(ray ? this.regionAt(ray) : null); return; }
    if (this.tool !== 'sculpt' && this.tool !== 'transform') return;
    const id = ray && e ? this.dotAt(e) : null;
    if (id !== useHead.getState().landmark) { useHead.setState({ landmark: id }); this.markDots(); }
  }

  down(e: PointerEvent, ray: THREE.Ray): boolean {
    const dna = this.editor.dnaNow();
    if (!dna || !this.editor.landmarks) return false;
    if (this.tool === 'head-blend') {
      const region = this.regionAt(ray);
      if (!region) return false;
      const list = dna.face.regionBlends[region] ?? [];
      const slots = useHead.getState().slots;
      this.grab = { kind: 'blend', x0: e.clientX, y0: e.clientY, ids: [], p0: new Map(), region, dna, w0: slots.map((s) => list.find((w) => w.presetId === s)?.weight ?? 0) };
      this.showRegion(region);
      useHead.setState({ dragging: true });
      return true;
    }
    if (this.tool !== 'sculpt' && this.tool !== 'transform') return false;
    const id = this.dotAt(e);
    if (!id) return false;
    const fwd = this.stage.camera.getWorldDirection(new THREE.Vector3()), p0 = this.snapshot();
    if (this.tool === 'sculpt') {
      const p = p0.get(id)!, plane = new THREE.Plane().setFromNormalAndCoplanarPoint(fwd, p);
      this.grab = { kind: 'move', x0: e.clientX, y0: e.clientY, ids: [id], dna, p0, plane, hit0: ray.intersectPlane(plane, new THREE.Vector3()) ?? p };
      useHead.setState({ landmark: id, dragging: true });
    } else if (this.sideOf(id)) {
      this.grab = this.sideGrab(id, e, ray, dna, fwd, p0);
      if (!this.grab) return false;
      const { g, side } = this.grab.side!;
      useHead.setState({ feature: `${g === 'eyeShape' ? 'eye' : 'ear'}-${side}`, landmark: id, dragging: true });
    } else {
      // the feature: the one picked in the panel if it has this landmark, else the first that has it
      const now = useHead.getState().feature;
      const f = this.face.features.find((x) => x.id === now && x.landmarks.includes(id)) ?? this.face.features.find((x) => x.landmarks.includes(id));
      if (!f) return false;
      const ids = f.landmarks;
      const centre = ids.reduce((a, l) => a.add(p0.get(l)!), new THREE.Vector3()).multiplyScalar(1 / ids.length);
      const kind = e.shiftKey ? 'scale' : e.altKey ? 'turn' : 'move';
      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(fwd, centre);
      this.grab = { kind, x0: e.clientX, y0: e.clientY, ids, dna, p0, centre, axis: fwd.clone(), plane, hit0: ray.intersectPlane(plane, new THREE.Vector3()) ?? centre };
      useHead.setState({ feature: f.id, landmark: id, dragging: true });
    }
    this.markDots();
    return true;
  }

  /** an eye's or an ear's dot pressed (Transform): what the drag will set, from the press */
  private sideGrab(id: string, e: PointerEvent, ray: THREE.Ray, dna: HumanDNA, fwd: THREE.Vector3, p0: Map<string, THREE.Vector3>): Grab | null {
    const { g, side } = this.sideOf(id)!;
    const centre = g === 'eyeShape' ? this.centre(side) : this.baked(id);
    const at = this.dotPlace(id);
    if (!centre || !at) return null;
    const v0 = Object.fromEntries(sideFields(g).map((f) => [f.key, sideValue(dna, g, side, f.key)]));
    const dir = at.clone().sub(centre), r = dir.length();
    if (r > 1e-6) dir.multiplyScalar(1 / r);
    // (the face's left along x, and its forward along z, from the dots as baked)
    const out = Math.sign(centre.x - (p0.get('nose-tip')?.x ?? 0)) || (side === 'l' ? 1 : -1);
    const tip = p0.get('nose-tip'), ear = p0.get(`ear-top-${side}`);
    const front = tip && ear ? Math.sign(tip.z - ear.z) || 1 : 1;
    const how: SideGrab['how'] = g === 'eyeShape'
      ? (e.shiftKey ? 'scale' : e.altKey ? 'tilt' : CENTRES.includes(id) ? 'place' : id.startsWith('lid-') ? 'height' : 'width')
      : (e.shiftKey ? 'ear-size' : e.altKey ? 'ear-turn' : 'ear');
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(fwd, at);
    return {
      kind: 'side', x0: e.clientX, y0: e.clientY, ids: [id], dna, p0, plane, hit0: ray.intersectPlane(plane, new THREE.Vector3()) ?? at,
      side: { g, side, how, dot: id, v0, centre, dir, r, out, fwd: front },
    };
  }

  /** an eye's or an ear's dot dragged: its side's fields (the other side's too while symmetry is on) */
  private sideTo(g: Grab, e: PointerEvent, ray: THREE.Ray): void {
    const s = g.side!, v0 = s.v0;
    const hit = ray.intersectPlane(g.plane!, new THREE.Vector3());
    const d = hit ? hit.sub(g.hit0!) : new THREE.Vector3();
    // (an axis the view looks along takes nothing: from the side a drag up does not also push the ear out, from the
    // front none moves it forward)
    const n = g.plane!.normal;
    d.set(d.x * (1 - n.x * n.x), d.y * (1 - n.y * n.y), d.z * (1 - n.z * n.z));
    // (the face's millimetres: the bake's metres over the face's scale)
    const mm = (m: number) => (m * 1000) / this.editor.faceScale();
    const to: Record<string, number> = {};
    const scaled = (shown: typeof EYE_WIDTH_SHOWN, v: number, k: number) => shown.from(Math.min(shown.max, Math.max(shown.min, shown.to(v) * k)));
    switch (s.how) {
      case 'width': to.width = scaled(EYE_WIDTH_SHOWN, v0.width, Math.max(0.2, 1 + d.dot(s.dir) / Math.max(1e-4, s.r))); break;
      case 'height': to.height = scaled(EYE_HEIGHT_SHOWN, v0.height, Math.max(0.2, 1 + d.dot(s.dir) / Math.max(1e-4, s.r))); break;
      case 'place': to.up = v0.up + mm(d.y); to.apart = v0.apart + mm(d.x * s.out); break;
      case 'scale': {
        const k = Math.exp(-(e.clientY - g.y0) / 160);
        to.width = scaled(EYE_WIDTH_SHOWN, v0.width, k);
        to.height = scaled(EYE_HEIGHT_SHOWN, v0.height, k);
        break;
      }
      case 'tilt': {
        // the pointer's turn about the eye's centre on the screen, clockwise as it is seen
        const r = this.stage.canvas.getBoundingClientRect(), c = this.stage.toScreen(s.centre);
        const a0 = Math.atan2(g.y0 - r.top - c.y, g.x0 - r.left - c.x), a1 = Math.atan2(e.clientY - r.top - c.y, e.clientX - r.left - c.x);
        let da = ((a1 - a0) * 180) / Math.PI;
        da = ((da + 540) % 360) - 180;
        to.tilt = Math.max(-105, Math.min(105, v0.tilt + da));
        break;
      }
      case 'ear': {
        const outMm = mm(d.x * s.out), top = s.dot.startsWith('ear-top-');
        to.up = v0.up + mm(d.y) / EAR_MM.up;
        to.forward = v0.forward + mm(d.z * s.fwd) / EAR_MM.forward;
        if (top) to.outTop = v0.outTop + outMm / EAR_MM.outTop; else to.out = v0.out + outMm / EAR_MM.out;
        break;
      }
      case 'ear-size': to.size = v0.size - (e.clientY - g.y0) / 120; break;
      case 'ear-turn': to.turn = v0.turn + (e.clientX - g.x0) / 140; break;
    }
    this.editor.preview(withSides(g.dna, s.g, s.side, to, useHead.getState().symmetry));
    this.stage.invalidate();
  }

  move(e: PointerEvent, ray: THREE.Ray): void {
    const g = this.grab;
    if (!g) return;
    if (g.kind === 'blend') { this.blendTo(g, e); return; }
    if (g.kind === 'side') { this.sideTo(g, e, ray); return; }
    // where each landmark goes
    const out = new Map<string, THREE.Vector3>();
    if (g.kind === 'move') {
      const hit = ray.intersectPlane(g.plane!, new THREE.Vector3());
      if (!hit) return;
      const d = hit.sub(g.hit0!);
      for (const id of g.ids) out.set(id, g.p0.get(id)!.clone().add(d));
    } else if (g.kind === 'scale') {
      const s = Math.exp(-(e.clientY - g.y0) / 160);
      for (const id of g.ids) out.set(id, g.p0.get(id)!.clone().sub(g.centre!).multiplyScalar(s).add(g.centre!));
    } else {
      const q = new THREE.Quaternion().setFromAxisAngle(g.axis!, -(e.clientX - g.x0) / 140);
      for (const id of g.ids) out.set(id, g.p0.get(id)!.clone().sub(g.centre!).applyQuaternion(q).add(g.centre!));
    }
    // symmetry: a pair moved mirrored (averaged when both are in hand), the midline kept on it
    if (useHead.getState().symmetry) {
      const ids = [...out.keys()];
      const sym = new Map<string, THREE.Vector3>();
      for (const id of ids) {
        const t = this.twin(id), p = out.get(id)!;
        if (t === id) { sym.set(id, new THREE.Vector3(g.p0.get(id)!.x, p.y, p.z)); continue; }
        const q = out.get(t);
        sym.set(id, q ? p.clone().add(MIRROR(q)).multiplyScalar(0.5) : p.clone());
        if (!q) sym.set(t, MIRROR(p));
      }
      out.clear();
      sym.forEach((v, k) => out.set(k, v));
    }
    // the offsets: (where it goes − where it would be unsculpted) / the face's scale
    const k = this.editor.faceScale();
    const sculpt: Record<string, Vec3> = { ...g.dna.face.sculpt };
    out.forEach((p, id) => {
      const u = this.unsculpted(id);
      if (!u) return;
      const o = p.clone().sub(u).multiplyScalar(1 / k);
      const c = (x: number) => round(Math.max(-0.03, Math.min(0.03, x)));
      const v: Vec3 = [c(o.x), c(o.y), c(o.z)];
      if (Math.abs(v[0]) + Math.abs(v[1]) + Math.abs(v[2]) < 2e-6) delete sculpt[id]; else sculpt[id] = v;
      const i = this.at.get(id);
      if (i !== undefined) this.dots.set(i, p);
    });
    this.editor.preview({ ...g.dna, face: { ...g.dna.face, sculpt } });
    this.stage.invalidate();
  }

  /** Blend: the drag's reach toward each slot (from the press, along the line to the slot) adds that preset */
  private blendTo(g: Grab, e: PointerEvent): void {
    const slots = useHead.getState().slots, r = this.stage.canvas.getBoundingClientRect();
    const px = g.x0 - r.left, py = g.y0 - r.top, dx = e.clientX - g.x0, dy = e.clientY - g.y0;
    const w = slots.map((s, i) => {
      if (!s) return 0;
      const ux = SLOT_AT[i][0] * r.width - px, uy = SLOT_AT[i][1] * r.height - py, len = Math.max(80, Math.hypot(ux, uy));
      return Math.max(0, Math.min(1, g.w0![i] + (dx * ux + dy * uy) / (len * len * 0.6)));
    });
    const region = g.region!, list0 = g.dna.face.regionBlends[region] ?? [];
    const others = list0.filter((x) => !slots.includes(x.presetId));
    const room = Math.max(0, 1 - others.reduce((a, x) => a + x.weight, 0)), sum = w.reduce((a, x) => a + x, 0);
    const f = sum > room ? room / sum : 1;
    const list = [...others, ...slots.map((s, i) => ({ presetId: s, weight: round(w[i] * f) })).filter((x) => x.presetId && x.weight > 1e-3)];
    const regionBlends = { ...g.dna.face.regionBlends };
    if (list.length) regionBlends[region] = list; else delete regionBlends[region];
    this.editor.preview({ ...g.dna, face: { ...g.dna.face, regionBlends } });
  }

  up(): void {
    const g = this.grab;
    this.grab = null;
    useHead.setState({ dragging: false });
    if (!g) return;
    const now = this.editor.dnaNow();
    if (!now || now === g.dna) { this.markDots(); return; }
    /** an ear's move names the fields it changed (its height, its forward, its outwardness), not all it could */
    const moved = (s: SideGrab) => sideFields(s.g).filter((f) => sideValue(now, s.g, s.side, f.key) !== sideValue(g.dna, s.g, s.side, f.key))
      .map((f) => f.label.toLowerCase()).join(', ') || 'move';
    const sideLabel = (s: SideGrab) => `${s.g === 'eyeShape' ? 'Eye' : 'Ear'} (${s.side === 'l' ? 'left' : 'right'}): ${
      { width: 'width', height: 'height', place: 'place', scale: 'size', tilt: 'angle', ear: moved(s), 'ear-size': 'size', 'ear-turn': 'turn' }[s.how]}`;
    const label = g.kind === 'blend' ? `Blend the ${REGION_TITLES[g.region!].toLowerCase()}`
      : g.kind === 'side' ? sideLabel(g.side!)
      : this.tool === 'sculpt' ? `Sculpt ${g.ids[0]}`
        : `${g.kind === 'move' ? 'Move' : g.kind === 'scale' ? 'Scale' : 'Turn'} ${useHead.getState().feature ?? 'the feature'}`;
    void this.editor.commit(label, now).then(() => this.markDots());
  }
}
