// The part editor (Kobina, 29 Nov 2026: "can you make me tools to edit the part myself. like we have in clay where I
// can select a part and reshape them. 3 directional nodes (with axis locking like in blender), and paths where
// applicable ... and customisation tools"; then, of where: "option 1 [Clay's Model editor] but pieces are edited on
// the body, posable etc. Also add some more blender tools (like filling 2 edges with F)"; "Uniform first, then all";
// "Carry to the other"). Clay's Model editor lent a garment's copy (src/editor/model/hosted.ts): its toolbox, its
// gizmo, its keys (the editor's own, with Blender's tools on keys of their own; Blender's a click away at the top), undo and Save, and these tabs: Garment (which garment,
// men's or women's, the pose, Save and try on), Paths (a piece's outline and the cloth's openings selected, a piece
// mirrored to its other side, laid on the cloth) and Reference (the Blender model's renders).
import { useEffect, useState } from 'react';
import * as THREE from 'three';
import { create } from 'zustand';
import { isDirty, meshOf, topoOf, useModel, withObj, type Doc, type Obj, type P3 } from '../../model/doc';
import { openHosted, type AddedPiece, type LineDrop, type ModelHost } from '../../model/hosted';
import type { Session } from '../../model/session';
import type { ModelStage, Placer } from '../../model/stage';
import type { Studio } from '../../model/studio';
import { Panel } from '../../ui/panel/Panel';
import { button, buttons, custom, group, note, row, select, toggle, type Items } from '../../ui/panel/items';
import type { CarMesh } from '../../carMesh';
import { withHand, type Hand, type HandLook, type HandLooks } from '../../../human/wardrobe/bespoke/hand';
import { dome, turnedUv, type Copy } from '../../../human/wardrobe/bespoke/copy';
import type { RecipePart } from '../../../human/wardrobe/bespoke/recipe';
import { STITCH_TYPES } from '../../../human/wardrobe/bespoke/look';
import { FabricColours, FabricPicker } from '../wardrobe/FabricPicker';
import { fabricIndex, fabricIndexNow, keyOfRecipe, paletteOf, recipeOfKey, tileOf } from '../../../human/wardrobe/look/fabrics';
import { FABRICS_URL } from '../../../human/wardrobe/look/detail';
import { colourUniforms, patchColours, setPalette } from '../../../human/wardrobe/look/recolour';
import { BodyPose, loadBody, REST, type BodyFile } from './body';
import { carryTo } from './carry';
import { arraysOf, buttonKey, changesOf, freeStitchKey, garmentOf, handOf, MAIN_KEY, metaOf, shortName, STITCH_CODE, stitchObj, type Garment, type PartMeta } from './garment';

type RGB = [number, number, number];
/** a recipe's look as the garments list gives it: its fabric, its colours, the copy's looks by kind */
export interface RecipeLook { fabric: string | null; pattern: string | null; fabricScale: number | null; fabricColours: RGB[] | null; tints: Record<string, RGB> | null; looks: RecipePart[] }
/** a garment the editor opens: a recipe with a copy */
export interface Listed { id: string; name: string; line: string; file: string; uniform: string | null; look?: RecipeLook }
type Sex = 'men' | 'women';
const other = (s: Sex): Sex => (s === 'men' ? 'women' : 'men');
/** a copy's style (police-shirt-gd of police-shirt-gd.men) */
const styleOf = (file: string) => file.replace(/\.(men|women)$/, '');

interface PartState {
  list: Listed[];
  style: string; sex: Sex;
  /** the pose shown (-1: as cut, the copy's own frame) */
  pose: number; poses: string[];
  body: boolean; carry: boolean;
  lines: string[];
  job: { state: string; rows: { id: string; ok: boolean; line: string }[]; log: string[]; ms: number } | null;
}
export const usePart = create<PartState>(() => ({ list: [], style: '', sex: 'men', pose: -1, poses: [], body: true, carry: true, lines: [], job: null }));
const say = (x: string) => { usePart.setState((s) => ({ lines: [x, ...s.lines].slice(0, 12) })); useModel.getState().say(x); };

const getJson = async <T,>(url: string): Promise<T> => { const r = await fetch(url, { cache: 'no-store' }); if (!r.ok) throw new Error(`${r.status} ${await r.text()}`); return r.json() as Promise<T>; };
const postJson = async <T,>(url: string, body: unknown): Promise<T> => {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok && r.status !== 202) throw new Error(`${r.status} ${await r.text()}`);
  return r.json() as Promise<T>;
};
const copyOf = (file: string) => getJson<{ copy: Copy; hand: Hand | null }>(`/__partedit?what=copy&file=${encodeURIComponent(file)}`);

const bodies = new Map<Sex, Promise<BodyFile>>();
const bodyOf = (sex: Sex) => { let b = bodies.get(sex); if (!b) { b = loadBody(sex); bodies.set(sex, b); b.catch(() => bodies.delete(sex)); } return b; };

// ---- where the pieces are drawn: on the body, in the pose chosen

class GarmentPlacer implements Placer {
  readonly moved = new THREE.Matrix4();
  pose = -1;
  body: BodyPose | null = null;
  doc: Doc | null = null;
  private turns = '';
  begin(doc: Doc): void {
    this.doc = doc;
    // (a fabric turned or moved: its UVs are the pieces' own, so the pieces are placed again)
    const t = JSON.stringify(turnsOf(metaOf(doc).looks));
    if (t !== this.turns) { const was = this.turns; this.turns = t; if (was) kit?.stage.replaceAll(); }
  }
  /** an object's UVs in metres (the copy's), its fabric turned and moved as its look says */
  private uvOf(o: Obj, m: CarMesh): Float32Array | null {
    const box = o.uvBox;
    if (!m.uv || !box) return null;
    const n = m.uv.length / 2, out = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { out[i * 2] = box[0] + (m.uv[i * 2] / 65535) * (box[2] - box[0]); out[i * 2 + 1] = box[1] + (m.uv[i * 2 + 1] / 65535) * (box[3] - box[1]); }
    const d = drawnOf(o.key, this.doc);
    if (d && (d.rotate || d.offset)) out.set(turnedUv(Array.from(out), d.rotate ?? 0, d.offset));
    return out;
  }
  material(o: Obj, c: number): THREE.Material | null {
    if (c !== 0) return null;
    const d = drawnOf(o.key, this.doc);
    return d ? materialOf(d) : null;
  }
  place(o: Obj, m: CarMesh): { pos: Float32Array; uv: Float32Array | null } {
    const B = this.body, uv = this.uvOf(o, m);
    if (this.pose < 0 || !B) return { pos: m.pos, uv };
    const P = m.pos, N = m.nrm, out = new Float32Array(P.length), near = { v: [] as number[], w: [] as number[] }, seen = new Map<string, number>();
    // (which way the piece's faces are wound, so its normals face out from the body)
    let f = 0;
    const n = [0, 0, 0];
    for (let v = 0; v < P.length / 3; v += 5) { n[0] = N[v * 3] / 127; n[1] = N[v * 3 + 1] / 127; n[2] = N[v * 3 + 2] / 127; f += B.facing(P[v * 3], P[v * 3 + 1], P[v * 3 + 2], n); }
    const sg = f < 0 ? -1 / 127 : 1 / 127;
    for (let v = 0; v < P.length / 3; v++) {
      const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2], k = `${x},${y},${z}`, was = seen.get(k);
      if (was !== undefined) { out[v * 3] = out[was * 3]; out[v * 3 + 1] = out[was * 3 + 1]; out[v * 3 + 2] = out[was * 3 + 2]; continue; }
      seen.set(k, v);
      n[0] = N[v * 3] * sg; n[1] = N[v * 3 + 1] * sg; n[2] = N[v * 3 + 2] * sg;
      B.carry(this.pose, x, y, z, B.nearest(x, y, z, near, n), out, v * 3);
    }
    return { pos: out, uv };
  }
  frame(o: Obj, out: THREE.Matrix4, near?: THREE.Vector3): THREE.Matrix4 {
    if (this.pose < 0 || !this.body) return out.identity();
    let p = near;
    if (!p) { const m = meshOf(o); p = m.pos.length ? new THREE.Vector3(m.pos[0], m.pos[1], m.pos[2]) : new THREE.Vector3(); }
    return this.body.frameAt(this.pose, p, out);
  }
  instances(): null { return null; }
}

