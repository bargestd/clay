// The people library (Kobina, 18 Oct 2026: "add a face library to the assets so I can select one and edit it in a
// modal, even clothing and hair styles library"): the Sketchfab people's sixteen faces (src/npc/faces.ts) and the
// sixteen hairstyles with everyone's four hair colours (src/npc/hair.ts), as cards (here, in the Assets panel's People,
// and in the Faces and Hair rows under Street life), and a window over the editor with tabs, one of them large and
// turning, and its controls. A change is its row's (src/editor/modules/faces.tsx, hair.tsx): it shows on everyone in
// the game who wears it as it is made, an undo takes it back, Save keeps it. What the picture wears besides (skin, a
// face, a hairstyle, a colour) is the picture's only. Esc or the close button close it.
import { Component, useEffect, useRef, useState, type ReactNode } from 'react';
import { create } from 'zustand';
import { useEditor } from '@sculptor/state/store';
import { Icon } from '@sculptor/ui/icons';
import { host } from '../host';
import { useHoldGame } from '../hold';
import { useTools, type PeopleTab } from '../tools';
import { setData, setDataStep } from './props';
import { Panel } from './panel/Panel';
import { button, buttons, color, custom, group, note, section, select, slider, sub, toggle, type Items } from './panel/items';
import {
  BEARDS, CHINS, FACE_DEFAULTS, FACE_RANGES, FACE_SLOTS, NOSES, SHAPES, face, faceKey, faceName, fromArray as faceFrom, isMan, toArray as faceArray, type FaceParams,
} from '../../npc/faces';
import {
  COLOUR_NAMES, HAIR_DEFAULTS, HAIR_NAMES, HAIR_RANGES, HAIR_SLOTS, HANGS, LINE_KEY, colourKey, fromArray as hairFrom, hair, hairColour, hairKey, hairName,
  pieceCentres, pieceKey, pieces, piecesArray, setHair, setHairLine, setPieces, toArray as hairArray, type HairParams, type PieceEdit,
} from '../../npc/hair';
import { FaceStage, defaultLook, pictures, type HairTool, type PreviewLook, type Shot } from '../facePreview';
import {
  BEACH_DEFAULT, BODIES, MEN_DEFAULT, OUTFIT_KINDS, PALETTES, SKIRT_DEFAULT, outfitKey, palette, paletteKey, parsePalette, skirt,
} from '../../npc/clothing';

const FACES = 'faces', HAIR = 'hair', CLOTHING = 'clothing';
const root = () => `${host().dataRoot}npc/`;

export function openPeople(tab: PeopleTab, slot: number): void {
  useTools.getState().set({ peopleOpen: { tab, slot: Math.max(0, Math.min(15, slot)) } });
}
export const openFaces = (slot: number) => openPeople('faces', slot);
export const openHair = (slot: number) => openPeople('hair', slot);
export const openClothing = (slot: number) => openPeople('clothing', slot);
const close = () => useTools.getState().set({ peopleOpen: null });

/** the look a hairstyle's card and picture are shown in: the first face of its sex */
function hairLook(slot: number): { face: number; look: PreviewLook } {
  const f = slot < 8 ? 0 : 8;
  return { face: f, look: { ...defaultLook(f), style: slot % 8 } };
}

/** the look an outfit's card and picture are shown in: the first face of its sex, its first colours */
function outfitLook(i: number): { face: number; look: PreviewLook } {
  const o = BODIES[i], f = o.female ? 8 : 0;
  const tops = palette(o.skirt ? 2 : 0), top = `#${tops[(o.beach ? 5 : 3) % tops.length]}`, bottom = `#${palette(1)[0]}`;
  return { face: f, look: { ...defaultLook(f), top, bottom, outfit: o.name } };
}

// ---- the cards' pictures, drawn again (a little after a change) for what changed
const usePics = create<{ urls: Record<string, string>; sig: Record<string, string> }>(() => ({ urls: {}, sig: {} }));
let due = 0, busy = false;

function shotsNow(): Map<string, { shot: Shot; sig: string }> {
  const out = new Map<string, { shot: Shot; sig: string }>();
  const c0 = hairColour(0);
  for (let s = 0; s < FACE_SLOTS; s++) {
    const look = defaultLook(s);
    out.set(`f${s}`, { shot: { slot: s, look }, sig: JSON.stringify([face(s), hair((s < 8 ? 0 : 8) + look.style), c0]) });
  }
  for (let s = 0; s < HAIR_SLOTS; s++) {
    const { face: f, look } = hairLook(s);
    out.set(`h${s}`, { shot: { slot: f, look, turn: 0.75, zoom: 1.05 }, sig: JSON.stringify([hair(s), face(f), c0]) });
  }
  BODIES.forEach((o, i) => {
    if (!o.own) return;
    const { face: f, look } = outfitLook(i);
    out.set(`o${i}`, { shot: { slot: f, look, turn: 0.45, zoom: 1.45, body: true }, sig: JSON.stringify([look, skirt(), face(f), hair((f < 8 ? 0 : 8) + look.style), c0]) });
  });
  return out;
}

export function refreshPictures(): void {
  if (due) clearTimeout(due);
  due = window.setTimeout(async () => {
    due = 0;
    if (busy) { refreshPictures(); return; }
    const have = usePics.getState().sig, now = shotsNow();
    const want = new Map([...now].filter(([k, v]) => have[k] !== v.sig));
    if (!want.size) return;
    busy = true;
    try {
      const urls = await pictures(root(), new Map([...want].map(([k, v]) => [k, v.shot])));
      usePics.setState((st) => ({ urls: { ...st.urls, ...Object.fromEntries(urls) }, sig: { ...st.sig, ...Object.fromEntries([...want].map(([k, v]) => [k, v.sig])) } }));
    } catch (e) {
      console.warn('people pictures', e);
    } finally {
      busy = false;
    }
  }, 250);
}

function Card({ id, label, sub, on, title, onClick }: { id: string; label: string; sub?: string; on: boolean; title: string; onClick: () => void }) {
  const url = usePics((s) => s.urls[id]);
  return (
    <button type="button" className={`face-card ${on ? 'on' : ''}`} title={title} onClick={onClick}>
      {url ? <img src={url} alt="" draggable={false} /> : <span className="face-card-wait" />}
      <span className="face-card-name">{label}</span>
      {sub && <span className="face-card-sub">{sub}</span>}
    </button>
  );
}

/** the sixteen faces as cards, men's then women's; `selected` marked; a click opens the library on it (or `onPick`) */
export function FaceCards({ selected, onPick }: { selected?: number; onPick?: (slot: number) => void }) {
  useEffect(() => { refreshPictures(); }, []);
  const card = (s: number) => {
    const name = faceName(s);
    return <Card key={s} id={`f${s}`} label={name.replace(' (older)', '')} sub={name.includes('older') ? 'older' : undefined} on={selected === s}
      title={`${name}: click to edit`} onClick={() => (onPick ? onPick(s) : openFaces(s))} />;
  };
  return (
    <div className="face-cards">
      <h4>Men</h4>
      <div className="face-grid">{[0, 1, 2, 3, 4, 5, 6, 7].map(card)}</div>
      <h4>Women</h4>
      <div className="face-grid">{[8, 9, 10, 11, 12, 13, 14, 15].map(card)}</div>
    </div>
  );
}

/** the sixteen hairstyles as cards, men's then women's */
export function HairCards({ selected, onPick }: { selected?: number; onPick?: (slot: number) => void }) {
  useEffect(() => { refreshPictures(); }, []);
  const card = (s: number) => {
    const name = HAIR_NAMES[s];
    return <Card key={s} id={`h${s}`} label={`${name[0].toUpperCase()}${name.slice(1)}`} on={selected === s}
      title={`${hairName(s)}: click to edit`} onClick={() => (onPick ? onPick(s) : openHair(s))} />;
  };
  return (
    <div className="face-cards">
      <h4>Men</h4>
      <div className="face-grid">{[0, 1, 2, 3, 4, 5, 6, 7].map(card)}</div>
      <h4>Women</h4>
      <div className="face-grid">{[8, 9, 10, 11, 12, 13, 14, 15].map(card)}</div>
    </div>
  );
}

/** the street's outfits as cards: the Sketchfab people's (with their picture) and the people built here */
export function OutfitCards({ selected, onPick }: { selected?: number; onPick?: (i: number) => void }) {
  useEffect(() => { refreshPictures(); }, []);
  const card = (i: number) => {
    const o = BODIES[i];
    return <Card key={o.name} id={`o${i}`} label={o.label} sub={o.beach ? 'beach' : o.own ? undefined : 'built'} on={selected === i}
      title={`${o.label} (${o.female ? 'women' : 'men'}${o.own ? ', the Sketchfab people' : ', the people built here'}): click to edit`}
      onClick={() => (onPick ? onPick(i) : openClothing(i))} />;
  };
  const own = BODIES.map((o, i) => (o.own ? i : -1)).filter((i) => i >= 0), built = BODIES.map((o, i) => (o.own ? -1 : i)).filter((i) => i >= 0);
  return (
    <div className="face-cards">
      <h4>The Sketchfab people</h4>
      <div className="face-grid">{own.map(card)}</div>
      <h4>Built here</h4>
      <div className="face-grid">{built.map(card)}</div>
    </div>
  );
}

/** the Assets panel's People: the faces, the hairstyles and the outfits */
export function PeopleAssets() {
  return (
    <>
      <h4 className="people-head">Faces</h4>
      <FaceCards />
      <h4 className="people-head">Hair</h4>
      <HairCards />
      <h4 className="people-head">Clothing</h4>
      <OutfitCards />
    </>
  );
}

// ---- the window
export function PeopleModal() {
  const open = useTools((s) => s.peopleOpen);
  const editing = useEditor((s) => s.editing);
  // (the game held still under it: src/editor/hold.ts)
  useHoldGame('people', !!open && editing);
  if (!open || !editing) return null;
  return <Guard><Window tab={open.tab} slot={open.slot} /></Guard>;
}

/** (a fault in the window shows here and closes with it, instead of taking the editor down) */
class Guard extends Component<{ children: ReactNode }, { err: string | null }> {
  override state = { err: null as string | null };
  static getDerivedStateFromError(e: unknown) { return { err: e instanceof Error ? e.message : String(e) }; }
  override render() {
    if (!this.state.err) return this.props.children;
    return (
      <div className="fmod clay" role="dialog" aria-label="People">
        <header className="fmod-title"><h2><Icon name="face" size={18} /> People</h2><p>The library failed: {this.state.err}</p></header>
        <button type="button" className="bgrid-x fmod-x" title="Close" aria-label="Close" onClick={() => { this.setState({ err: null }); close(); }}><Icon name="x" size={20} /></button>
      </div>
    );
  }
}

/** a row's record now: a face's or a hairstyle's numbers */
const faceNow = (slot: number): FaceParams => faceFrom(useEditor.getState().entities[FACES]?.data[faceKey(slot)] as number[] | undefined, slot);
const hairNow = (slot: number): HairParams => hairFrom(useEditor.getState().entities[HAIR]?.data[hairKey(slot)] as number[] | undefined, slot);

/** change one number: a drag (`step` null: the slider opened the undo step) or one step */
function changeFace(slot: number, k: keyof FaceParams, v: number | boolean, step: string | null): void {
  const next = faceArray({ ...faceNow(slot), [k]: v } as FaceParams);
  if (step) setDataStep(FACES, faceKey(slot), next, step); else setData(FACES, faceKey(slot), next);
}
function changeHair(slot: number, k: keyof HairParams, v: number, step: string | null): void {
  const next = hairArray({ ...hairNow(slot), [k]: v });
  if (step) setDataStep(HAIR, hairKey(slot), next, step); else setData(HAIR, hairKey(slot), next);
}