// ---- the looks as drawn (the Fabric tab's, in the Materials view): each piece in its fabric at its real size, in its
// colour, on its UVs (the copy's, in metres), as the pack will make it (tools/human/bespoke/lib.mjs lookOf, copy.ts
// copyLevel): the garment's cloth in the garment's look; a piece of a kind with a look (a zip's tape, a flag, a belt's
// webbing) in that kind's, a fabric of its own or the garment's; a piece with a look of its own (a fabric or a colour)
// in that; the buttons, the buckle and a zip's metal as the editor draws them

/** a look as drawn: its fabric (a source, `polyhaven:…`), pattern, scale, colours, its colour, its fabric's turn and move */
interface Drawn { fabric?: string; pattern?: string; fabricScale?: number; fabricColours?: RGB[]; tint?: RGB; rotate?: number; offset?: [number, number] }
const listedNow = (): Listed | undefined => { const s = usePart.getState(); return s.list.find((l) => l.file === `${s.style}.${s.sex}`); };
/** look `l`'s fields over `a`, each as it is set (hand.ts fieldsOf) */
const over = (a: Drawn, l: Partial<HandLook> | RecipePart | undefined): Drawn => {
  if (!l) return a;
  const o: Drawn = { ...a };
  if (l.fabric !== undefined) o.fabric = (l.fabric as string) || undefined;
  if (l.pattern !== undefined) o.pattern = (l.pattern as string) || undefined;
  if (l.fabricScale !== undefined) o.fabricScale = l.fabricScale as number;
  if (l.fabricColours) o.fabricColours = l.fabricColours as RGB[];
  if (l.tint) o.tint = l.tint as RGB;
  return o;
};
/** a kind's or a piece's look (`own`) on the look under it: its fabric where it has one (with that fabric's scale and
 *  colours), else the one under it; its colour, else (a fabric in its own colours: none) the one under it's */
const on = (own: Drawn, under: Drawn): Drawn => {
  const f = own.fabric ? { fabric: own.fabric, pattern: own.pattern, fabricScale: own.fabricScale, fabricColours: own.fabricColours } : { fabric: under.fabric, pattern: under.pattern, fabricScale: under.fabricScale, fabricColours: under.fabricColours };
  return { ...f, tint: own.tint ?? (own.fabric && own.pattern === 'fabric' ? undefined : under.tint) };
};
/** the garment's look: the recipe's, the hand's over it (a fabric in its own colours drawn as it is: the pack's main
 *  colour white under it, lib.mjs lookOf) */
function garmentLook(L: HandLooks): Drawn {
  const r = listedNow()?.look, base: Drawn = r ? { fabric: r.fabric ?? undefined, pattern: r.pattern ?? undefined, fabricScale: r.fabricScale ?? undefined, fabricColours: r.fabricColours ?? undefined, tint: r.tints?.main } : {};
  const d = over(base, L.garment);
  return d.fabric && d.pattern === 'fabric' ? { ...d, tint: undefined } : d;
}
/** a kind's look (the recipe's copy looks', the hand's over it), null where it has none */
function kindLook(L: HandLooks, kind: string): Drawn | null {
  const r = listedNow()?.look?.looks.find((p) => p.kind === kind), h = L.kinds?.[kind];
  return r || h ? over(over({}, r), h) : null;
}
/** object `key`'s look as drawn, null where the editor's own is (a button, the buckle, a zip's metal, a line) */
function drawnOf(key: string, doc: Doc | null): Drawn | null {
  if (!g) return null;
  const L = metaOf(doc).looks ?? {}, s = g.src.get(key), G = garmentLook(L);
  if (metaOf(doc).stitches?.[key]) return null;
  if (!s || s.kind === 'main') return { ...G, rotate: L.garment?.rotate, offset: L.garment?.offset };
  if (s.kind !== 'part' || s.p.role === 'hardware' || s.p.role === 'teeth') return null;
  const K = s.p.role === 'part' ? null : kindLook(L, s.p.role), base = K ? on(K, G) : G, mine = L.pieces?.[s.name];
  const own = mine && (mine.fabric || mine.tint) ? on(over({}, mine), base) : base;
  return { ...own, rotate: mine?.rotate, offset: mine?.offset };
}
/** the fabrics' turns and moves (what places the pieces again) */
const turnsOf = (L: HandLooks | undefined) => [L?.garment?.rotate, L?.garment?.offset, Object.entries(L?.pieces ?? {}).map(([k, l]) => [k, l.rotate, l.offset])];

/** the library entry of a fabric (a source) as drawn, in its own colours or not */
const entryOf = (fabric: string, colour: boolean) => fabricIndexNow()?.find((f) => f.source === fabric && f.colour === colour) ?? null;
const mats = new Map<string, THREE.MeshStandardMaterial>();
const loader = new THREE.TextureLoader();
const fabricUrl = (name: string, map: string) => new URL(`${name}/${map}.jpg`, new URL(FABRICS_URL, location.href)).href;
/** a look's material: its fabric's colour and relief maps at its tile's size (each corner's UV in metres), its colour */
function materialOf(d: Drawn): THREE.Material {
  const f = d.fabric ? entryOf(d.fabric, d.pattern === 'fabric') : null;
  const tile = f ? tileOf({ name: f.name, tileM: f.tileM, scale: d.fabricScale }) : null;
  const tint: RGB = d.tint ?? (f?.colour ? [1, 1, 1] : [0.55, 0.55, 0.55]);
  const k = JSON.stringify([f?.name ?? null, tile, tint, f?.colour ? d.fabricColours ?? null : null]);
  let m = mats.get(k);
  if (m) return m;
  m = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(tint[0], tint[1], tint[2], THREE.SRGBColorSpace), roughness: 0.88, metalness: 0, side: THREE.DoubleSide });
  if (f && tile) {
    const tex = (map: string, srgb: boolean) => {
      const t = loader.load(fabricUrl(f.name, map), () => kit?.studio.redraw());
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(1 / tile[0], 1 / tile[1]);
      t.anisotropy = 8;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };
    m.map = tex('diff', true);
    m.normalMap = tex('nor', false);
    m.normalScale.set(0.6, 0.6);
    if (f.colour && d.fabricColours?.length) { const u = colourUniforms(); setPalette(u, paletteOf(f.name), d.fabricColours); patchColours(m, u); }
  }
  mats.set(k, m);
  return m;
}

// ---- the garment in hand

let g: Garment | null = null;
/** the other line's copy and hand edits as they were before this opening's first carry, and whether it was saved:
 *  each save writes all the changes since the editor opened over the hand edits it opened with (and carries them onto
 *  the other's as they were), so a piece saved twice is neither measured from the wrong cloth nor carried twice */