/** take a record's key away (back to as it came), one step */
function reset(id: string, key: string, label: string): void {
  const st = useEditor.getState(), e = st.entities[id];
  if (!e) return;
  st.pushHistory(label);
  const data = { ...e.data };
  delete data[key];
  st.updateEntity(id, { data });
}

/** pick a shape, a nose or a chin of its list: its numbers set as the list has them, one step */
function pickPreset(slot: number, k: 'shape' | 'nose' | 'chin', list: readonly { name: string; v: Partial<FaceParams> }[], name: string, step: string): void {
  const i = Math.max(0, list.findIndex((p) => p.name === name));
  setDataStep(FACES, faceKey(slot), faceArray({ ...faceNow(slot), [k]: i, ...list[i].v } as FaceParams), step);
}

/** a face's controls: its head (shape, size), its features (eyes, brows, nose, lips, chin), his beard or her make-up */
function faceItems(slot: number, q: FaceParams, changed: boolean): Items {
  const name = faceName(slot);
  const num = (label: string, k: keyof FaceParams, hint: string) => slider(label, Number(q[k]), FACE_RANGES[k]!, (v) => changeFace(slot, k, v, null),
    { key: k, hint, history: `${name}: ${label.toLowerCase()}` });
  const preset = (label: string, k: 'shape' | 'nose' | 'chin', list: readonly { name: string; v: Partial<FaceParams> }[], hint: string) =>
    select(label, list[Math.round(q[k])]?.name ?? list[0].name, list.map((p) => ({ value: p.name, label: p.name })),
      (v) => pickPreset(slot, k, list, v, `${name}: ${k === 'shape' ? 'face shape' : k} ${v.toLowerCase()}`), { key: k, hint });
  return [
    group('Head', [
      section('Shape', [
        preset('Shape', 'shape', SHAPES, 'The face\'s shape: oval, round, square, heart, diamond, rectangle, triangle (pear) or inverted triangle. It sets the widths and length below, and the jaw\'s width, its corners and the chin\'s width (in Chin), which you can then change.'),
        num('Forehead width', 'forehead', 'How wide the forehead is: 1 as the model has it.'),
        num('Temple width', 'templeW', 'How wide the head is at the temples, beside and above the eyes: 1 as the model has it.'),
        num('Temple fullness (mm)', 'templeFull', 'How full the temples are, the hollow behind the eye socket\'s outer rim and above the cheekbone: filled out, or sunk below 0.'),
        num('Cheekbones', 'cheeks', 'How wide the face is at the cheekbones: 1 as the model has it.'),
        num('Length', 'faceLen', 'How long the face is below the nose: 1 as the model has it.'),
      ], { key: 'shape' }),
      section('Forehead', [
        num('Height', 'foreH', 'How tall the head is above the brows, the forehead and the crown: 1 as the model has it.'),
        num('Slope', 'foreSlope', 'How far the forehead leans back above the brows (below 0, more upright).'),
        num('Brow ridge (mm)', 'browRidge', 'How far the ridge over the eyes stands out (below 0, flatter).'),
        num('Fullness (mm)', 'foreFull', 'A rounder, fuller forehead in its middle (below 0, flatter).'),
      ], { key: 'forehead' }),
      section('Size', [
        num('Width', 'headW', 'How wide the whole head is, hair and all: 1 as the model has it.'),
        num('Height', 'headH', 'How tall the whole head is from the chin up, hair and all: 1 as the model has it.'),
      ], { key: 'size' }),
    ], { tone: 'plain', key: 'head' }),
    group('Eyes', [
      section('Eyes', [
        num('Width', 'eyeW', 'How wide the eyes are: 1 as the model has them.'),
        num('Height', 'eyeH', 'How open the eyes are: 1 as the model has them.'),
        num('Raised (mm)', 'eyeLift', 'How far the eyes sit above or below where the model has them, in millimetres.'),
        num('Iris colour', 'eyeTone', 'The iris: 0 a dark brown, 1 hazel.'),
      ], { key: 'eyes' }),
    ], { tone: 'plain', key: 'eyesGroup' }),
    group('Brows', [
      section('Brows', [
        num('Thickness', 'browThick', 'How thick the brows are: 1 as the model has them.'),
        num('Raised (mm)', 'browLift', 'How far the brows sit above or below where the model has them.'),
        num('Arch (mm)', 'browArch', 'How much higher the middle of each brow is than its ends (below 0: a flatter, lower middle).'),
      ], { key: 'brows' }),
    ], { tone: 'plain', key: 'browsGroup' }),
    group('Nose', [
      section('Shape', [
        preset('Shape', 'nose', NOSES, 'The nose\'s shape: straight, broad, flat, button, upturned, aquiline (Roman), Nubian or Greek. It sets the numbers below, which you can then change.'),
        num('Height', 'noseLen', 'How long the nose is from its root, between the eyes, to its base: 1 as the model has it.'),
        num('Top width', 'noseTop', 'How wide the nose is at its root and bridge: 1 as the model has it.'),
        num('Bottom width', 'noseBase', 'How wide the nose is across its wings, at the nostrils: 1 as the model has it.'),
      ], { key: 'nose' }),
      section('Profile', [
          num('Bridge', 'bridge', 'How high the bridge stands from the face: towards 1 high, towards -1 low and flat.'),
          num('Hump', 'hump', 'A hump halfway down the bridge (below 0, a dip).'),
          num('Tip lift', 'tipLift', 'The tip turned up (towards 1) or down (towards -1).'),
          num('Tip protrusion', 'tipOut', 'How far the tip stands out from the face.'),
      ], { key: 'profile' }),
    ], { tone: 'plain', key: 'noseGroup' }),
    group('Lips', [
      section('Lips', [
        num('Width', 'lipW', 'How wide the mouth is: 1 as the model has it.'),
        num('Fullness', 'lipH', 'How full the lips are: 1 as the model has them.'),
        num('Protrusion (mm)', 'lipOut', 'How far the lips stand out, the mouth with them (below 0, set back).'),
        num('Colour', 'lipTint', 'The lips\' colour: 0 the skin\'s own, a shade darker; 1 a deep plum.'),
      ], { key: 'lips' }),
      section('Philtrum', [
          num('Height (mm)', 'philH', 'How much lower the mouth sits, the philtrum between it and the nose that much longer (below 0, higher and shorter).'),
          num('Width (mm)', 'philW', 'How far apart the philtrum\'s two columns are; the cupid\'s bow peaks under them.'),
          num('Depth (mm)', 'philD', 'How deep the groove between the columns is (0: none). Drawn on High and Ultra, and Medium, up close.'),
      ], { key: 'philtrum' }),
      section('Cupid\'s bow', [
          num('Depth (mm)', 'bow', 'How marked the cupid\'s bow is: the upper lip\'s peaks raised under the philtrum\'s columns, its middle dipped (0: as the model has it).'),
      ], { key: 'bow' }),
      section('Corners', [
          num('Lift (mm)', 'cornerLift', 'The mouth\'s corners (the oral commissures) raised, a smile; below 0 lowered.'),
          num('Depth (mm)', 'cornerIn', 'How far the corners are drawn into the face.'),
      ], { key: 'corners' }),
    ], { tone: 'plain', key: 'lipsGroup' }),
    group('Chin', [
      section('Jaw', [
        num('Jaw width', 'jaw', 'How wide the jaw is at its corners: 1 as the model has it.'),
        num('Jaw corners', 'jawCorner', 'How the jaw line runs from its corners to the chin: towards 1 square, towards -1 to a point; 0 as the model has it.'),
      ], { key: 'jaw' }),
      section('Chin', [
        preset('Type', 'chin', CHINS, 'The chin\'s type: standard, cleft, double, weak, protruding, square, round, pointed, long, short, fleshy, narrow, wide or crooked. It sets the numbers below, which you can then change; its form (a cleft, a double chin) stays with the type.'),
        num('Chin width', 'chinW', 'How wide the chin is where the jaw line ends at it: 1 as the model has it.'),
        num('Chin height', 'chinH', 'How long the chin is below the lower lip: 1 as the model has it.'),
        num('Protrusion (mm)', 'chinOut', 'How far the chin stands out: 6 the standard, 0 as the model has it, below that set back (a receding chin).'),
      ], { key: 'chin' }),
    ], { tone: 'plain', key: 'chinGroup' }),
    isMan(slot) ? group('Beard', [
      section('Beard', [
        select('Beard', BEARDS[Math.round(q.beard)] ?? 'None', BEARDS.map((b) => ({ value: b, label: b })),
          (v) => changeFace(slot, 'beard', BEARDS.indexOf(v as typeof BEARDS[number]), `${name}: beard`), { key: 'beard', hint: 'Full, a goatee, a short beard, or none (clean-shaven).' }),
        Math.round(q.beard) > 0 && num('Length (mm)', 'beardLen', 'How long the beard\'s hairs are.'),
        Math.round(q.beard) > 0 && num('Density', 'beardDense', 'How thick the beard grows: 1 full, towards 0 sparse.'),
      ], { key: 'beard' }),
    ], { tone: 'plain', key: 'beardGroup' }) : group('Make-up', [
      section('Make-up', [
        toggle('Eyeliner', q.liner, (v) => changeFace(slot, 'liner', v, `${name}: eyeliner`), { key: 'liner', hint: 'A dark line round the eyes.' }),
        toggle('Long lashes', q.lashes, (v) => changeFace(slot, 'lashes', v, `${name}: long lashes`), { key: 'lashes', hint: 'Long, curled lashes, as with mascara (off: as they grow; everyone has lashes).' }),
      ], { key: 'makeup' }),
    ], { tone: 'plain', key: 'makeupGroup' }),
    changed && buttons(button('Back to as it came', () => reset(FACES, faceKey(slot), `${name}: back to as it came`), { title: 'This face\'s numbers as they came' })),
  ];
}