let other0: { file: string; copy: Copy; hand: Hand | null } | null = null, saved = false;
let kit: { studio: Studio; stage: ModelStage; session: Session } | null = null;
let bodyMesh: THREE.Mesh | null = null;
const placer = new GarmentPlacer();

/** the body drawn under the garment, in the pose chosen */
function drawBody(f: BodyFile | null): void {
  if (!kit) return;
  if (!bodyMesh && f) {
    const geo = new THREE.BufferGeometry();
    geo.setIndex(new THREE.BufferAttribute(f.tri, 1));
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(f.rest.length), 3));
    bodyMesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x8a5a3c, roughness: 0.75, metalness: 0 }));
    bodyMesh.name = 'partedit-body';
    kit.studio.scene.add(bodyMesh);
  }
  if (!bodyMesh || !f) return;
  const s = usePart.getState(), a = bodyMesh.geometry.getAttribute('position') as THREE.BufferAttribute;
  (a.array as Float32Array).set(s.pose < 0 ? f.rest : f.posed[s.pose]);
  a.needsUpdate = true;
  bodyMesh.geometry.computeVertexNormals();
  bodyMesh.geometry.computeBoundingSphere();
  bodyMesh.visible = s.body;
  kit.studio.redraw();
}

/** the human under the garment shown or hidden (Kobina, 30 Nov 2026: "I should be able to hide the human"): from the
 *  Garment tab, the Objects list's Human row, or the right-click menu's Objects */
function setBody(on: boolean): void {
  usePart.setState({ body: on });
  if (bodyMesh) { bodyMesh.visible = on; kit?.studio.redraw(); }
}

/** the pose shown changed: the body, and every piece placed again */
export async function setPose(pose: number): Promise<void> {
  usePart.setState({ pose });
  const f = await bodyOf(usePart.getState().sex);
  placer.pose = pose;
  drawBody(f);
  if (kit) { kit.stage.replaceAll(); kit.session.apply(); }
}

function hostOf(style: string, sex: Sex): ModelHost {
  const file = `${style}.${sex}`;
  const listed = usePart.getState().list.find((l) => l.file === file);
  return {
    title: listed?.name ?? file, file,
    saveHint: 'the hand edits are written beside the copy (tools/human/bespoke/copies/hand), and carried to the other line where Carry is on',
    async load() {
      const [{ copy, hand }, f] = await Promise.all([copyOf(file), bodyOf(sex)]);
      g = garmentOf(file, sex, withHand(copy, hand), hand);
      other0 = null; saved = false;
      placer.body = new BodyPose(f);
      usePart.setState({ poses: f.poses });
      // (the fabrics' library, for the pieces drawn in their fabrics: drawn again when it is in)
      if (!fabricIndexNow()) void fabricIndex().then(() => kit?.session.apply());
      return g.doc;
    },
    lineDrops: [stitchDrop],
    models: {
      // (another garment's copy: its cloth and its pieces, as it is with its hand edits, each a piece of this one's)
      async list() {
        const seen = new Set<string>();
        return usePart.getState().list.filter((l) => l.file !== file && !seen.has(l.file) && !!seen.add(l.file)).map((l) => ({ id: l.file, label: l.name, detail: `the ${l.line}'s copy: its cloth and its pieces` }));
      },
      async load(id) { const { copy, hand } = await copyOf(id); return { name: usePart.getState().list.find((l) => l.file === id)?.name ?? id, pieces: piecesOfCopy(withHand(copy, hand)) }; },
    },
    async save(doc) { return saveGarment(doc); },
    placer,
    scenery: [{
      id: 'body', label: 'Human', detail: 'the body the garment is fitted on, shown here only (it is not saved)',
      shown: () => usePart.getState().body, show: setBody,
      subscribe: (fn) => usePart.subscribe((s, p) => { if (s.body !== p.body) fn(); }),
    }],
    mount(k) {
      kit = k;
      // (the editor's own keys, Clay's (Kobina, 30 Nov 2026: "the default keymap should be Clay"); Blender's a click away
      // at the top)
      useModel.getState().setTk({ keys: 'clay', tool: 'select', pick: 'object' });
      // (the garment framed when it opens, whatever the view was left at)
      void bodyOf(sex).then((f) => { placer.pose = usePart.getState().pose; drawBody(f); k.stage.replaceAll(); k.session.apply(); requestAnimationFrame(() => k.session.onFrame?.()); });
      return () => {
        if (bodyMesh) { k.studio.scene.remove(bodyMesh); bodyMesh.geometry.dispose(); (bodyMesh.material as THREE.Material).dispose(); bodyMesh = null; }
        kit = null;
      };
    },
    tabs: {
      garment: { title: 'Garment', icon: 'model.objects', render: () => <GarmentTab /> },
      fabric: { title: 'Fabric', icon: 'model.paint', render: () => <FabricTab /> },
      stitches: { title: 'Stitches', icon: 'model.spline', render: () => <StitchesTab /> },
      paths: { title: 'Paths', icon: 'model.vsel', render: () => <PathsTab /> },
      refs: { title: 'Reference', icon: 'model.window', render: () => <RefsTab /> },
    },
    zones: { garment: 'lb', fabric: 'rb', stitches: 'rb', paths: 'rb', refs: 'rb' },
    frame: () => { const b = new THREE.Box3(); if (!g) return null; const p = g.copy.levels[0].main.pos; for (let i = 0; i < p.length; i += 3) b.expandByPoint(new THREE.Vector3(p[i], p[i + 1], p[i + 2])); return b; },
    floor: 0,
    closed() { g = null; },
  };
}

/** the document written as the copy's hand edits, and carried to the other line */
async function saveGarment(doc: Doc): Promise<string> {
  if (!g) throw new Error('no garment open');
  const c = changesOf(g, doc);
  if (!c.said.length && !saved) return 'Nothing changed since it opened';
  const hand = handOf(g.file, g.hand0, c);
  await postJson('/__partedit?what=save', { hand });
  saved = true;
  const lines = [c.said.length ? `Saved ${g.file}: ${c.said.slice(0, 6).join(', ')}${c.said.length > 6 ? ` and ${c.said.length - 6} more` : ''}` : `Saved ${g.file}: as it opened`];
  if (usePart.getState().carry) {
    const os = other(g.sex), ofile = `${styleOf(g.file)}.${os}`;
    try {
      const [o0, here, there] = await Promise.all([other0?.file === ofile ? other0 : copyOf(ofile).then((x) => ({ file: ofile, ...x })), bodyOf(g.sex), bodyOf(os)]);
      other0 = o0;
      const r = carryTo(c, here, { file: ofile, copy: withHand(o0.copy, o0.hand), hand0: o0.hand, body: there });
      await postJson('/__partedit?what=save', { hand: r.hand });
      lines.push(`carried to the ${os}'s (${r.said.length} change${r.said.length === 1 ? '' : 's'})${r.missed.length ? `; not on theirs: ${r.missed.map(shortName).join(', ')}` : ''}`);
    } catch (e) { lines.push(`not carried to the ${os}'s: ${(e as Error).message}`); }
  }
  // (what opens next is what is saved; the garment kept as it opened, each save measured from there)
  for (const l of lines) usePart.setState((s) => ({ lines: [l, ...s.lines].slice(0, 12) }));
  return lines.join(' · ');
}

/** the garment's recipes (both lines where Carry is on) packed, under the shared lock */
/** a pack's line for a garment made (its QA failed, packed all the same: --force-with-report), not one left unmade */
const made = (line: string) => / made in \d+ ms/.test(line);

async function tryOn(): Promise<void> {
  const s = usePart.getState();
  const files = s.carry ? [`${s.style}.men`, `${s.style}.women`] : [`${s.style}.${s.sex}`];
  const ids = s.list.filter((l) => files.includes(l.file)).map((l) => l.id);
  if (!ids.length) { say('No recipe wears this copy'); return; }
  try {
    const job = await postJson<PartState['job']>('/__partedit?what=pack', { ids });
    usePart.setState({ job });
    say(`Packing ${ids.join(', ')} (one at a time, under the GPU lock)`);
    const poll = async () => {
      const j = await getJson<NonNullable<PartState['job']>>('/__partedit?what=job').catch(() => null);
      if (!j) return;
      usePart.setState({ job: j });
      if (j.state === 'packing' || j.state === 'waiting') setTimeout(() => void poll(), 2000);
      else say(`Packed in ${Math.round(j.ms / 1000)} s: ${j.rows.map((r) => `${r.id} ${r.ok ? 'ok' : made(r.line) ? 'packed, its QA not passed (its qa-report.json says why)' : 'NOT PACKED'}`).join(', ')}. Wear it from the Uniforms tab to see it on the body`);
    };
    setTimeout(() => void poll(), 1500);
  } catch (e) { say(`Not packed: ${(e as Error).message}`); }
}

/** another garment or line opened (asked first where this one has changes) */
function switchTo(style: string, sex: Sex): void {
  if (isDirty(useModel.getState()) && !window.confirm('This garment has changes that are not saved. Leave them?')) return;
  usePart.setState({ style, sex });
  openHosted(hostOf(style, sex));
}

// ---- the tabs

function GarmentTab() {
  const s = usePart(), dirty = useModel((m) => isDirty(m)), keys = useModel((m) => m.tk.keys);
  const styles = [...new Set(s.list.map((l) => styleOf(l.file)))];
  const items: Items = [
    group('Garment', [
      select('Garment', s.style, styles.map((st) => ({ value: st, label: s.list.find((l) => styleOf(l.file) === st && l.line === 'men')?.name ?? st })), (v) => switchTo(v, s.sex), { hint: 'The copy to edit: each police shirt and trousers style' }),
      custom('pe-sex', () => (
        <div className="fmod-tools veh-path-pick" role="radiogroup" aria-label="Line">
          {(['men', 'women'] as const).map((x) => <button key={x} type="button" role="radio" aria-checked={s.sex === x} className={s.sex === x ? 'on' : ''} onClick={() => s.sex !== x && switchTo(s.style, x)}>{x === 'men' ? "Men's" : "Women's"}</button>)}
        </div>
      )),
      select('Pose', String(s.pose), [{ value: '-1', label: `${REST[0].toUpperCase()}${REST.slice(1)} (what is saved)` }, ...s.poses.map((p, i) => ({ value: String(i), label: p[0].toUpperCase() + p.slice(1) }))], (v) => void setPose(Number(v)), { hint: 'The body and the pieces on it in a pose: edits are made in the pose and saved as cut' }),
      toggle('The human', s.body, setBody, { hint: 'The body the garment is fitted on (also the Objects list\'s Human row, and the right-click menu\'s Objects)' }),
      toggle('Carry to the other line', s.carry, (v) => usePart.setState({ carry: v }), { hint: "A save carries what changed to the other line's copy (the women's from the men's), which can still be fixed on its own" }),
    ], { tone: 'plain', key: 'pe-g' }),
    group('Save', [
      buttons(
        button(dirty ? 'Save' : 'Saved', () => { void import('../../model/hosted').then((h) => h.saveHosted()); }, { title: 'The hand edits written (Ctrl+S)' }),
        button('Save and try on', () => { void (async () => { const { saveHosted } = await import('../../model/hosted'); if (!isDirty(useModel.getState()) || await saveHosted()) await tryOn(); })(); }, { title: 'Saved, then packed (both lines where Carry is on): its QA and the garment in the Wardrobe' }),
      ),
      s.job && row('Packing', `${s.job.state}${s.job.state === 'packing' ? ` (${Math.round(s.job.ms / 1000)} s)` : ''}`),
      ...(s.job?.rows ?? []).map((r, i) => note(`${r.ok ? '✓' : made(r.line) ? '! QA' : '✗'} ${r.line}`, { inline: true, key: `pe-r${i}` })),
      ...s.lines.slice(0, 6).map((l, i) => note(l, { inline: true, key: `pe-l${i}` })),
      buttons(button('Put back the export', () => void forget(), { title: "The hand edits of this line taken away (kept in .cache/partedit): the copy as exported" })),
    ], { tone: 'plain', key: 'pe-s' }),
    group('Keys', [
      keys === 'blender'
        ? note('Blender\'s: G R S move, turn, stretch (then X Y Z, twice for its own axes, Shift+axis a plane; type a number). O proportional, Alt+S fatten, E extrude, F fill two edges or a ring, M merge, L linked, Ctrl+M mirror, H hide. 1 2 3 vertices, edges, faces. ? lists every key.', { inline: true, key: 'pe-kb' })
        : note('Clay\'s: M R S the Move, Turn, Stretch gizmos; M R S again with the pointer (then X Y Z, a number). Stretch pulls one side; with Alt, from the middle. D Distort, D again Skew (or right-click › Transform): a box round the selection, its corners and faces dragged, Alt about the middle, Shift one way. Hold Alt in Move or Turn: vertices and edges to click or box; 1–5 what a click takes, Alt+1–3 what an Alt-click takes. V Select (1–5 its picks), A vertices and edges (1 2 3 Both, Vertices, Edges). Alt+E extrude, Alt+F fill, Alt+M merge, Alt+S fatten, Shift+O proportional, Ctrl+L linked, Ctrl+M mirror, Alt+H hide. Ctrl+G group, Ctrl+U ungroup, Ctrl+Alt+G sit on the layer below (again, let go), Ctrl+Shift+G the selection an object of its own. ? lists every key.', { inline: true, key: 'pe-kc' }),
    ], { tone: 'plain', key: 'pe-k', open: false }),
  ];
  return <Panel body items={items} />;
}

async function forget(): Promise<void> {
  const s = usePart.getState(), file = `${s.style}.${s.sex}`;
  if (!window.confirm(`Take away the hand edits of ${file}? The copy goes back to the export (the edits are kept in .cache/partedit).`)) return;
  try { await postJson('/__partedit?what=forget', { file }); say(`${file}: the hand edits taken away`); openHosted(hostOf(s.style, s.sex)); } catch (e) { say(`Not taken away: ${(e as Error).message}`); }
}

// ---- Add a model: another garment's copy

/** a copy's editor level as pieces to add: its cloth, its pieces, its buttons (domes) */
function piecesOfCopy(c: Copy): AddedPiece[] {
  const L = c.levels[0], out: AddedPiece[] = [];
  const add = (name: string, pos: ArrayLike<number>, tri: ArrayLike<number>, uv: ArrayLike<number> | null, look: string) => { const a = arraysOf(pos, tri, uv, look); out.push({ name, base: a.base, mats: [look], uvBox: a.uvBox }); };
  add(c.kind === 'shirt' ? 'Shirt' : 'Trousers', L.main.pos, L.main.tri, L.main.uv, 'op_panel_4c5b78_r85_w0');
  for (const p of L.parts) add(shortName(p.name), p.pos, p.tri, p.uv, p.role === 'hardware' ? 'op_metal_b4b4b8_r30_m100' : 'op_panel_6f84a8_r85_w0');
  for (const b of L.buttons) { const d = dome(b, 20); add(shortName(buttonKey(b.name)), d.pos, d.tri, d.uv, b.metal ? 'op_metal_c9a94a_r30_m100' : 'op_panel_18181a_r50_w0'); }
  return out;
}