/** a style's pieces' names (lowhair.py: their ids in order) */
const PIECE_NAMES: Record<number, string[]> = { 8: ['Puff'], 9: ['Bun'], 11: ['Braids'], 12: ['Bun'], 15: ['Ponytail', 'Band'] };
export const pieceName = (slot: number, id: number): string => (slot === 6 ? `Loc ${id}` : PIECE_NAMES[slot]?.[id - 1] ?? `Piece ${id}`);

/** a style's piece changed (one undo step, or none: a slider opens its own) */
function setPiece(slot: number, id: number, e: PieceEdit | null, step: string | null): void {
  const cur = { ...pieces(slot) };
  if (e) cur[id] = e; else delete cur[id];
  const v = piecesArray(cur);
  if (step) setDataStep(HAIR, pieceKey(slot), v, step); else setData(HAIR, pieceKey(slot), v);
}

function hairItems(slot: number, q: HairParams, changed: boolean, piece = 0): Items {
  const name = hairName(slot);
  const parts = pieceCentres(slot).length, moved = pieces(slot), sel = piece > 0 && piece <= parts ? piece : 0, e = moved[sel] ?? [0, 0, 0, 1];
  const num = (label: string, k: keyof HairParams, hint: string) => slider(label, q[k], HAIR_RANGES[k], (v) => changeHair(slot, k, v, null),
    { key: k, hint, history: `${name}: ${label.toLowerCase()}` });
  const colours = useEditor.getState().entities[HAIR]?.data ?? {};
  return [
    group('This style', [
      section('Shape', [
        num('Width', 'width', 'How wide the hair stands from the head: 1 as it comes. Its edge stays on the face.'),
        num('Height', 'height', 'How high it stands above the middle of the head: 1 as it comes.'),
        num('Depth', 'depth', 'How far it reaches to the front and back: 1 as it comes.'),
        HANGS.has(slot) && num('Length', 'length', 'How far the braids or the ponytail hang: 1 as they come.'),
      ], { key: 'shape' }),
      slot < 8 && section('Hairline', [
        note('The men\'s hairline, the same for all eight styles: with the Hairline tool on the picture, drag its points on the head (the two sides move together). Below the lowest it may go, a point stays.', { inline: true }),
        useEditor.getState().entities[HAIR]?.data[LINE_KEY] !== undefined && buttons(button('Hairline as it came', () => reset(HAIR, LINE_KEY, 'Men\'s hairline as it came'))),
      ], { key: 'line' }),
      parts > 0 && section('Pieces', [
        note(sel ? `${pieceName(slot, sel)}: drag it with the Pieces tool to move it; size it here.` : `This style has ${parts > 1 ? `${parts} pieces` : 'a piece'} of its own (${parts > 3 ? 'its locs' : Array.from({ length: parts }, (_, k) => pieceName(slot, k + 1).toLowerCase()).join(', ')}): pick one in the picture with the Pieces tool to move or size it.`, { inline: true }),
        sel > 0 && slider('Size', e[3], [0.4, 2.5, 0.01], (v) => setPiece(slot, sel, [e[0], e[1], e[2], v], null), { key: `size${sel}`, hint: 'How big this piece is: 1 as it comes.', history: `${name}: ${pieceName(slot, sel).toLowerCase()} size` }),
        sel > 0 && moved[sel] !== undefined && buttons(button('Back to as it came', () => setPiece(slot, sel, null, `${name}: ${pieceName(slot, sel).toLowerCase()} as it came`))),
        Object.keys(moved).length > 0 && buttons(button('All pieces as they came', () => reset(HAIR, pieceKey(slot), `${name}: pieces as they came`))),
      ], { key: 'pieces' }),
      ![11, 12, 13].includes(slot) && section('Hairs', [
        num('Length (mm)', 'hairLen', 'How long its hairs stand from the head (drawn in layers up close: High and Ultra).'),
        num('Density', 'density', 'How thick they grow: 1 full, towards 0 sparse. Fewer grow at the hairline whatever this is.'),
        num('Curl', 'curl', 'How tightly they coil: 0 straight, 1 tight coils.'),
      ], { key: 'hairs' }),
      section('How common', [
        num('Weight', 'weight', `How often people get this style, against the other seven ${slot < 8 ? 'men\'s' : 'women\'s'} (0: never). The people dressed from now on: those already on the street keep theirs. It is everyone's, the people built here too.`),
        note(`Of the ${slot < 8 ? 'men' : 'women'}, about ${Math.round((100 * q.weight) / Math.max(0.01, [...Array(8).keys()].reduce((a, k) => a + hairNow((slot < 8 ? 0 : 8) + k).weight, 0)))}% wear it (where a cap or a head load allows).`, { inline: true }),
      ], { key: 'common' }),
      changed && buttons(button('Back to as it came', () => reset(HAIR, hairKey(slot), `${name}: back to as it came`), { title: 'This style\'s numbers as they came' })),
    ], { tone: 'plain', key: 'style' }),
    group('Everyone\'s hair', [
      section('Hair colours', [
        note('Everyone\'s hair is one of these four (the people built here too). The picture shows the one chosen below it.', { inline: true }),
        ...COLOUR_NAMES.map((label, k) => color(`${label}${colours[colourKey(k)] !== undefined ? ' •' : ''}`, hairColour(k), (v) => setDataStep(HAIR, colourKey(k), v, `Hair colour: ${label.toLowerCase()}`), { key: colourKey(k) })),
        Object.keys(colours).some((k) => /^c\d$/.test(k)) && buttons(button('Colours as they came', () => {
          const st = useEditor.getState(), e = st.entities[HAIR];
          if (!e) return;
          st.pushHistory('Hair colours as they came');
          st.updateEntity(HAIR, { data: Object.fromEntries(Object.entries(e.data).filter(([k]) => !/^c\d$/.test(k))) });
        })),
      ], { key: 'colours' }),
    ], { tone: 'plain', key: 'everyone', open: false }),
  ];
}