// ---- undo steps of a drag: a field changed again within a moment, the same step

let lastStep: { label: string; t: number } | null = null;
function commitMerged(label: string, next: Doc): void {
  const s = useModel.getState(), t = performance.now();
  if (lastStep && lastStep.label === label && t - lastStep.t < 900 && s.past[s.past.length - 1]?.label === label) useModel.setState({ doc: next, status: label });
  else s.commit(label, next);
  lastStep = { label, t };
}
const metaSet = (doc: Doc, m: PartMeta): Doc => { const meta = Object.fromEntries(Object.entries(m).filter(([, v]) => v !== undefined && (typeof v !== 'object' || Object.keys(v as object).length))); return { ...doc, meta: Object.keys(meta).length ? meta : undefined }; };

// ---- Fabric: the garment's, a kind of piece's, a piece's own: its fabric (the free ones), its colours, its colour,
// its size, its turn and move (Kobina, 3 Dec 2026: "cloth fabric+texture editing")

const KIND_WORD: Record<string, string> = { zip: 'The zips\' tape', flag: 'The flags', merrow: 'The flags\' merrowed edges', belt: 'The belt\'s webbing', sock: 'The socks', patch: 'The patches', pocket: 'The pockets' };
const cssOf = (c: RGB) => `#${c.map((x) => Math.round(Math.max(0, Math.min(1, x)) * 255).toString(16).padStart(2, '0')).join('')}`;
const rgbOf = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as RGB;

/** look `target` ('garment', 'kind:<kind>', 'piece:<name>') changed by `patch` (null: put back as made) */
function setLook(target: string, patch: Partial<HandLook> | null, label: string): void {
  const s = useModel.getState(), doc = s.doc;
  if (!doc) return;
  const M = metaOf(doc), L: HandLooks = { ...(M.looks ?? {}) };
  const clean = (l: HandLook): HandLook | undefined => { const o = Object.fromEntries(Object.entries(l).filter(([, v]) => v !== undefined)) as HandLook; return Object.keys(o).length ? o : undefined; };
  const next = (was: HandLook | undefined) => (patch ? clean({ ...(was ?? {}), ...patch }) : undefined);
  if (target === 'garment') { const v = next(L.garment); if (v) L.garment = v; else delete L.garment; }
  else {
    const field = target.startsWith('kind:') ? 'kinds' : 'pieces', name = target.slice(target.indexOf(':') + 1), map = { ...(L[field] ?? {}) }, v = next(map[name]);
    if (v) map[name] = v; else delete map[name];
    if (Object.keys(map).length) L[field] = map; else delete L[field];
  }
  commitMerged(label, metaSet(doc, { ...M, looks: L }));
  if (s.tk.view !== 'finish') s.setTk({ view: 'finish' });
}

function FabricTab() {
  const doc = useModel((m) => m.doc), active = useModel((m) => m.active);
  const [target, setTarget] = useState('garment');
  const [, setIn] = useState(0);
  useEffect(() => { if (!fabricIndexNow()) void fabricIndex().then(() => setIn((n) => n + 1)); }, []);
  if (!doc || !g) return <Panel body items={[note('No garment open.', { inline: true })]} />;
  const L = metaOf(doc).looks ?? {}, s = active ? g.src.get(active) : undefined;
  const roles = g.copy.levels[0].parts.map((p) => p.role);
  const kinds = [...new Set([...(listedNow()?.look?.looks.map((p) => p.kind) ?? []), ...roles, ...Object.keys(L.kinds ?? {})])].filter((k) => !['part', 'hardware', 'teeth'].includes(k) && !k.startsWith('piece:'));
  const mine = s?.kind === 'part' && s.p.role !== 'hardware' && s.p.role !== 'teeth' ? s.name : null;
  const pieces = [...new Set([...(mine ? [mine] : []), ...Object.keys(L.pieces ?? {})])];
  const opts = [{ value: 'garment', label: 'The garment (its cloth)' }, ...kinds.map((k) => ({ value: `kind:${k}`, label: KIND_WORD[k] ?? `The ${k}s` })), ...pieces.map((n) => ({ value: `piece:${n}`, label: `${shortName(n)}${n === mine ? ' (selected)' : ''}` }))];
  const t = opts.some((o) => o.value === target) ? target : 'garment', isKind = t.startsWith('kind:'), name = t.slice(t.indexOf(':') + 1);
  const own: HandLook = t === 'garment' ? L.garment ?? {} : isKind ? L.kinds?.[name] ?? {} : L.pieces?.[name] ?? {};
  const G = garmentLook(L);
  const drawn: Drawn = t === 'garment' ? G : isKind ? on(kindLook(L, name) ?? {}, G) : drawnOf(name, doc) ?? G;
  const entry = drawn.fabric ? entryOf(drawn.fabric, drawn.pattern === 'fabric') : null;
  const key = keyOfRecipe({ fabric: drawn.fabric, pattern: drawn.pattern, fabricScale: drawn.fabricScale });
  const tint = drawn.tint ?? [1, 1, 1];
  const what = opts.find((o) => o.value === t)?.label ?? t;
  const set = (patch: Partial<HandLook> | null, label: string) => setLook(t, patch, `${what}: ${label}`);
  const pick = (k: string) => {
    if (!k) { set({ fabric: '', pattern: '', fabricScale: undefined, fabricColours: undefined }, t === 'garment' ? 'plain' : 'the garment\'s fabric'); return; }
    const r = recipeOfKey(k);
    if (!r.fabric) return;
    set({ fabric: r.fabric, pattern: r.pattern ?? '', fabricScale: r.fabricScale ?? 1, fabricColours: undefined }, `in ${k}`);
  };
  const scale = drawn.fabricScale ?? 1, rotate = own.rotate ?? 0, off = own.offset ?? [0, 0];
  const items: Items = [
    group('Fabric', [
      select('Of', t, opts, setTarget, { hint: 'Whose fabric: the garment\'s cloth (and every piece in it), every piece of a kind, or a piece of its own (select it in the view, or from the Objects list)' }),
      custom('pe-fab', () => <FabricPicker value={key} tint={cssOf(tint)} scale={1} free none={t === 'garment' ? 'Plain (no fabric)' : 'As the garment\'s'} onPick={pick} />),
      entry?.colour ? custom('pe-fabc', () => <FabricColours name={entry.name} value={drawn.fabricColours} onChange={(c) => set({ fabricColours: c }, 'its colours')} />) : null,
      t === 'garment' && entry?.colour ? null : custom('pe-tint', () => (
        <div className="pe-row">
          <label className="pe-lab" title={entry?.colour ? 'A colour over the fabric\'s own (none: as photographed)' : 'The cloth\'s colour'}>Colour</label>
          <input type="color" value={cssOf(tint)} onChange={(e) => set({ tint: rgbOf(e.target.value) }, 'its colour')} />
          {own.tint && <button type="button" className="chm-link" onClick={() => set({ tint: undefined }, 'its colour as made')}>As made</button>}
        </div>
      )),
      drawn.fabric ? custom('pe-scale', () => (
        <div className="pe-row">
          <label className="pe-lab" title="The weave's size: 1 as the library has it (its real size), 2 twice as large">Size</label>
          <input type="range" min={0.1} max={4} step={0.05} value={scale} onChange={(e) => set({ fabricScale: Number(e.target.value) }, 'its size')} />
          <input type="number" min={0.05} max={10} step={0.05} value={Number(scale.toFixed(2))} onChange={(e) => set({ fabricScale: Math.max(0.05, Number(e.target.value) || 1) }, 'its size')} />
        </div>
      )) : null,
      !isKind ? custom('pe-turn', () => (
        <div className="pe-row">
          <label className="pe-lab" title="The fabric turned round the piece's middle: its grain on the bias (45°), a stripe across (90°)">Turn</label>
          <input type="range" min={-180} max={180} step={1} value={rotate} onChange={(e) => set({ rotate: Number(e.target.value) || undefined }, 'its turn')} />
          <input type="number" min={-180} max={180} step={1} value={rotate} onChange={(e) => set({ rotate: Number(e.target.value) || undefined }, 'its turn')} />°
        </div>
      )) : null,
      !isKind ? custom('pe-turns', () => (
        <div className="pe-row pe-quick">{[0, 45, 90, -45].map((d) => <button key={d} type="button" className={rotate === d ? 'on' : ''} onClick={() => set({ rotate: d || undefined }, `turned ${d}°`)}>{d}°</button>)}</div>
      )) : null,
      !isKind ? custom('pe-off', () => (
        <div className="pe-row">
          <label className="pe-lab" title="The fabric moved across the piece (cm): a stripe or a check placed">Move</label>
          {([0, 1] as const).map((i) => (
            <input key={i} type="number" step={0.1} value={Number((off[i] * 100).toFixed(1))} aria-label={i ? 'Up (cm)' : 'Across (cm)'} title={i ? 'Up (cm)' : 'Across (cm)'}
              onChange={(e) => { const o: [number, number] = [off[0], off[1]]; o[i] = (Number(e.target.value) || 0) / 100; set({ offset: o[0] || o[1] ? o : undefined }, 'moved'); }} />
          ))} cm
        </div>
      )) : null,
      Object.keys(own).length ? buttons(button('Put back as made', () => set(null, 'as made'), { title: 'This look as the recipe has it' })) : null,
      note('Drawn in the Materials view. The free fabrics alone (CC0): what the garment may be packed in. Saved with the hand edits; carried to the other line.', { inline: true }),
    ].filter(Boolean) as Items, { tone: 'plain', key: 'pe-fabric' }),
  ];
  return <Panel body items={items} />;
}

// ---- Stitches: lines of stitching sewn by hand, and each piece's outline stitched as chosen (Kobina, 3 Dec 2026:
// "stitches editing")

/** a line of stitching made of the lines given (the Offset tool's Drop as: Stitching) */
const stitchDrop: LineDrop = {
  id: 'stitch', label: 'Stitching', hint: 'A line of stitching sewn along them (the Stitches tab: its stitch and its name)',
  drop(doc, _key, lines) {
    if (!lines.length) return { why: 'no lines' };
    const { key, n } = freeStitchKey(doc), name = `Stitch ${n}`, M = metaOf(doc);
    const o = stitchObj(key, name, lines.map((l) => ({ pts: l.pts.flat(), closed: l.closed })));
    const next = metaSet({ ...doc, order: [key, ...doc.order], objs: { ...doc.objs, [key]: o } }, { ...M, stitches: { ...(M.stitches ?? {}), [key]: { code: STITCH_CODE } } });
    return { doc: next, label: `${name} sewn (${lines.length} line${lines.length === 1 ? '' : 's'}): its stitch in the Stitches tab`, osel: [key] };
  },
};
const typeName = (code: number) => STITCH_TYPES.find((x) => x.code === code)?.name ?? `code ${code}`;

/** the selected edges of the active object sewn as a line of stitching */
function sewEdges(): void {
  const s = useModel.getState(), doc = s.doc, o = s.active ? doc?.objs[s.active] : null;
  if (!doc || !o || !s.esel.length) { say('Sew the edges: select edges first (Tab, then the edges; or a piece\'s outline from the Paths tab)'); return; }
  const r = stitchDrop.drop(doc, o.key, s.esel.map(([a, b]) => ({ pts: [[...a], [...b]] as [number, number, number][], closed: false })));
  if ('why' in r) { say(r.why); return; }
  s.commit(r.label, r.doc, { osel: r.osel ?? [], active: r.osel?.[0] ?? s.active, sel: [], vsel: [], esel: [] });
}
/** objects of lines sewn as stitching (each its own line) */
function sewLines(keys: string[]): void {
  const s = useModel.getState(), doc = s.doc;
  if (!doc || !keys.length) return;
  const M = metaOf(doc), st = { ...(M.stitches ?? {}) };
  for (const k of keys) st[k] = { code: STITCH_CODE };
  s.commit(`${keys.length === 1 ? doc.objs[keys[0]].name : `${keys.length} objects of lines`} sewn as stitching`, metaSet(doc, { ...M, stitches: st }));
}
function setStitch(key: string, code: number | null): void {
  const s = useModel.getState(), doc = s.doc, o = doc?.objs[key];
  if (!doc || !o) return;
  const M = metaOf(doc), st = { ...(M.stitches ?? {}) };
  if (code === null) {
    delete st[key];
    s.commit(`${o.name} taken away`, metaSet(withObj(doc, key, () => null), { ...M, stitches: st }), { osel: [], active: null });
    return;
  }
  st[key] = { code };
  s.commit(`${o.name}: ${typeName(code)}`, metaSet(doc, { ...M, stitches: st }));
}
function renameStitch(key: string, name: string): void {
  const s = useModel.getState(), doc = s.doc, o = doc?.objs[key];
  if (!doc || !o || !name.trim() || name === o.name) return;
  s.commit(`${o.name} named ${name}`, withObj(doc, key, (x) => ({ ...x, name: name.trim() })));
}
/** piece `name`'s outline stitched in `code` (0: none; null: as the pack makes it) */
function setOutline(name: string, code: number | null): void {
  const s = useModel.getState(), doc = s.doc;
  if (!doc) return;
  const M = metaOf(doc), ol = { ...(M.outline ?? {}) };
  if (code === null) delete ol[name]; else ol[name] = code;
  s.commit(`${shortName(name)}'s outline: ${code === null ? 'as made' : code === 0 ? 'not stitched' : typeName(code)}`, metaSet(doc, { ...M, outline: ol }));
}