/** a palette's swatches: click one to change it, right-click to take it out, + to add one */
function Swatches({ k }: { k: number }) {
  const rec = useEditor((s) => s.entities[CLOTHING]?.data[paletteKey(k)]);
  const cols = parsePalette(rec as string | undefined, k);
  const name = PALETTES[k].name;
  const write = (next: string[], step: string | null) => (step ? setDataStep(CLOTHING, paletteKey(k), next.join(','), step) : setData(CLOTHING, paletteKey(k), next.join(',')));
  return (
    <div className="swatches" title={PALETTES[k].hint}>
      {cols.map((c, i) => (
        <label key={i} className="swatch" style={{ background: `#${c}` }} title={`#${c}: click to change; right-click to take it out`}
          onPointerDown={() => useEditor.getState().pushHistory(`${name}: a colour`)}
          onContextMenu={(e) => { e.preventDefault(); if (cols.length > 1) write(cols.filter((_, j) => j !== i), `${name}: a colour out`); }}>
          <input type="color" value={`#${c}`} onChange={(e) => write(cols.map((x, j) => (j === i ? e.target.value.slice(1).toLowerCase() : x)), null)} />
        </label>
      ))}
      <button type="button" className="swatch-add" title="Add a colour (a copy of the last: click it to change it)" onClick={() => write([...cols, cols[cols.length - 1]], `${name}: a colour added`)}>+</button>
    </div>
  );
}

/** what the street wears (a pack of version 7 on: src/npc/clothing.ts OUTFIT_KINDS): each outfit's share of its sex,
 *  and the men's share of the grown people */
function mixGroup(data: Record<string, unknown>) {
  const share = (name: string) => {
    const v = data[outfitKey(name)];
    return typeof v === 'number' ? v : OUTFIT_KINDS.find((o) => o.name === name)!.share;
  };
  const sex = (female: boolean) => {
    const list = OUTFIT_KINDS.filter((o) => o.female === female);
    const tot = list.reduce((a, o) => a + share(o.name), 0);
    const print = list.filter((o) => o.print).reduce((a, o) => a + share(o.name), 0);
    return section(female ? 'Women' : 'Men', [
      ...list.map((o) => slider(o.label, share(o.name), [0, 60, 1], (v) => setData(CLOTHING, outfitKey(o.name), v),
        { key: `k_${o.name}`, history: `${o.label}: share`, hint: `About ${Math.round((100 * share(o.name)) / Math.max(1, tot))}% of the ${female ? 'women' : 'men'} wear it${o.print ? ' (an African print)' : ''}. The people dressed from now on.` })),
      note(`African prints: ${Math.round((100 * print) / Math.max(1, tot))}% of the ${female ? 'women' : 'men'}.`, { inline: true }),
    ], { key: female ? 'mixF' : 'mixM' });
  };
  const changed = OUTFIT_KINDS.some((o) => data[outfitKey(o.name)] !== undefined) || data.men !== undefined;
  return group('What the street wears', [
    note('Each outfit\'s share of its sex, and how many of the grown people are men. Fewer suits away from offices, more shorts at the beach.', { inline: true }),
    slider('Men', typeof data.men === 'number' ? data.men : MEN_DEFAULT, [0, 1, 0.01], (v) => setData(CLOTHING, 'men', v),
      { key: 'men', history: 'Clothing: men\'s share', hint: 'The share of the grown people on the street who are men.' }),
    sex(false), sex(true),
    changed && buttons(button('Mix as it came', () => {
      const st = useEditor.getState(), e = st.entities[CLOTHING];
      if (!e) return;
      st.pushHistory('Clothing mix as it came');
      const keys = new Set([...OUTFIT_KINDS.map((o) => outfitKey(o.name)), 'men']);
      st.updateEntity(CLOTHING, { data: Object.fromEntries(Object.entries(e.data).filter(([k]) => !keys.has(k))) });
    })),
  ], { tone: 'plain', key: 'mix' });
}

function clothingItems(i: number): Items {
  const o = BODIES[i];
  const data = useEditor.getState().entities[CLOTHING]?.data ?? {};
  const label = `${o.label} (${o.female ? 'women' : 'men'}${o.own ? '' : ', built here'})`;
  return [
    group('This body', [
      section(label, [
        note(o.beach ? 'Worn at a beach only, by some of the women there.' : 'Who wears what on it is the street\'s mix below: an outfit goes to a body that can wear it.', { inline: true }),
        o.beach && slider('At the beach', Number(data.beach ?? BEACH_DEFAULT), [0, 1, 0.01], (v) => setData(CLOTHING, 'beach', v),
          { key: 'beach', history: 'Beach clothes: share', hint: 'The share of the people at a beach who wear it (it is never worn away from one).' }),
        o.skirt && slider('Skirt length', Number(data.skirt ?? SKIRT_DEFAULT), [0.6, 1.5, 0.01], (v) => setData(CLOTHING, 'skirt', v),
          { key: 'skirt', history: 'Dress: skirt length', hint: 'How far the skirt reaches from the waist, against each person\'s own length (the knee, below it, mid-calf, the ankle): 1 as made.' }),
      ], { key: 'outfit' }),
    ], { tone: 'plain', key: 'outfitGroup' }),
    mixGroup(data),
    group('Everyone\'s clothes', [
      section('Colours', [
        note('Everyone\'s clothes are dyed from these (the people built here too): each person one of a palette, a little lighter or darker. The people dressed from now on.', { inline: true }),
        ...PALETTES.map((p, k) => custom(`pal${k}`, () => (
          <div className="pal-row"><span className="pal-name" title={p.hint}>{p.name}{data[paletteKey(k)] !== undefined ? ' •' : ''}</span><Swatches k={k} /></div>
        ))),
        Object.keys(data).some((k) => k.startsWith('p_')) && buttons(button('Colours as they came', () => {
          const st = useEditor.getState(), e = st.entities[CLOTHING];
          if (!e) return;
          st.pushHistory('Clothing colours as they came');
          st.updateEntity(CLOTHING, { data: Object.fromEntries(Object.entries(e.data).filter(([k]) => !k.startsWith('p_'))) });
        })),
      ], { key: 'colours' }),
    ], { tone: 'plain', key: 'everyone' }),
  ];
}

const TABS: { tab: PeopleTab; label: string; off?: string }[] = [
  { tab: 'faces', label: 'Faces' }, { tab: 'hair', label: 'Hair' }, { tab: 'clothing', label: 'Clothing' },
];

/** whether the faces tab's picture wears its hairstyle (off as the window opens: the head's shape shows; kept while
 *  the window moves from face to face) */
let faceHair = false;