function StitchesTab() {
  const doc = useModel((m) => m.doc), active = useModel((m) => m.active), osel = useModel((m) => m.osel), esel = useModel((m) => m.esel);
  if (!doc || !g) return <Panel body items={[note('No garment open.', { inline: true })]} />;
  const M = metaOf(doc), st = M.stitches ?? {};
  const list = doc.order.filter((k) => st[k] && doc.objs[k]);
  const sel = (osel.length ? osel : active ? [active] : []).filter((k) => doc.objs[k]);
  const lines = sel.filter((k) => !st[k] && meshOf(doc.objs[k]).idx.length === 0 && meshOf(doc.objs[k]).loose.some((x) => x.alive));
  const src = active ? g.src.get(active) : undefined, piece = src?.kind === 'main' ? MAIN_KEY : src?.kind === 'part' ? src.name : null;
  const types = STITCH_TYPES.map((x) => ({ value: String(x.code), label: x.name }));
  const items: Items = [
    group('Stitching', [
      note('Select edges and Sew them, or Offset them over the cloth (the Offset tool, Drop as: Stitching). Each line of stitching is an object of lines: move it, reshape it, mirror it.', { inline: true }),
      buttons(
        button(`Sew the selected edges${esel.length ? ` (${esel.length})` : ''}`, sewEdges, { title: 'A line of stitching along the selected edges' }),
        lines.length ? button(`Sew ${lines.length === 1 ? doc.objs[lines[0]].name : `${lines.length} objects of lines`}`, () => sewLines(lines), { title: 'The selected objects of lines (Duplicate as lines, an offset dropped as lines) made stitching' }) : null,
      ),
      ...list.map((k) => custom(`pe-st-${k}`, () => (
        <div className={`pe-stitch${sel.includes(k) ? ' on' : ''}`}>
          <button type="button" className="pe-st-pick" title="Select it" onClick={() => useModel.getState().select({ active: k, osel: [k], sel: [], vsel: [], esel: [] })}>●</button>
          <input className="pe-st-name" defaultValue={doc.objs[k].name} aria-label="Its name" onBlur={(e) => renameStitch(k, e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
          <select value={String(st[k].code)} aria-label="Its stitch" title={STITCH_TYPES.find((x) => x.code === st[k].code)?.hint} onChange={(e) => setStitch(k, Number(e.target.value))}>
            {types.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <button type="button" className="veh-ghost" title="Take it away" aria-label="Take it away" onClick={() => setStitch(k, null)}>×</button>
        </div>
      ))),
      !list.length && note('No stitching sewn by hand yet.', { inline: true }),
    ].filter(Boolean) as Items, { tone: 'plain', key: 'pe-st' }),
    group(piece ? `${piece === MAIN_KEY ? 'The cloth' : shortName(piece)}'s outline` : 'A piece\'s outline', [
      !piece && note('Select a piece (or the cloth) to choose how its outline is stitched.', { inline: true }),
      piece && select('Stitched', M.outline?.[piece] === undefined ? '' : String(M.outline[piece]), [{ value: '', label: 'As made' }, { value: '0', label: 'Not stitched' }, ...types],
        (v) => setOutline(piece, v === '' ? null : Number(v)), { hint: 'Its open edges (its outline and its holes) stitched in this stitch: As made, as the pack stitches it' }),
    ].filter(Boolean) as Items, { tone: 'plain', key: 'pe-ol' }),
  ];
  return <Panel body items={items} />;
}

// ---- Paths: a piece's outline and the cloth's openings selected, for the clean-up tools (the Edit tab's)

/** the open edges of object `o` (its outline and its holes), as the selection takes them */
function outlineOf(o: Obj): [P3, P3][] {
  const T = topoOf(o), out: [P3, P3][] = [];
  for (const E of T.edges) if (E.tris.length === 1) out.push([[T.vp[E.a * 3], T.vp[E.a * 3 + 1], T.vp[E.a * 3 + 2]], [T.vp[E.b * 3], T.vp[E.b * 3 + 1], T.vp[E.b * 3 + 2]]]);
  return out;
}
/** an opening of the cloth (its loop of points) as edges */
function openingEdges(name: string): [P3, P3][] {
  if (!g) return [];
  const doc = useModel.getState().doc, o = doc?.objs[MAIN_KEY], L = g.copy.levels[0].main, loop = L.openings[name];
  if (!o || !loop) return [];
  const T = topoOf(o), out: [P3, P3][] = [];
  const at = (v: number) => { const x = L.pos[v * 3], y = L.pos[v * 3 + 1], z = L.pos[v * 3 + 2], w = T.find(x, y, z); return w >= 0 ? [T.vp[w * 3], T.vp[w * 3 + 1], T.vp[w * 3 + 2]] as P3 : [x, y, z] as P3; };
  for (let i = 0; i < loop.length; i++) out.push([at(loop[i]), at(loop[(i + 1) % loop.length])]);
  return out;
}
const pick = (key: string, esel: [P3, P3][], what: string) => {
  const s = useModel.getState();
  s.setTk({ tool: 'vsel', path: 'both' });
  s.select({ active: key, esel, vsel: [], sel: [], osel: [] });
  say(`${what}: ${esel.length} edges selected (the Edit tab's Clean up: Straighten, Make round, Even out, Relax)`);
};

/** a piece's other side's name (_L_ for _R_), if it has one */
const partnerOf = (name: string): string | null => {
  const m = /(^|_)(L|R)(_|$)/.exec(name);
  if (!m) return null;
  return name.slice(0, m.index) + m[1] + (m[2] === 'L' ? 'R' : 'L') + m[3] + name.slice(m.index + m[0].length);
};

/** piece `key` made again as the mirror of its other side (across the body's middle, x = 0) */
function mirrorFrom(key: string): void {
  const s = useModel.getState(), doc = s.doc, o = doc?.objs[key], pk = partnerOf(key), p = pk ? doc?.objs[pk] : null;
  if (!doc || !o || !p) { say('Mirror: this piece has no other side (its name has no _L_ or _R_)'); return; }
  const m = meshOf(p), nt = m.idx.length / 3, pos: number[] = [], tri: number[] = [], uv: number[] = [];
  const box = p.uvBox;
  for (let k = 0; k < nt; k++) {
    if (m.id[k] < 0) continue;
    // (the mirror turns a face's winding round: its corners taken the other way)
    for (const c of [0, 2, 1]) {
      const d = m.idx[k * 3 + c];
      pos.push(-m.pos[d * 3], m.pos[d * 3 + 1], m.pos[d * 3 + 2]);
      tri.push(tri.length);
      if (m.uv && box) uv.push(box[0] + (m.uv[d * 2] / 65535) * (box[2] - box[0]), box[1] + (m.uv[d * 2 + 1] / 65535) * (box[3] - box[1])); else uv.push(0, 0);
    }
  }
  const { base, uvBox } = arraysOf(pos, tri, uv, o.mats[0] ?? 'op_panel_6f84a8_r85_w0');
  const next: Obj = { ...o, base, nSrc: tri.length / 3, ops: [], uvBox, touched: true };
  s.commit(`${shortName(key)} made the mirror of ${shortName(pk!)}`, { ...doc, objs: { ...doc.objs, [key]: next } });
  say(`${shortName(key)}: the mirror of ${shortName(pk!)}`);
}

/** piece `key` laid on the cloth: each of its points onto the cloth's surface under it, `gap` out along it */
function layOn(key: string, gap: number): void {
  const s = useModel.getState(), doc = s.doc, o = doc?.objs[key], c = doc?.objs[MAIN_KEY];
  if (!doc || !o || !c || key === MAIN_KEY) { say('Lay on the cloth: select a piece (not the cloth)'); return; }
  const T = topoOf(o), cm = meshOf(c), a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), q = new THREE.Vector3(), best = new THREE.Vector3(), n = new THREE.Vector3(), tri = new THREE.Triangle();
  const vals: number[] = [], corners: number[] = [];
  const om = meshOf(o), moved = new Float64Array(T.nV * 3);
  for (let v = 0; v < T.nV; v++) {
    const p = new THREE.Vector3(T.vp[v * 3], T.vp[v * 3 + 1], T.vp[v * 3 + 2]);
    let bd = Infinity;
    for (let k = 0; k < cm.idx.length / 3; k++) {
      a.fromArray(cm.pos, cm.idx[k * 3] * 3); b.fromArray(cm.pos, cm.idx[k * 3 + 1] * 3); d.fromArray(cm.pos, cm.idx[k * 3 + 2] * 3);
      tri.set(a, b, d).closestPointToPoint(p, q);
      const dd = q.distanceToSquared(p);
      if (dd < bd) { bd = dd; best.copy(q); tri.getNormal(n); }
    }
    // (outward: the side the piece is on)
    if (n.dot(p.clone().sub(best)) < 0) n.negate();
    const to = best.clone().addScaledVector(n, gap);
    moved[v * 3] = to.x; moved[v * 3 + 1] = to.y; moved[v * 3 + 2] = to.z;
  }
  for (let k = 0; k < om.idx.length / 3; k++) {
    if (om.id[k] < 0) continue;
    for (let cc = 0; cc < 3; cc++) {
      const v = T.vOf[k * 3 + cc], dn = om.idx[k * 3 + cc];
      corners.push(om.id[k], cc);
      vals.push(moved[v * 3], moved[v * 3 + 1], moved[v * 3 + 2], om.nrm[dn * 3], om.nrm[dn * 3 + 1], om.nrm[dn * 3 + 2]);
    }
  }
  s.commit(`${shortName(key)} laid on the cloth (${(gap * 1000).toFixed(1)} mm off it)`, { ...doc, objs: { ...doc.objs, [key]: { ...o, ops: [...o.ops, { op: 14, ids: [], corners, m: vals }], touched: true } } });
  say(`${shortName(key)}: laid on the cloth, ${(gap * 1000).toFixed(1)} mm off it`);
}

function PathsTab() {
  const active = useModel((s) => s.active), doc = useModel((s) => s.doc);
  const [gap, setGap] = useState(1);
  const o = active && doc ? doc.objs[active] : null;
  const openings = g ? Object.keys(g.copy.levels[0].main.openings) : [];
  const partner = o ? partnerOf(o.key) : null;
  const items: Items = !doc ? [] : [
    group(o ? shortName(o.name) : 'No piece', [
      !o && note('Click a piece (Objects picks whole pieces; Tab for faces).', { inline: true }),
      o && buttons(button('Its outline', () => pick(o.key, outlineOf(o), `${shortName(o.name)}'s outline`), { title: 'Every open edge of the piece: its edge and its holes (the stitching follows them at the pack)' })),
      o && o.key !== MAIN_KEY && buttons(button('Lay on the cloth', () => layOn(o.key, gap / 1000), { title: 'Each of its points onto the cloth under it, this far off it' })),
      o && o.key !== MAIN_KEY && custom('pe-gap', () => (
        <label className="pe-gap" title="How far off the cloth a piece is laid (mm)">Gap <input type="number" min={0} max={20} step={0.1} value={gap} onChange={(e) => setGap(Math.max(0, Number(e.target.value)))} style={{ width: 56 }} /> mm</label>
      )),
      o && partner && doc.objs[partner] && buttons(button(`Mirror of ${doc.objs[partner].name}`, () => mirrorFrom(o.key), { title: 'This piece made again as the mirror of its other side, across the body\'s middle' })),
    ], { tone: 'plain', key: 'pe-p' }),
    group('The cloth\'s openings', [
      ...openings.map((name) => buttons(button(name, () => pick(MAIN_KEY, openingEdges(name), `The ${name}`), { title: `The ${name}'s edge selected` }))),
      note('With a path selected: G to move it, the Edit tab\'s Clean up to straighten it, make it round, even it out or relax it. The pack stitches along the pieces\' outlines.', { inline: true }),
    ], { tone: 'plain', key: 'pe-o' }),
  ];
  return <Panel body items={items} />;
}

// ---- Reference: the Blender model's renders of this style

const REF_WORDS: [RegExp, (n: string) => boolean][] = [
  [/^police-shirt-gd-office-out$/, (n) => n.startsWith('office_untucked')],
  [/^police-shirt-gd-office$/, (n) => n.startsWith('office_') && !n.includes('untucked')],
  [/^police-shirt-gd-out$/, (n) => n.startsWith('field_untucked')],
  [/^police-shirt-gd$/, (n) => n.startsWith('field_') && !n.includes('untucked')],
  [/^police-shirt-(buttoned|concealed)-out$/, (n) => n.includes('untucked')],
  [/^police-trousers-field/, (n) => n.startsWith('field_') && !n.includes('untucked')],
  [/^police-trousers-office/, (n) => n.startsWith('office_') && !n.includes('untucked')],
];
function RefsTab() {
  const style = usePart((s) => s.style);
  const [all, setAll] = useState<string[]>([]), [every, setEvery] = useState(false), [big, setBig] = useState<string | null>(null);
  useEffect(() => { void getJson<string[]>('/__partedit?what=refs').then(setAll).catch(() => setAll([])); }, []);
  const kind = /^police-shirt-(buttoned|concealed)/.exec(style)?.[1];
  const rule = REF_WORDS.find(([re]) => re.test(style))?.[1];
  const list = every ? all : all.filter((n) => (kind ? n.startsWith(`${kind}_`) && (style.endsWith('-out') ? n.includes('untucked') : !n.includes('untucked')) : rule ? rule(n) : true));
  const items: Items = [
    group('Reference', [
      toggle('Every render', every, setEvery),
      !all.length && note('No renders: the Blender model\'s are read from /Volumes/Arx 1T/police-shadas/deliver/renders.', { inline: true }),
      custom('pe-refs', () => (
        <div className="pe-refs">{list.map((n) => (
          <button key={n} type="button" className="pe-ref" title={n} onClick={() => setBig(n)}><img src={`/__partedit?what=ref&name=${encodeURIComponent(n)}`} alt={n} loading="lazy" /></button>
        ))}</div>
      )),
    ], { tone: 'plain', key: 'pe-ref' }),
  ];
  return (
    <>
      <Panel body items={items} />
      {big && (
        <div className="pe-big" role="dialog" aria-label={big} onClick={() => setBig(null)}>
          <img src={`/__partedit?what=ref&name=${encodeURIComponent(big)}`} alt={big} />
          <span>{big} (click to close)</span>
        </div>
      )}
    </>
  );
}

// ---- opening

let hostMounted: Promise<void> | null = null;
/** Clay's Model editor's window, mounted once over the page */
function mountWindow(): Promise<void> {
  return (hostMounted ??= (async () => {
    const [{ createRoot }, { ModelEditorHost }] = await Promise.all([import('react-dom/client'), import('../../model/ModelEditor')]);
    await import('./partedit.css');
    const el = document.createElement('div');
    el.id = 'partedit-root';
    document.body.appendChild(el);
    createRoot(el).render(<ModelEditorHost />);
  })());
}

/** the part editor opened on a garment (a copy's style, police-shirt-gd), the men's or the women's */
export async function openPartEditor(style?: string, sex: Sex = 'men'): Promise<void> {
  const list = usePart.getState().list.length ? usePart.getState().list : await getJson<Listed[]>('/__partedit?what=garments');
  const first = style ?? usePart.getState().style ?? '';
  const st = list.some((l) => styleOf(l.file) === first) ? first : styleOf(list[0]?.file ?? '');
  if (!st) throw new Error('no garment has a copy');
  usePart.setState({ list, style: st, sex });
  await mountWindow();
  openHosted(hostOf(st, sex));
}