function Window({ tab, slot }: { tab: PeopleTab; slot: number }) {
  const faceRec = useEditor((s) => s.entities[FACES]?.data[faceKey(slot)]);
  const hairRec = useEditor((s) => s.entities[HAIR]?.data);
  const q = faceFrom(faceRec as number[] | undefined, slot);
  const h = hairFrom(hairRec?.[hairKey(slot)] as number[] | undefined, slot);
  // what the picture wears besides (the hair tab shows a face of the style's sex; the faces tab a style of the face's)
  const [look, setLook] = useState<PreviewLook>(() => defaultLook(slot));
  const [pictureFace, setPictureFace] = useState(() => hairLook(slot).face);
  const [showHair, setShowHair] = useState(faceHair);
  // the hair tab's tool on the picture (FaceStage: turn it, the fit's rings, the men's hairline, a style's pieces) and
  // the piece picked
  const [hairTool, setHairTool] = useState<HairTool>('turn');
  const [piece, setPieceSel] = useState(0);
  const toolDrag = useRef(false);
  useEffect(() => { setPieceSel(0); }, [slot, tab]);
  const [styles, setStyles] = useState<{ man: string[]; woman: string[] } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const stage = useRef<FaceStage | null>(null);
  const [ready, setReady] = useState(false);
  const man = slot < 8;

  useEffect(() => {
    if (tab === 'hair') { const hl = hairLook(slot); setPictureFace((f) => ((f < 8) === man ? f : hl.face)); setLook((l) => ({ ...l, style: slot % 8 })); }
  }, [tab, slot]);
  useEffect(() => { if (tab === 'faces') setLook(defaultLook(slot)); }, [tab, man]);

  useEffect(() => {
    if (!canvas.current) return;
    let st: FaceStage;
    try { st = new FaceStage(canvas.current, root()); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); return; }
    stage.current = st;
    st.ready().then(() => setReady(true)).catch((e: unknown) => setErr(e instanceof Error ? e.message : String(e)));
    import('../facePreview').then((m) => m.styleNames(root())).then(setStyles).catch(() => {});
    return () => { st.dispose(); stage.current = null; setReady(false); };
  }, []);

  // (a hairstyle can stand well above the head: the picture starts further out on the hair tab)
  useEffect(() => { if (stage.current) { stage.current.zoom = tab === 'hair' ? 0.78 : 1; draw(); } }, [tab, ready]);
  const count = tab === 'clothing' ? BODIES.length : 16;
  const clothRec = useEditor((s) => s.entities[CLOTHING]?.data);
  const out = tab === 'clothing' ? BODIES[Math.min(slot, BODIES.length - 1)] : null;
  const [wear, setWear] = useState<{ top: string; bottom: string } | null>(null);
  useEffect(() => { if (out) { const l = outfitLook(slot).look; setWear({ top: l.top, bottom: l.bottom ?? '#23324e' }); setPictureFace(out.female ? 8 : 0); } }, [tab, slot]);
  // (the built people are not in the picture: the woman or the man of the Sketchfab people in the nearest outfit)
  const kitFor = (o: typeof BODIES[number]) => (o.own ? o.name : o.female ? (/dress|skirt|kaba/.test(o.name) ? 'lp_f_dress' : 'lp_f_casual') : 'lp_m_tee');
  const shownFace = tab === 'faces' ? slot : pictureFace;
  const draw = () => {
    const st = stage.current, b = box.current;
    if (!st || !b || !ready) return;
    st.framing = tab === 'clothing' ? 'body' : 'head';
    st.tool = tab !== 'hair' || (hairTool === 'line' && !man) || (hairTool === 'pieces' && !pieceCentres(slot).length) ? 'turn' : hairTool;
    st.selected = tab === 'hair' ? piece : 0;
    // (a drag shows as it goes, kept as one step when it is let go)
    st.hooks = {
      fit: (key, v, done) => {
        const r = HAIR_RANGES[key], val = +Math.min(r[1], Math.max(r[0], v)).toFixed(3);
        if (done) changeHair(slot, key, val, `${hairName(slot)}: ${key}`); else { setHair(slot, { ...hair(slot), [key]: val }); draw(); }
      },
      line: (knots, done) => { if (done) setDataStep(HAIR, LINE_KEY, knots, 'Men\'s hairline'); else { setHairLine(knots); draw(); } },
      pick: (id) => setPieceSel(id),
      move: (id, e, done) => {
        const cur = { ...pieces(slot), [id]: e };
        if (done) setPiece(slot, id, e, `${hairName(slot)}: ${pieceName(slot, id).toLowerCase()} moved`); else { setPieces(slot, cur); draw(); }
      },
    };
    const lk = tab === 'hair' ? { ...look, style: slot % 8 } : tab === 'clothing' && out ? { ...look, ...(wear ?? {}), outfit: kitFor(out), style: (out.female ? 4 : 1) } : { ...look, bald: !showHair };
    st.draw(shownFace, tab === 'faces' ? q : face(shownFace), lk, Math.max(64, b.clientWidth), Math.max(64, b.clientHeight));
  };
  useEffect(draw);
  useEffect(() => {
    const ro = new ResizeObserver(() => draw());
    if (box.current) ro.observe(box.current);
    return () => ro.disconnect();
  }, [ready, slot, tab, look, faceRec, hairRec, clothRec, pictureFace, wear, showHair, hairTool, piece]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      e.stopPropagation();
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); openPeople(tab, (slot + count - 1) % count); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); openPeople(tab, (slot + 1) % count); }
    };
    addEventListener('keydown', key, true);
    return () => removeEventListener('keydown', key, true);
  }, [slot, tab, count]);

  const drag = useRef<{ x: number; turn: number } | null>(null);
  const down = (e: React.PointerEvent) => {
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    const st = stage.current, b = box.current;
    if (st && b) {
      const r = b.getBoundingClientRect();
      if (st.down(e.clientX - r.left, e.clientY - r.top, r.width, r.height)) { toolDrag.current = true; draw(); return; }
    }
    drag.current = { x: e.clientX, turn: stage.current?.turn ?? 0 };
  };
  const move = (e: React.PointerEvent) => {
    if (toolDrag.current && stage.current && box.current) {
      const r = box.current.getBoundingClientRect();
      stage.current.move(e.clientX - r.left, e.clientY - r.top, r.width, r.height);
      return;
    }
    if (!drag.current || !stage.current) return;
    stage.current.turn = drag.current.turn + (e.clientX - drag.current.x) * 0.01;
    draw();
  };
  const up = () => {
    if (toolDrag.current) { toolDrag.current = false; stage.current?.up(); draw(); }
    drag.current = null;
  };
  const wheel = (e: React.WheelEvent) => {
    if (!stage.current) return;
    stage.current.zoom = Math.max(0.5, Math.min(2.2, stage.current.zoom * Math.exp(-e.deltaY * 0.0015)));
    draw();
  };

  const faceChanged = faceRec !== undefined && JSON.stringify(q) !== JSON.stringify(FACE_DEFAULTS[slot]);
  const hairChanged = hairRec?.[hairKey(slot)] !== undefined && JSON.stringify(h) !== JSON.stringify(HAIR_DEFAULTS[slot]);
  const items = tab === 'hair' ? hairItems(slot, h, hairChanged, piece) : tab === 'clothing' ? clothingItems(Math.min(slot, BODIES.length - 1)) : faceItems(slot, q, faceChanged);
  const tools: { id: HairTool; label: string; hint: string }[] = [
    { id: 'turn', label: 'Turn', hint: 'Drag to turn the head' },
    { id: 'fit', label: 'Fit', hint: 'Rings round the hair: drag a point on the orange one out or in for its width (at the sides) and depth (front and back), on the blue one for its height (and, for hair that hangs, how far it hangs)' },
    ...(man ? [{ id: 'line' as const, label: 'Hairline', hint: 'The men\'s hairline as a path on the head: drag its points (the two sides move together)' }] : []),
    ...(pieceCentres(slot).length ? [{ id: 'pieces' as const, label: 'Pieces', hint: 'Click a piece of the style (a bun, the ponytail, a loc) to pick it, drag it to move it; size it in the panel' }] : []),
  ];
  const styleList = styles ? (man ? styles.man : styles.woman) : [];
  const title = tab === 'hair' ? hairName(slot) : out ? `${out.label} (${out.female ? 'women' : 'men'})` : faceName(slot);
  const faceSex = out ? !out.female : man;

  return (
    <div className="fmod clay" role="dialog" aria-modal="true" aria-label="People">
      <header className="fmod-title">
        <h2><Icon name="face" size={18} /> People <span className="fmod-name">{title}</span></h2>
        <div className="fmod-tabs" role="tablist">
          {TABS.map((t) => (
            <button key={t.tab} type="button" role="tab" aria-selected={t.tab === tab} className={t.tab === tab ? 'on' : ''} disabled={!!t.off} title={t.off}
              onClick={() => openPeople(t.tab, slot)}>{t.label}</button>
          ))}
        </div>
        <p>{tab === 'hair'
          ? 'The sixteen hairstyles: their shape on the Sketchfab people, and how common each is. A change shows on all who wear it as you make it; Save keeps it.'
          : tab === 'clothing'
            ? 'The street\'s outfits and the colours everyone\'s clothes are dyed from. How common, prints and colours: the people dressed from now on; the skirt at once. Save keeps it.'
            : 'Everyone in the street wears one of these sixteen faces. A change shows on all who wear it as you make it; Save keeps it.'} ← → the next, Esc to close.</p>
      </header>
      <button type="button" className="bgrid-x fmod-x" title="Close (Esc)" aria-label="Close" onClick={close}><Icon name="x" size={20} /></button>
      <aside className="fmod-lib">
        {tab === 'hair' ? <HairCards selected={slot} onPick={openHair} /> : tab === 'clothing' ? <OutfitCards selected={slot} onPick={openClothing} /> : <FaceCards selected={slot} onPick={openFaces} />}
      </aside>
      <div className="fmod-stage" ref={box} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onWheel={wheel}>
        <canvas ref={canvas} />
        {!ready && <div className="fmod-wait">{err ? `The people could not be loaded: ${err}` : 'Loading the people…'}</div>}
        <div className="fmod-look" onPointerDown={(e) => e.stopPropagation()}>
          <label title="The picture's skin only: in the game each person has their own">
            <span>Skin</span>
            <input type="range" min={0} max={1} step={0.01} value={look.skin} onChange={(e) => setLook({ ...look, skin: Number(e.target.value) })} />
          </label>
          {tab === 'faces' ? (
            <>
              <label title="Show the picture with a hairstyle (off: the bare head, its shape all in view)">
                <input type="checkbox" checked={showHair} onChange={(e) => { faceHair = e.target.checked; setShowHair(faceHair); }} />
                <span>Show hair</span>
              </label>
              <label title="The picture's hairstyle only: in the game each person has their own">
                <span>Hair</span>
                <select value={look.style} disabled={!showHair} onChange={(e) => setLook({ ...look, style: Number(e.target.value) })}>
                  {styleList.map((n, i) => <option key={n} value={i}>{n}</option>)}
                </select>
              </label>
            </>
          ) : (
            <label title="The picture's face only">
              <span>Face</span>
              <select value={pictureFace} onChange={(e) => setPictureFace(Number(e.target.value))}>
                {[...Array(8).keys()].map((k) => { const f = (faceSex ? 0 : 8) + k; return <option key={f} value={f}>{faceName(f)}</option>; })}
              </select>
            </label>
          )}
          {tab === 'clothing' && wear && (
            <>
              <label title="The picture's top only: in the game each person's is one of its palette"><span>Top</span>
                <input type="color" value={wear.top} onChange={(e) => setWear({ ...wear, top: e.target.value })} /></label>
              <label title="The picture's bottom only"><span>Bottom</span>
                <input type="color" value={wear.bottom} onChange={(e) => setWear({ ...wear, bottom: e.target.value })} /></label>
            </>
          )}
          {tab === 'hair' && (
            <div className="fmod-tools" role="radiogroup" aria-label="Picture tool">
              {tools.map((t) => (
                <button key={t.id} type="button" role="radio" aria-checked={(tools.some((x) => x.id === hairTool) ? hairTool : 'turn') === t.id}
                  className={(tools.some((x) => x.id === hairTool) ? hairTool : 'turn') === t.id ? 'on' : ''} title={t.hint} onClick={() => setHairTool(t.id)}>{t.label}</button>
              ))}
            </div>
          )}
          <label title="The picture's hair colour only: in the game each person has one of the four">
            <span>Colour</span>
            <select value={look.hair} onChange={(e) => setLook({ ...look, hair: Number(e.target.value) })}>
              {COLOUR_NAMES.map((c, i) => <option key={c} value={i}>{c}</option>)}
            </select>
          </label>
          <span className="fmod-hint">drag to turn, wheel to come closer</span>
        </div>
      </div>
      <aside className="fmod-ctl">
        <Panel body items={items} />
      </aside>
    </div>
  );
}

