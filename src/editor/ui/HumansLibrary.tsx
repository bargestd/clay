// The people viewer (Kobina, 23 Oct 2026: "the assets browser had a coming soon for cars and full body humans. let's add
// the full body humans section and make a preview modal like the vehicle one and use it to preview the walkings"): the
// street's people as cards (the Assets panel's Full-body people) and a window over the editor like the vehicles' one:
// the people at the left, the person large in the middle as the game draws them (src/editor/peoplePreview.ts), moving in
// the clip chosen at the right: Mixamo's walks, starts, stops, turns and runs (tools/npc/mixamo_bake.mjs), the head-load
// walks baked here (tools/npc/gait_bake.mjs), spiderbench's idles and talk. What they wear in the picture is the
// picture's only. Esc or the close button close it; ← → the next person, ↑ ↓ the next clip, Space pauses. The camera
// orbits on a left drag, pans on a right or middle one, comes closer on the wheel; F frames them again. The toolbox under
// the picture is the vehicles window's: the camera's two tools, and for the main character the transform tools. As the
// vehicles window, the modes at the top right with undo, redo and Save (Kobina, 18 Nov 2026: "currently we can only edit
// their clothing. let's make that the clothes view/mode and add the modes for rigging, posing, and animations preview"):
// Clothes (the main character's garments sized by their rings; a street person's look), Rig (the skeleton over the
// body, a picked bone's share of the body in colours, and on the main character a brush that paints it: src/editor/rig),
// Pose (a bone turned by the gizmo or its numbers, a hand, a foot or the hips dragged, poses kept by name) and
// Animations (the clips, with a frame's slider and steps). Tab goes to the next mode.
import { Component, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { create } from 'zustand';
import { useEditor } from '@sculptor/state/store';
import { Icon, registerIcon, type IconProps } from '@sculptor/ui/icons';
import { ChevronLeft, ChevronRight, FlipHorizontal2, Scan, Shirt, SportShoe } from 'lucide-react';
import { host } from '../host';
import { CAMERA_TOOLS, TRANSFORM_TOOLS, gizmoMode, toolCursor } from '../gizmo';
import { useHoldGame } from '../hold';
import * as THREE from 'three';
import { PeopleStage, DEFAULT_LOOK, type BodyInfo, type ClipInfo, type PersonLook } from '../peoplePreview';
import { heroOff, heroRings, heroShirt, heroShirts, heroWholes, onRings, ringDef, ringEdit, type HeroShirt, type RingEdit } from '../../npc/heroRings';
import { Panel } from './panel/Panel';
import { UndoRedo } from './HistoryMenu';
import { ViewGizmo, type GizmoKey, type ViewGizmoDriver } from './ViewGizmo';
import { saveAll } from '../actions';
import { openAdam } from '../human/clay';
import { button, buttons, check, color, custom, group, note, row, section, select, slider, sub, toggle, type Items } from './panel/items';
import { B, BONES, CONTROL, CONTROLS, PARENT, add as vadd, sub as vsub, type V3 } from '../../npc/pose';
import { onHeroWeights, staleWeights } from '../../npc/heroRig';
import { LIMB, boneTitle, childrenOf, controlTurns, copySide, isRest, jointOf, mirrorPose, poseFingers, poseMatrices, poseOf, poseTurns, reachTo, restPose, restTails, setBoneWorld,
  turnLabels, type PoseData } from '../rig/skeleton';
import { RIG_ROW, poseNowOf, rowPose, rowPoses, writePose, writePoses, writeWeights } from '../rig/poseRow';
import { WeightBrush, boneShares, type BrushMode } from '../rig/paint';
import { BRUSH_MODES, BoneTree, MODES, POSE_TOOLS, RIG_TOOLS, SavedPoses, Transport, WeightScale, type Mode, type ModeTool } from './peopleModes';
import { poseItems } from './poseItems';
import './carsLibrary.css';
import './humansLibrary.css';

const root = () => `${host().dataRoot}npc/`;

// ---- what the pack has: its people (for the cards, from people.json alone: no model is read until the window opens)
interface Variant { name: string; female?: boolean; own?: boolean }
const useBodies = create<{ list: BodyInfo[] | null; failed: string }>(() => ({ list: null, failed: '' }));
let asked = false;
function loadBodies(): void {
  if (asked) return;
  asked = true;
  fetch(`${root()}people.json`).then((r) => r.json() as Promise<{ variants: Variant[] }>)
    .then((m) => {
      // (the simulation's order: the people built here, then the Sketchfab people: src/npc/assets.ts loadPeople)
      const built = m.variants.filter((v) => !v.own).slice(0, 8), own = m.variants.filter((v) => v.own).slice(0, 4);
      useBodies.setState({ list: [...built, ...own].map((v, index) => ({ index, name: v.name, female: !!v.female, own: !!v.own })) });
    })
    .catch((e: unknown) => useBodies.setState({ failed: e instanceof Error ? e.message : String(e) }));
}

/** a person's name as the pack has it (m_tee, lp_f_dress) as words */
const WORDS: Record<string, string> = { tee: 'T-shirt', shirt: 'shirt', shorts: 'shorts', office: 'office wear', dress: 'dress', casual: 'top and trousers', kaba: 'kaba and slit',
  skirt: 'blouse and skirt', beach: 'beachwear', suit: 'suit', sport: 'sportswear' };
export function bodyTitle(b: { name: string; female: boolean; own: boolean }): string {
  const parts = b.name.replace(/^lp_/, '').split('_').slice(1);
  const what = parts.map((p) => WORDS[p] ?? p).join(' ');
  return `${b.female ? 'Woman' : 'Man'}${what ? `, ${what}` : ''}`;
}

// ---- the window's state: who is shown (null: shut), and what is kept from one opening to the next
const useOpen = create<{ body: number | null; mode: Mode | null }>(() => ({ body: null, mode: null }));
/** the window opened on a person (`mode`: in that mode; none: the one it was last in) */
export const openOldPeople = (body: number, mode?: Mode) => useOpen.setState(mode ? { body, mode } : { body });
/** (Kobina, 6 Dec 2026: Adam's window "should completely replace the editor window": every way into the People
 *  window, the Assets cards, the main character's clothes and rig rows, opens Adam's instead) */
export const openPeople = (_body?: number, _mode?: Mode) => openAdam();
const close = () => useOpen.setState({ body: null, mode: null });
const kept = { clip: 'walk', look: { ...DEFAULT_LOOK } as PersonLook, rate: 1, moving: true, lib: true, ctl: true };

// ---- the main character (Kobina, 31 Oct 2026: "make the clothing for the hero editable ... when I select the hero in
// the people editor, show me rings around his clothing for sizing the clothing in those areas"): a card of his own; in
// the window, his clothes' rings, picked by a click or in the panel, sized by the panel's numbers or the gizmo; a garment
// picked whole is moved, turned and sized as one (src/npc/heroRings.ts wholes). The numbers go to the Main character's
// clothes row (src/editor/modules/heroClothes.tsx): undone, redone and saved as the
// editor's are, and the game's clothes move with them
export const HERO_BODY = -2;
const HERO_CARD: BodyInfo = { index: HERO_BODY, name: 'hero', female: false, own: true };
/** the row his rings' numbers live in (src/editor/modules/heroClothes.tsx HERO_CLOTHES) */
const HERO_ROW = 'heroClothes';
/** his garments and their rings as the window names them (a pair's two sides are one ring: tools/npc/hero/rings.py),
 *  each whole first */
const GARMENTS: { id: string; title: string; rings: [string, string, string][] }[] = [
  { id: 'pants', title: 'Trousers', rings: [['whole', 'Whole', 'The trousers as one: moved, turned and sized together'], ['waist', 'Waist', 'Round the waistband'], ['hip', 'Hips', 'Round the seat, between the waist and the thighs'],
    ['thigh', 'Thigh', 'Between the hip and the knee'], ['knee', 'Knee', 'At the knee'],
    ['shin', 'Shin', 'Between the knee and the foot'], ['foot', 'Foot', 'The hem, on the shoe']] },
  { id: 'tee', title: 'Shirt', rings: [['whole', 'Whole', 'The shirt as one: moved, turned and sized together (each shirt has its own sizes)'], ['neck', 'Neck', 'The collar'], ['chest', 'Armpits and chest', 'Across the chest at the armpits'],
    ['belly', 'Belly', 'Between the chest and the waist'], ['waist', 'Waist', 'The hem'], ['sleeve_top', 'Sleeve top', 'Where the sleeve meets the shoulder'], ['sleeve_end', 'Sleeve end', 'The sleeve\'s hem']] },
  { id: 'hat', title: 'Hat', rings: [['whole', 'Whole', 'The hat as one: moved, turned and sized together'], ['top', 'Top', 'The crown\'s top'], ['bottom', 'Bottom', 'Where the crown meets the brim']] },
  { id: 'shoes', title: 'Shoes', rings: [['whole', 'Whole', 'A shoe as one: moved, turned and sized together (the pair alike, mirrored, or one side)'], ['front', 'Front', 'Over the toes'], ['middle', 'Middle', 'Round the middle of the foot'], ['opening', 'Foot opening', 'Where the foot goes in']] },
];
/** the toolbox's tools (src/editor/gizmo.ts: the vehicles window's, with their icons, keys and cursors): the transform
 *  tools for his rings, the camera's for everyone */
type Tool = 'select' | 'move' | 'rotate' | 'scale' | 'orbit' | 'pan' | 'paint';
const CAMERA = new Set<Tool>(['orbit', 'pan']);
/** what his clothes' sizing keeps from one opening to the next */
const heroKept = { garment: 'pants', ring: 'whole', alike: true, side: 'l' as 'l' | 'r', rings: true };
/** what the window keeps from one opening to the next (Kobina, 18 Nov 2026: Clothes, and "the modes for rigging, posing,
 *  and animations preview"): its mode, each mode's tool, the bone picked, whether each mode shows the bones, the Rig's
 *  colours and stance, the brush, whether the feet stay as the hips are moved */
const modeKept = { mode: null as Mode | null, tools: { clothes: 'move', rig: 'select', pose: 'rotate', anim: 'orbit' } as Record<Mode, Tool>, bone: null as number | null,
  bones: { clothes: false, rig: true, pose: true, anim: false } as Record<Mode, boolean>, weights: true, inPose: false, plant: true,
  brush: { mode: 'add' as BrushMode, radius: 0.05, strength: 0.25, mirror: false, through: true } };
/** (the body at rest: one pose for every render) */
const REST = restPose();
/** the poses a pose can start from */
const STARTS: { name: string; hint: string; pose: PoseData }[] = [
  { name: 'At rest', hint: 'As modelled: standing, the arms down', pose: restPose() },
  { name: 'T pose', hint: 'The arms straight out to the sides', pose: { v: { armOutL: 84, armOutR: 84 }, t: {}, at: [0, 0, 0] } },
  { name: 'A pose', hint: 'The arms half way out', pose: { v: { armOutL: 40, armOutR: 40 }, t: {}, at: [0, 0, 0] } },
];
/** the controls a pose here is made with: the turns and the fingers (a body's size and its bones' lengths are the car
 *  editor's driver's), the fingers only for hands that have them */
const POSE_KEYS = CONTROLS.filter((c) => c.kind === 'turn').map((c) => c.key);
const FINGER_KEYS = CONTROLS.filter((c) => c.kind === 'curl' || c.kind === 'spread').map((c) => c.key);

// his garments' icons, in lucide's manner where lucide has none (trousers, his bucket hat), and the rings'
const Trousers = ({ size = 16, color = 'currentColor', strokeWidth = 2, className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M6.5 3h11l1.5 18h-5l-2-12-2 12H5z" /><path d="M6.2 6.5h11.6" />
  </svg>
);
const BucketHat = ({ size = 16, color = 'currentColor', strokeWidth = 2, className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M7 15 8.3 7.6A2 2 0 0 1 10.3 6h3.4a2 2 0 0 1 2 1.6L17 15" /><path d="M2.5 16.5c3.5 2.6 15.5 2.6 19 0-2.6-1.3-5.8-1.8-9.5-1.8s-6.9.5-9.5 1.8z" />
  </svg>
);
const Rings = ({ size = 16, color = 'currentColor', strokeWidth = 2, className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className}>
    <ellipse cx="12" cy="5" rx="7" ry="2" /><ellipse cx="12" cy="12" rx="8" ry="2.2" /><ellipse cx="12" cy="19" rx="7" ry="2" />
  </svg>
);
registerIcon('hero.pants', Trousers);
registerIcon('hero.tee', Shirt);
registerIcon('hero.hat', BucketHat);
registerIcon('hero.shoes', SportShoe);
registerIcon('hero.whole', Scan);
registerIcon('hero.mirror', FlipHorizontal2);
registerIcon('hero.rings', Rings);
registerIcon('hero.prev', ChevronLeft);
registerIcon('hero.next', ChevronRight);

/** a garment's rings and its whole */
const ringsOf = (garment: string, ring: string) => [...heroRings(), ...heroWholes()].filter((r) => r.garment === garment && r.ring === ring);
/** the rings a pick is: a pair's two sides, or the one side; a ring of no side */
function ringIds(garment: string, ring: string, alike: boolean, side: 'l' | 'r'): string[] {
  const ids = ringsOf(garment, ring);
  if (ids.length <= 1 || alike) return ids.map((r) => r.id);
  return ids.filter((r) => r.side === side).map((r) => r.id);
}
/** a ring's numbers written (both sides of a pair alike); no undo step (the caller opened one) */
function writeRings(ids: string[], e: RingEdit): void {
  const st = useEditor.getState(), cur = st.entities[HERO_ROW];
  if (!cur) return;
  const data = { ...cur.data };
  for (const id of ids) data[id] = e.slice();
  st.updateEntity(HERO_ROW, { data });
}
/** a garment put on or taken off (the row's `off`: the garments he has off, by commas), one undo step */
function wear(garment: string, on: boolean, title: string): void {
  const st = useEditor.getState(), cur = st.entities[HERO_ROW];
  if (!cur) return;
  const now = new Set(typeof cur.data.off === 'string' ? cur.data.off.split(',').filter(Boolean) : []);
  if (on ? !now.has(garment) : now.has(garment)) return;
  st.pushHistory(`Main character: ${title.toLowerCase()} ${on ? 'on' : 'off'}`);
  if (on) now.delete(garment); else now.add(garment);
  const data = { ...cur.data };
  if (now.size) data.off = [...now].join(','); else delete data.off;
  st.updateEntity(HERO_ROW, { data });
}
/** the shirt he wears changed (the row's `shirt`), one undo step: the next or the one before, round the list */
function stepShirt(k: number): void {
  const st = useEditor.getState(), cur = st.entities[HERO_ROW], all = heroShirts();
  if (!cur || all.length < 2) return;
  const now = heroShirt(), next = all[((now ? all.indexOf(now) : 0) + k + all.length) % all.length];
  st.pushHistory(`Main character: the ${next.title.toLowerCase()}`);
  st.updateEntity(HERO_ROW, { data: { ...cur.data, shirt: next.id } });
}
/** a garment's rings and wholes (every garment's: none named) */
const heroAll = (garment?: string) => [...heroRings(), ...heroWholes()].filter((x) => !garment || x.garment === garment).map((x) => x.id);
/** rings back as made, one undo step */
function resetRings(ids: string[], label: string): void {
  const st = useEditor.getState(), cur = st.entities[HERO_ROW];
  if (!cur || !ids.some((id) => id in cur.data)) return;
  st.pushHistory(label);
  const data = { ...cur.data };
  for (const id of ids) delete data[id];
  st.updateEntity(HERO_ROW, { data });
}

/** the people as cards: a click opens the window on one */
export function HumanCards() {
  useEffect(() => { loadBodies(); }, []);
  const list = useBodies((s) => s.list), failed = useBodies((s) => s.failed);
  if (failed) return <p className="veh-note">The people could not be read: {failed}</p>;
  if (!list) return <p className="veh-note">Reading the people…</p>;
  return (
    <div className="face-cards">
      <div>
        <h4>Main character</h4>
        <div className="face-grid veh-grid"><Card b={HERO_CARD} on={false} onPick={openPeople} /></div>
      </div>
      {[false, true].map((own) => (
        <div key={String(own)}>
          <h4>{own ? 'Sketchfab people' : 'Built here'}</h4>
          <div className="face-grid veh-grid">
            {list.filter((b) => b.own === own).map((b) => <Card key={b.index} b={b} on={false} onPick={openPeople} />)}
          </div>
        </div>
      ))}
    </div>
  );
}

function Card({ b, on, onPick }: { b: BodyInfo; on: boolean; onPick: (index: number) => void }) {
  const hero = b.index === HERO_BODY;
  return (
    <button type="button" className={`face-card veh-card ppl-card ${on ? 'on' : ''}`} onClick={() => onPick(b.index)}
      title={hero ? 'The main character: the player in the game\n\nClick to size his clothes by their rings, and see him move'
        : `${bodyTitle(b)} (${b.name})\n\nClick to see them walk, run, start, stop and turn as the game draws them`}>
      <span className="face-card-wait"><Icon name="streetlife" size={22} /></span>
      <span className="face-card-name">{hero ? 'Main character' : bodyTitle(b)}</span>
      {hero ? <span className="face-card-sub">The player</span> : b.own && <span className="face-card-sub">Sketchfab</span>}
    </button>
  );
}

export function HumansModal() {
  const body = useOpen((s) => s.body);
  const editing = useEditor((s) => s.editing);
  // (the game held still under it: src/editor/hold.ts)
  useHoldGame('people', body !== null && editing);
  if (body === null || !editing) return null;
  return <Guard><Window body={body} /></Guard>;
}

/** (a fault in the window shows here and closes with it, instead of taking the editor down) */
class Guard extends Component<{ children: ReactNode }, { err: string | null }> {
  override state = { err: null as string | null };
  static getDerivedStateFromError(e: unknown) { return { err: e instanceof Error ? e.message : String(e) }; }
  override render() {
    if (!this.state.err) return this.props.children;
    return (
      <div className="fmod clay" role="dialog" aria-label="People">
        <header className="fmod-title"><h2><Icon name="streetlife" size={18} /> People</h2><p>The viewer failed: {this.state.err}</p></header>
        <button type="button" className="bgrid-x fmod-x" title="Close" aria-label="Close" onClick={() => { this.setState({ err: null }); close(); }}><Icon name="x" size={20} /></button>
      </div>
    );
  }
}

// the clips as the right panel groups them (a name not here goes under Standing)
const GROUPS: [string, string[]][] = [
  ['Walks', ['walk', 'walkF', 'walkStroll', 'walkHurry', 'walkBrisk', 'walkFQuick', 'walkFBrisk', 'walkOld', 'walkPhone', 'walkPhoneF', 'walkCarry', 'walkLoad']],
  ['Starts and stops', ['walkStart', 'walkStop', 'walkStartF', 'walkStopF']],
  ['Turns', ['walkTurnL', 'walkTurnR', 'walkTurn180']],
  ['Runs', ['jog', 'run', 'runFast', 'sprint', 'runF', 'runPlay']],
];
const TITLES: Record<string, string> = {
  walk: 'Walk', walkF: 'Woman\'s walk', walkStroll: 'Stroll', walkBrisk: 'Brisk walk', walkFBrisk: 'Woman\'s brisk walk', walkOld: 'Old man\'s walk', walkFQuick: 'Woman\'s quick steps', walkHurry: 'Quick steps',
  walkPhone: 'Texting', walkPhoneF: 'Woman texting', walkCarry: 'Head load', walkLoad: 'Head load, hand up', walkStart: 'Start', walkStop: 'Stop', walkStartF: 'Woman\'s start',
  walkStopF: 'Woman\'s stop', walkTurnL: 'Turn left', walkTurnR: 'Turn right', walkTurn180: 'Turn round', jog: 'Jog', run: 'Run', runFast: 'Fast run', sprint: 'Quick run',
  runF: 'Woman\'s run', runPlay: 'Child at play', idle: 'Idle', idleShift: 'Idle, shifting', idleHip: 'Hand on hip', idlePockets: 'Hands in pockets', idleCrossed: 'Arms crossed',
  talk: 'Talking', talk2: 'Talking 2', listen: 'Listening', phone: 'On the phone', wave: 'Waving',
};
const MADE: Record<string, string> = { mixamo: 'Mixamo motion capture, retargeted (tools/npc/mixamo_bake.mjs)', gait: 'Baked from spiderbench\'s gait for this rig (tools/npc/gait_bake.mjs)',
  spiderbench: 'spiderbench\'s own clip' };
const LIB_W = 260, CTL_W = 320, GAP = 10, EDGE = 18, RAIL = 36;
/** the view gizmo's bubbles here (Kobina, 1 Nov 2026: "also add the xyz view gizmo"): the person's axes, X their left, Y
 *  up, Z their front */
const GIZMO_TITLES: Record<GizmoKey, string> = {
  'x+': 'From their left (+X)', 'x-': 'From their right (−X)', 'y+': 'From above (+Y), facing up the picture',
  'y-': 'From under (−Y), facing up the picture', 'z+': 'From the front (+Z)', 'z-': 'From behind (−Z)', home: 'Reset the view: the whole person, as at first',
};
/** where a click on a bubble turns the camera round them and tilts it: level from the sides, front and back */
const GIZMO_TO: Record<Exclude<GizmoKey, 'home'>, [number, number]> = {
  'x+': [Math.PI / 2, 0], 'x-': [-Math.PI / 2, 0], 'z+': [0, 0], 'z-': [Math.PI, 0], 'y+': [0, 1.5], 'y-': [0, -1.5],
};

function Window({ body }: { body: number }) {
  const list = useBodies((s) => s.list);
  const canvas = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const stage = useRef<PeopleStage | null>(null);
  const [ready, setReady] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [clips, setClips] = useState<ClipInfo[]>([]);
  const [clip, setClipState] = useState(kept.clip);
  const [look, setLookState] = useState<PersonLook>(kept.look);
  const [rate, setRateState] = useState(kept.rate);
  const [moving, setMovingState] = useState(kept.moving);
  const [playing, setPlaying] = useState(true);
  const [lib, setLib] = useState(kept.lib);
  const [ctl, setCtl] = useState(kept.ctl);
  const [stats, setStats] = useState({ tris: 0, calls: 0, speed: 0 });
  const setClip = (c: string) => { kept.clip = c; setClipState(c); };
  const setLook = (l: PersonLook) => { kept.look = l; setLookState(l); };
  const setRate = (r: number) => { kept.rate = r; setRateState(r); };
  const setMoving = (m: boolean) => { kept.moving = m; setMovingState(m); };
  const isHero = body === HERO_BODY;
  const b = isHero ? HERO_CARD : list?.find((x) => x.index === body) ?? null;
  // the main character's sizing: View or Edit, the garment and ring picked, a pair's sides alike or one side, the gizmo's
  // tool, every ring shown or the picked ones alone. In Edit he stands in his rest pose, where the rings stand
  const [heroReady, setHeroReady] = useState(false);
  const asked = useOpen((s) => s.mode);
  const [mode, setModeState] = useState<Mode>(() => asked ?? modeKept.mode ?? (body === HERO_BODY ? 'clothes' : 'anim'));
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const [garment, setGarmentState] = useState(heroKept.garment);
  const [ring, setRingState] = useState(heroKept.ring);
  const [alike, setAlikeState] = useState(heroKept.alike);
  const [side, setSideState] = useState(heroKept.side);
  const [toolOf, setToolOf] = useState(modeKept.tools);
  const tool = toolOf[mode];
  const [showRings, setShowRingsState] = useState(heroKept.rings);
  const [hover, setHover] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [, setTick] = useState(0);
  // ---- Rig and Pose: the pose being made and the poses kept (the Rig and poses row: src/editor/rig/poseRow.ts), the
  // bone picked and the one under the pointer, what is shown, the brush
  const rigData = useEditor((s) => s.entities[RIG_ROW]?.data);
  const pose = rowPose(rigData), savedPoses = rowPoses(rigData);
  const [bone, setBoneState] = useState<number | null>(modeKept.bone);
  const setBone = (b: number | null) => { modeKept.bone = b; setBoneState(b); };
  const boneRef = useRef(bone);
  boneRef.current = bone;
  const [hoverBone, setHoverBone] = useState<number | null>(null);
  const [showBones, setShowBonesState] = useState(modeKept.bones);
  const setShowBones = (v: boolean) => { modeKept.bones = { ...modeKept.bones, [mode]: v }; setShowBonesState(modeKept.bones); };
  const [showWeights, setShowWeightsState] = useState(modeKept.weights);
  const setShowWeights = (v: boolean) => { modeKept.weights = v; setShowWeightsState(v); };
  const [inPose, setInPoseState] = useState(modeKept.inPose);
  const setInPose = (v: boolean) => { modeKept.inPose = v; setInPoseState(v); };
  const [plant, setPlantState] = useState(modeKept.plant);
  const setPlant = (v: boolean) => { modeKept.plant = v; setPlantState(v); };
  const plantRef = useRef(plant);
  plantRef.current = plant;
  const [brush, setBrushState] = useState(modeKept.brush);
  const setBrush = (o: Partial<typeof modeKept.brush>) => { modeKept.brush = { ...modeKept.brush, ...o }; setBrushState(modeKept.brush); };
  const brushRef = useRef(brush);
  brushRef.current = brush;
  const [clipAt, setClipAt] = useState({ f: 0, len: 1 });
  const [weightsTick, setWeightsTick] = useState(0);
  const painter = useRef<WeightBrush | null>(null);
  const [paintReady, setPaintReady] = useState(false);
  const painting = useRef(false);
  /** the body shown's skeleton at rest, and how much of the body each bone moves (after it is shown) */
  const [rest, setRest] = useState<ArrayLike<number> | null>(null);
  const [shares, setShares] = useState<{ count: Uint32Array; sum: Float32Array; nv: number; painted: number } | null>(null);
  const [fingered, setFingered] = useState(false);
  // (Clothes on him is the sizing of his garments: he stands at rest, where the rings stand)
  const edit = isHero && mode === 'clothes';
  const posing = mode === 'rig' || mode === 'pose';
  const setMode = (m: Mode) => { modeKept.mode = m; setModeState(m); };
  // (opened in a mode by name, as his clothes' row's button does)
  useEffect(() => { if (asked) { setMode(asked); useOpen.setState({ mode: null }); } }, [asked]);
  const setGarment = (g: string) => { heroKept.garment = g; setGarmentState(g); const rs = GARMENTS.find((x) => x.id === g)?.rings ?? []; if (!rs.some((r) => r[0] === ring)) { heroKept.ring = 'whole'; setRingState('whole'); } };
  const setRing = (r: string) => { heroKept.ring = r; setRingState(r); };
  const setAlike = (v: boolean) => { heroKept.alike = v; setAlikeState(v); };
  const setSide = (v: 'l' | 'r') => { heroKept.side = v; setSideState(v); };
  const setTool = (v: Tool) => { modeKept.tools = { ...modeKept.tools, [mode]: v }; setToolOf(modeKept.tools); };
  // (each mode's own tools: the transform tools for his clothes, a bone's pick and the brush in Rig, pick, move and turn
  // in Pose; the camera's everywhere)
  const modeTools: readonly ModeTool[] = mode === 'clothes' ? (isHero ? TRANSFORM_TOOLS : []) : mode === 'rig' ? RIG_TOOLS : mode === 'pose' ? POSE_TOOLS : [];
  const tl: Tool = CAMERA.has(tool) || (modeTools.some((x) => x.id === tool) && !(tool === 'paint' && !isHero)) ? tool : posing ? 'select' : 'orbit';
  const setShowRings = (v: boolean) => { heroKept.rings = v; setShowRingsState(v); };
  const worn = useEditor((s) => s.entities[HERO_ROW]?.data);
  // (the garments he has off: the gizmo leaves one)
  const offKey = typeof worn?.off === 'string' ? worn.off : '';
  const dirty = useEditor((s) => s.dirty);
  // (his clothes, the poses and his weights as they were when the window opened: shutting it with them changed and not
  // saved asks first)
  const atOpen = useRef<string | null>(null);
  atOpen.current ??= JSON.stringify([worn ?? {}, rigData ?? {}]);
  // (a shirt's rings are its own: the pick is the worn one's)
  const shirtKey = typeof worn?.shirt === 'string' ? worn.shirt : '';
  const picked = useMemo(() => (heroReady ? ringIds(garment, ring, alike, side) : []), [heroReady, garment, ring, alike, side, shirtKey]);
  const pickedRef = useRef<string[]>([]);
  pickedRef.current = picked;

  useEffect(() => { loadBodies(); }, []);
  useEffect(() => {
    if (!canvas.current) return;
    let st: PeopleStage;
    try { st = new PeopleStage(canvas.current, root()); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); return; }
    stage.current = st;
    // (for scripted checks: tools/editor and the like)
    if (import.meta.env.DEV) (window as unknown as { __peopleStage?: PeopleStage }).__peopleStage = st;
    // (a stage already shut, as development's double mount leaves one, says nothing)
    st.ready().then(() => { if (stage.current === st) { setClips(st.clips); setReady(true); } }).catch((e: unknown) => { if (stage.current === st) setErr(e instanceof Error ? e.message : String(e)); });
    let n = 0;
    st.start(() => ({ w: Math.max(64, box.current?.clientWidth ?? 64), h: Math.max(64, box.current?.clientHeight ?? 64) }), () => {
      // (the numbers under the picture, a few times a second)
      if (++n % 10 === 0) setStats((o) => (o.tris === st.drawn.tris && o.calls === st.drawn.calls && Math.abs(o.speed - st.speedNow()) < 0.01 ? o : { ...st.drawn, speed: st.speedNow() }));
      // (the clip's frame, for the Animations' slider)
      if (modeRef.current === 'anim' && n % 3 === 0) { const fr = st.frameNow(); setClipAt((o) => (Math.abs(o.f - fr.f) < 0.02 && o.len === fr.len ? o : fr)); }
    });
    return () => { st.dispose(); stage.current = null; setReady(false); };
  }, []);
  useEffect(() => {
    const st = stage.current;
    if (!ready || !st) return;
    if (body === HERO_BODY) st.showHero().then(() => setHeroReady(true)).catch((e: unknown) => setErr(e instanceof Error ? e.message : String(e)));
    else { st.show(body); setHeroReady(false); }
  }, [ready, body]);
  // ---- Rig and Pose. The body holds the pose (in Rig it stands at rest unless "Stand in the pose"); else it plays
  const shownAs = mode === 'pose' || (mode === 'rig' && inPose) ? pose : REST;
  useEffect(() => {
    const st = stage.current;
    if (!st || !ready || (isHero && !heroReady)) return;
    st.setBodyMode(posing ? 'pose' : 'clip');
    if (posing) st.setPose(poseMatrices(st.restOf(), shownAs), st.hasFingers() ? poseFingers(shownAs) : null);
    setRest(st.restOf());
    setFingered(st.hasFingers());
  }, [ready, heroReady, isHero, body, posing, shownAs]);
  // the bones over the body, the picked one and the gizmo on it (the tool's: shown whether the bones are or not), and
  // in Rig the body in the picked bone's colours
  const bonesOn = mode !== 'clothes' && showBones[mode];
  const movable = bone !== null && (bone === B.hips || !!LIMB[BONES[bone]]);
  useEffect(() => {
    const st = stage.current;
    if (!st || !ready) return;
    st.skeleton.visible = bonesOn;
    st.skeleton.picked = posing ? bone : null;
    st.skeleton.hover = mode === 'clothes' ? null : hoverBone;
    st.skeleton.attach(mode === 'pose' && bone !== null ? (tl === 'rotate' ? 'rotate' : tl === 'move' && movable ? 'translate' : null) : null);
    st.rigView.value = mode === 'rig' && showWeights && bone !== null ? 1 : 0;
    st.rigBone.value = bone ?? -1;
    if (mode !== 'rig' || tl !== 'paint') st.showBrush(null);
  }, [ready, mode, bonesOn, posing, bone, hoverBone, tl, movable, showWeights]);
  // the gizmo's drag on a bone: one undo step, the pose written as it goes. A turn turns the bone about its joint; a
  // move carries a hand or a foot, its arm or leg solved to reach, or the hips, the feet staying where they stand
  useEffect(() => {
    const st = stage.current;
    if (!st || !ready) return;
    const g = st.skeleton.gizmo;
    let from: { pose: PoseData; joint: V3; feet: [V3, V3] } | null = null;
    const dragging = (e: { value: unknown }) => {
      const b = boneRef.current;
      if (!e.value || b === null) { from = null; return; }
      useEditor.getState().pushHistory(`Pose: ${boneTitle(b).toLowerCase()} ${g.mode === 'rotate' ? 'turned' : 'moved'}`);
      const p = poseNowOf(), r = st.restOf(), m = poseMatrices(r, p);
      from = { pose: p, joint: jointOf(m, r, b), feet: [jointOf(m, r, B.footL), jointOf(m, r, B.footR)] };
    };
    const change = () => {
      const b = boneRef.current;
      if (!g.dragging || !from || b === null) return;
      const got = st.skeleton.read(), r = st.restOf();
      let p = from.pose;
      if (g.mode === 'rotate') p = setBoneWorld(p, poseMatrices(r, p), b, got.turn);
      else if (b === B.hips) {
        p = { ...p, at: vadd(p.at, vsub(got.at, from.joint)) };
        if (plantRef.current) { p = reachTo(p, r, B.footL, from.feet[0]); p = reachTo(p, r, B.footR, from.feet[1]); }
      } else p = reachTo(p, r, b, got.at);
      writePose(p, null);
    };
    g.addEventListener('dragging-changed', dragging);
    g.addEventListener('objectChange', change);
    return () => { g.removeEventListener('dragging-changed', dragging); g.removeEventListener('objectChange', change); };
  }, [ready]);
  // the main character's weight brush (his light level fetched with it: each stroke makes its weights too)
  useEffect(() => {
    const st = stage.current, h = st?.hero;
    if (!st || !heroReady || !isHero || !h) return;
    let wb: WeightBrush;
    try { wb = new WeightBrush(h, root()); } catch { return; }
    painter.current = wb;
    let live = true;
    const done = () => { if (live) setPaintReady(true); };
    void wb.ready().then(done, done);
    return () => { live = false; wb.dispose(); painter.current = null; setPaintReady(false); };
  }, [heroReady, isHero]);
  useEffect(() => onHeroWeights(() => setWeightsTick((k) => k + 1)), []);
  // (how much of the body each bone moves: counted when Rig shows it and when the weights change)
  useEffect(() => {
    const st = stage.current, w = mode === 'rig' && ready && (!isHero || heroReady) ? st?.weights() : null;
    setShares(w ? { ...boneShares(w.si, w.sw, w.nv), nv: w.nv, painted: isHero ? painter.current?.painted() ?? 0 : 0 } : null);
  }, [mode, body, ready, heroReady, isHero, weightsTick, paintReady]);
  // (his rings shown and picked, the gizmo on the picked one; redrawn as their numbers change)
  useEffect(() => onRings(() => setTick((k) => k + 1)), []);
  useEffect(() => {
    const st = stage.current;
    if (!st) return;
    st.heroRest.value = edit ? 1 : 0;
    st.rings.visible = edit && heroReady;
    st.rings.showAll = showRings;
    st.rings.hover = hover;
    st.rings.garment = garment;
    st.rings.picked = picked;
    st.rings.refresh();
    st.rings.attach(edit ? gizmoMode(tool) : null);
  }, [edit, heroReady, showRings, hover, garment, picked, tool, offKey]);
  // the gizmo's drag: one undo step, the ring's numbers written as it goes
  useEffect(() => {
    const st = stage.current;
    if (!st || !heroReady) return;
    const g = st.rings.gizmo;
    const dragging = (e: { value: unknown }) => {
      if (!e.value) return;
      const r = ringDef(pickedRef.current[0]), g = GARMENTS.find((x) => x.id === r?.garment);
      useEditor.getState().pushHistory(r?.ring === 'whole' && g ? `Main character: the whole ${g.title.toLowerCase()}` : 'Main character: a ring');
    };
    const change = () => { if (!g.dragging) return; const e = st.rings.read(); if (e) writeRings(pickedRef.current, e); };
    g.addEventListener('dragging-changed', dragging);
    g.addEventListener('objectChange', change);
    return () => { g.removeEventListener('dragging-changed', dragging); g.removeEventListener('objectChange', change); };
  }, [heroReady]);
  useEffect(() => { if (ready) stage.current?.play(clip); }, [ready, clip]);
  useEffect(() => {
    const st = stage.current;
    if (!st) return;
    st.look = look; st.rate = rate; st.moving = moving; st.playing = playing;
    st.inset = { l: lib ? GAP + LIB_W + GAP : 0, r: ctl ? GAP + CTL_W + GAP : 0 };
  }, [look, rate, moving, playing, lib, ctl, ready]);

  // the keys: Esc shuts it, ← → the next person, ↑ ↓ the next clip, Space pauses (taken before the editor sees them)
  const order = useMemo(() => {
    const named = GROUPS.flatMap(([, ns]) => ns).filter((n) => clips.some((c) => c.name === n));
    return [...named, ...clips.map((c) => c.name).filter((n) => !named.includes(n))];
  }, [clips]);
  // (shut, asking first where his clothes, the poses or his weights changed and are not saved)
  const shut = () => {
    const st = useEditor.getState();
    if (st.dirty && JSON.stringify([st.entities[HERO_ROW]?.data ?? {}, st.entities[RIG_ROW]?.data ?? {}]) !== atOpen.current) setAsking(true);
    else close();
  };
  // (the clip put at a frame, held there)
  const seekTo = (f: number) => { setPlaying(false); stage.current?.seek(f); };
  /** a frame on or back from the one showing (the stage's own count: the slider's lags a frame or two) */
  const stepFrame = (d: number) => { const fr = stage.current?.frameNow(); if (fr) seekTo((Math.floor(fr.f) + d + fr.len) % fr.len); };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (asking) return;
      if ((e.target as HTMLElement)?.closest?.('input, select, textarea')) return;
      const step = (k: number) => { if (!list?.length) return; const i = list.findIndex((x) => x.index === body); openPeople(list[(i + k + list.length) % list.length].index); };
      const next = (k: number) => { const i = order.indexOf(clip); if (order.length) setClip(order[(i + k + order.length) % order.length]); };
      const t = [...modeTools, ...CAMERA_TOOLS].find((x) => x.key === e.key.toLowerCase());
      if (t && !e.metaKey && !e.ctrlKey && !e.altKey) { if (!(t.id === 'paint' && !isHero)) setTool(t.id as Tool); e.preventDefault(); e.stopPropagation(); return; }
      if (e.key === 'f' || e.key === 'F' || e.key === 'Home') { stage.current?.home(); e.preventDefault(); e.stopPropagation(); return; }
      // (Tab: the next mode, with Shift the one before)
      if (e.key === 'Tab' && !e.metaKey && !e.ctrlKey) {
        const i = MODES.findIndex((m) => m.id === mode);
        setMode(MODES[(i + (e.shiftKey ? -1 : 1) + MODES.length) % MODES.length].id);
        e.preventDefault(); e.stopPropagation();
        return;
      }
      // ([ and ]: the brush's reach)
      if ((e.key === '[' || e.key === ']') && mode === 'rig') {
        setBrush({ radius: Math.max(0.01, Math.min(0.15, Math.round(brushRef.current.radius * (e.key === ']' ? 1.2 : 1 / 1.2) * 1000) / 1000)) });
        e.preventDefault(); e.stopPropagation();
        return;
      }
      // (, and .: a frame back, a frame on)
      if ((e.key === ',' || e.key === '.') && mode === 'anim') {
        stepFrame(e.key === '.' ? 1 : -1);
        e.preventDefault(); e.stopPropagation();
        return;
      }
      // (Esc lets the picked bone go before it shuts the window)
      if (e.key === 'Escape') { if (posing && bone !== null) setBone(null); else shut(); }
      else if (e.key === 'ArrowRight') step(1);
      else if (e.key === 'ArrowLeft') step(-1);
      else if (e.key === 'ArrowDown' && mode === 'anim') next(1);
      else if (e.key === 'ArrowUp' && mode === 'anim') next(-1);
      else if (e.key === ' ' && mode === 'anim') setPlaying((p) => !p);
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    addEventListener('keydown', key, true);
    return () => removeEventListener('keydown', key, true);
  }, [list, body, order, clip, edit, asking, mode, bone, isHero, posing, toolOf]);

  // the view gizmo (the main editor's, src/editor/ui/ViewGizmo.tsx) over this camera: a drag goes round them as the
  // picture's does, a click turns to look along an axis over 0.35 s, the middle frames them again
  const gizmo = useMemo<ViewGizmoDriver>(() => {
    let anim: { turn0: number; turn1: number; tilt0: number; tilt1: number; t: number; at: [number, number] } | null = null;
    const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
    return {
      titles: GIZMO_TITLES,
      axes: (out) => stage.current?.axesInView(out) ?? out.identity(),
      frames: (cb) => {
        let id = 0, last = performance.now();
        const f = (now: number) => {
          const dt = Math.min(0.1, (now - last) / 1000), st = stage.current;
          last = now;
          // (the turn of a click, unless the camera was moved some other way meanwhile)
          if (anim && st && (st.turn !== anim.at[0] || st.tilt !== anim.at[1])) anim = null;
          if (anim && st) {
            anim.t = Math.min(1, anim.t + dt / 0.35);
            const k = ease(anim.t);
            st.turn = anim.turn0 + (anim.turn1 - anim.turn0) * k;
            st.tilt = anim.tilt0 + (anim.tilt1 - anim.tilt0) * k;
            anim.at = [st.turn, st.tilt];
            if (anim.t >= 1) anim = null;
          }
          cb(dt);
          id = requestAnimationFrame(f);
        };
        id = requestAnimationFrame(f);
        return () => cancelAnimationFrame(id);
      },
      drag: (dx, dy) => {
        const st = stage.current;
        if (!st) return;
        anim = null;
        st.turn -= dx * 0.01;
        st.tilt = Math.max(-1.5, Math.min(1.5, st.tilt + dy * 0.006));
      },
      look: (key) => {
        const st = stage.current;
        if (!st) return;
        if (key === 'home') { anim = null; st.home(); return; }
        const [turn1, tilt1] = GIZMO_TO[key];
        anim = { turn0: st.turn, turn1: st.turn + Math.atan2(Math.sin(turn1 - st.turn), Math.cos(turn1 - st.turn)), tilt0: st.tilt, tilt1, t: 0, at: [st.turn, st.tilt] };
      },
    };
  }, []);

  // the camera, an orbit camera (Kobina, 31 Oct 2026: "use the orbit icon and have full control. I should be able to
  // fully pan with right click drag"): a left drag goes round them and over and under them (pans with the Pan tool), a
  // right or middle drag pans across the picture, the wheel comes closer, F frames them again. With a transform tool a
  // left click picks a ring and a left drag off the gizmo still orbits, as in the vehicles window. The cursor is the
  // tool's, and the camera's while it moves
  const drag = useRef<{ x: number; y: number; turn: number; tilt: number; how: 'orbit' | 'pan'; moved: boolean } | null>(null);
  /** a point of the page as a point of the picture (-1 .. 1 both ways) */
  const ndcOf = (x: number, y: number): THREE.Vector2 => {
    const r = canvas.current?.getBoundingClientRect() ?? new DOMRect(0, 0, 1, 1);
    return new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
  };
  /** the weight brush at a point of the page: its circle on him there, and (a stroke begun or under way) a dab of the
   *  picked bone; false where it is off him or no bone is picked */
  const paintAt = (x: number, y: number, shift: boolean, start: boolean): boolean => {
    const st = stage.current, wb = painter.current, drawn = st?.heroDrawn(), b = boneRef.current, o = brushRef.current;
    if (!st || !wb || !drawn) return false;
    const h = wb.hit(st.rayAt(ndcOf(x, y)), st.bonesNow, drawn);
    // (Shift takes away where the brush adds)
    const how: BrushMode = shift && o.mode === 'add' ? 'sub' : o.mode;
    st.showBrush(h?.at ?? null, h?.normal, o.radius, how === 'sub');
    if (!h || b === null) return false;
    if (start) { wb.begin(); painting.current = true; }
    if (painting.current) wb.dab(h.at, h.part, { ...o, bone: b, mode: how });
    return true;
  };
  const press = useRef<{ x: number; y: number } | null>(null);
  const [camMove, setCamMove] = useState<'orbit' | 'pan' | null>(null);
  const down = (e: React.PointerEvent) => {
    const st = stage.current;
    if (!st) return;
    // (the gizmo's own drag, which its own listener on the canvas began first: not the camera's)
    if (st.rings.gizmo.dragging || st.skeleton.gizmo.dragging) return;
    // (the weight brush: a press on him paints; off him, a drag is the camera's. Ctrl or ⌘ and a click picks a bone)
    if (e.button === 0 && mode === 'rig' && tl === 'paint' && !e.ctrlKey && !e.metaKey && paintAt(e.clientX, e.clientY, e.shiftKey, true)) {
      (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
      return;
    }
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    const how = e.button === 1 || e.button === 2 || (e.button === 0 && tl === 'pan') ? 'pan' : 'orbit';
    drag.current = { x: e.clientX, y: e.clientY, turn: st.turn, tilt: st.tilt, how, moved: false };
    press.current = e.button === 0 && !CAMERA.has(tl) ? { x: e.clientX, y: e.clientY } : null;
    if (e.button === 1) e.preventDefault();
  };
  // (the ring under the pointer, a frame at most, in Edit while nothing is dragged)
  const hoverAt = useRef<{ x: number; y: number; shift?: boolean } | null>(null);
  const hoverRaf = useRef(0);
  const move = (e: React.PointerEvent) => {
    const st = stage.current, d = drag.current;
    if (painting.current) { paintAt(e.clientX, e.clientY, e.shiftKey, false); return; }
    // (Rig and Pose: the bone under the pointer, or with the brush its circle on him)
    if (st && !d && posing && !st.skeleton.gizmo.dragging && !CAMERA.has(tl)) {
      hoverAt.current = { x: e.clientX, y: e.clientY, shift: e.shiftKey };
      hoverRaf.current ||= requestAnimationFrame(() => {
        hoverRaf.current = 0;
        const q = hoverAt.current, s2 = stage.current;
        if (!q || !s2 || !canvas.current) return;
        if (tl === 'paint') { paintAt(q.x, q.y, !!q.shift, false); return; }
        const id = s2.skeleton.gizmo.axis ? null : s2.skeleton.pick(ndcOf(q.x, q.y), s2.view);
        setHoverBone((o) => (o === id ? o : id));
      });
    }
    if (st && !d && edit && !st.rings.gizmo.dragging) {
      hoverAt.current = { x: e.clientX, y: e.clientY };
      hoverRaf.current ||= requestAnimationFrame(() => {
        hoverRaf.current = 0;
        const q = hoverAt.current, s2 = stage.current, cv = canvas.current;
        if (!q || !s2 || !cv) return;
        const r = cv.getBoundingClientRect();
        const id = s2.rings.gizmo.axis ? null : s2.rings.pick(new THREE.Vector2(((q.x - r.left) / r.width) * 2 - 1, -((q.y - r.top) / r.height) * 2 + 1), s2.view);
        setHover((o) => (o === id ? o : id));
      });
    }
    if (!st || !d) return;
    if (!d.moved) {
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 4) return;
      d.moved = true;
      setCamMove(d.how);
    }
    if (d.how === 'pan') { st.panBy(e.movementX, e.movementY); return; }
    st.turn = d.turn - (e.clientX - d.x) * 0.01;
    // (over them and under them, short of straight up and down, where the camera's up would flip)
    st.tilt = Math.max(-1.5, Math.min(1.5, d.tilt + (e.clientY - d.y) * 0.006));
  };
  const up = (e: React.PointerEvent) => {
    // (a stroke done: what it painted kept, as one undo step)
    if (painting.current) {
      painting.current = false;
      const wb = painter.current, b = boneRef.current;
      if (wb?.changed && b !== null) writeWeights(wb.patches(), `Main character: ${boneTitle(b).toLowerCase()}'s weights painted`);
      return;
    }
    drag.current = null;
    setCamMove(null);
    // (a click, not a drag: the ring under it picked)
    const p = press.current, st = stage.current, cv = canvas.current;
    press.current = null;
    if (!p || !st || !cv || Math.hypot(e.clientX - p.x, e.clientY - p.y) > 4) return;
    // (Rig and Pose: the bone under it picked; off every bone, none is, unless the brush is held)
    if (posing) {
      const id = st.skeleton.pick(ndcOf(e.clientX, e.clientY), st.view);
      if (id !== null || tl !== 'paint') setBone(id);
      return;
    }
    if (!edit) return;
    const r = cv.getBoundingClientRect();
    const id = st.rings.pick(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), st.view);
    const hit = heroRings().find((x) => x.id === id);
    if (!hit) return;
    setGarment(hit.garment);
    setRing(hit.ring);
    if (hit.side) setSide(hit.side);
  };
  const wheel = (e: React.WheelEvent) => { const st = stage.current; if (st) st.zoom = Math.max(0.3, Math.min(14, st.zoom * Math.exp(-e.deltaY * 0.0015))); };

  // ---- the panel: the clip and its numbers, the clips, how it plays, how they are dressed
  const c = clips.find((x) => x.name === clip) ?? null;
  const strideK = 1;
  const loop = !!c && (!c.kind || c.kind === 'loop');
  const speed = c && c.stride > 0 ? c.stride * 30 / c.len * strideK : 0;
  const steps = c && loop && c.cycles ? (2 * c.cycles * 30 * 60) / c.len : 0;
  const clipButton = (name: string) => {
    const x = clips.find((k) => k.name === name);
    if (!x) return null;
    return (
      <button key={name} type="button" className={`ppl-chip ${clip === name ? 'on' : ''}`} onClick={() => setClip(name)}
        title={`${TITLES[name] ?? name} (${name}): ${x.len} frames${x.src ? `\nMixamo: ${x.src}` : ''}\n${MADE[x.made] ?? x.made}`}>
        {TITLES[name] ?? name}{x.made === 'mixamo' && <span className="ppl-chip-tag">mocap</span>}
      </button>
    );
  };
  const grouped = new Set(GROUPS.flatMap(([, ns]) => ns));
  const standing = clips.map((x) => x.name).filter((n) => !grouped.has(n));
  // ---- the main character's panel in Edit: his garments as tiles, the part of one picked (the whole first, then its
  // rings), its numbers, and back as made; a garment or a part changed from as made has a dot
  const gar = GARMENTS.find((x) => x.id === garment) ?? GARMENTS[0];
  const rdef = gar.rings.find((x) => x[0] === ring) ?? gar.rings[0];
  const paired = ringsOf(garment, rdef[0]).length > 1;
  const whole = rdef[0] === 'whole';
  const what = whole ? `the whole ${gar.id === 'shoes' ? 'shoe' : gar.title.toLowerCase()}` : rdef[1].toLowerCase();
  const ed = picked.length ? ringEdit(picked[0]) : null;
  const changed = (ids: string[]) => !!worn && ids.some((id) => id in worn);
  const num = (label: string, k: number, [lo, hi, step]: [number, number, number], scale: number, unit: string, hint: string) =>
    ed && slider(`${label} (${unit})`, Math.round((ed[k] ?? 1) * scale * 100) / 100, [lo, hi, step], (v) => { const e = ringEdit(picked[0]); e[k] = v / scale; writeRings(picked, e); },
      { hint, history: `Main character: ${what} ${label.toLowerCase()}` });
  const tools = (list: readonly ModeTool[]) => list.map((x) => {
    // (the brush is the main character's only)
    const off = x.id === 'paint' && !isHero;
    return (
      <button key={x.id} type="button" className={`tool ${tl === x.id ? 'tool-active' : ''}`} title={off ? 'Only the main character\'s weights are painted here' : x.label} aria-pressed={tl === x.id}
        disabled={off} onClick={() => setTool(x.id as Tool)}>
        <Icon name={x.icon ?? x.id} />
      </button>
    );
  });
  // (each tile picks its garment; its box puts it on or takes it off: Kobina, 1 Nov 2026, "toggle an outfit item on off
  // (maybe with a checkbox in the icons)")
  const offNow = heroOff();
  const wearing = (
    <div className="hero-wear" role="radiogroup" aria-label="Garment">
      {GARMENTS.map((x) => {
        const ch = changed(heroAll(x.id)), worn = !offNow.has(x.id);
        return (
          <div key={x.id} className={`hero-tile ${worn ? '' : 'off'}`}>
            <button type="button" role="radio" aria-checked={garment === x.id} className={garment === x.id ? 'on' : ''} onClick={() => setGarment(x.id)}
              title={`${x.title}${worn ? '' : ': off'}${ch ? ': changed from as made' : ''}`}>
              <Icon name={`hero.${x.id}`} size={22} /><span>{x.title}</span>{ch && <i className="hero-dot" />}
            </button>
            <label className="hero-worn" title={worn ? `He wears the ${x.title.toLowerCase()}: untick to take ${x.id === 'pants' || x.id === 'shoes' ? 'them' : 'it'} off` : `Off: tick to put ${x.id === 'pants' || x.id === 'shoes' ? 'them' : 'it'} on`}>
              <input type="checkbox" checked={worn} aria-label={`${x.title} worn`} onChange={(e) => wear(x.id, e.target.checked, x.title)} />
            </label>
          </div>
        );
      })}
    </div>
  );
  // (his shirts, one at a time: the chevrons go to the one before and the next, and he wears it at once (Kobina, 1 Nov
  // 2026: "make the changable. previewable using left right chevrons in the clothing area"))
  const shirts = heroShirts(), shirt: HeroShirt | undefined = heroShirt();
  const shirtAt = shirt ? shirts.indexOf(shirt) : -1;
  const shirtBar = shirts.length > 1 && (
    <div className="hero-shirt" role="group" aria-label="Shirt">
      <button type="button" className="hero-step" title={`The shirt before: the ${shirts[(shirtAt - 1 + shirts.length) % shirts.length].title.toLowerCase()}`}
        aria-label="The shirt before" onClick={() => stepShirt(-1)}><Icon name="hero.prev" size={16} /></button>
      <button type="button" className="hero-shirt-name" title={`He wears the ${shirt?.title.toLowerCase() ?? 'shirt'}: click to size it`} onClick={() => setGarment('tee')}>
        <Icon name="hero.tee" size={15} /><span>{shirt?.title ?? 'Shirt'}</span><small>{shirtAt + 1} of {shirts.length}</small>
      </button>
      <button type="button" className="hero-step" title={`The next shirt: the ${shirts[(shirtAt + 1) % shirts.length].title.toLowerCase()}`}
        aria-label="The next shirt" onClick={() => stepShirt(1)}><Icon name="hero.next" size={16} /></button>
    </div>
  );
  const parts = (
    <div className="ppl-chips" role="radiogroup" aria-label="Part">{gar.rings.map(([id, title, hint]) => (
      <button key={id} type="button" role="radio" aria-checked={rdef[0] === id} className={`ppl-chip ${rdef[0] === id ? 'on' : ''}`} title={hint} onClick={() => setRing(id)}>
        {id === 'whole' && <Icon name="hero.whole" size={13} />}{title}{changed(ringsOf(garment, id).map((r) => r.id)) && <i className="hero-dot" />}
      </button>
    ))}</div>
  );
  const sizing: Items = whole ? [
    sub('Place', [
      num('Height', 0, [-30, 30, 0.1], 100, 'cm', 'Up or down'),
      num('Across', 1, [-20, 20, 0.1], 100, 'cm', gar.id === 'shoes' ? 'Out to his side, or in' : 'To his left or right'),
      num('Front and back', 2, [-20, 20, 0.1], 100, 'cm', 'Forward or back'),
    ]),
    sub('Turn', [
      num('Tilt forward', 3, [-45, 45, 0.5], 1, '°', 'Tipped forward or back'),
      num('Turn', 4, [-180, 180, 0.5], 1, '°', 'Turned about the upright'),
      num('Tilt sideways', 5, [-45, 45, 0.5], 1, '°', 'Tipped to a side'),
    ]),
    sub('Size', [
      num('Size', 6, [30, 200, 1], 100, '%', 'All of it, larger or smaller (the gizmo\'s yellow cube)'),
      num('Width', 7, [30, 200, 1], 100, '%', 'Side to side'),
      num('Length', 9, [30, 200, 1], 100, '%', 'Top to bottom'),
      num('Depth', 8, [30, 200, 1], 100, '%', 'Front to back'),
    ]),
  ] : [
    sub('Place', [
      // (a shoe's front and middle rings stand across the foot: their length is along it)
      garment === 'shoes' && rdef[0] !== 'opening' ? num('Along the foot', 0, [-10, 10, 0.1], 100, 'cm', 'Towards the toe or the heel')
        : num('Height', 0, [-20, 20, 0.1], 100, 'cm', 'Up or down along the garment (along the arm on a sleeve)'),
      num('Across', 1, [-15, 15, 0.1], 100, 'cm', 'To his side (out on a sleeve or a leg)'),
      num('Front and back', 2, [-15, 15, 0.1], 100, 'cm', 'Forward or back'),
    ]),
    sub('Turn', [
      num('Tilt forward', 3, [-60, 60, 0.5], 1, '°', 'Tipped forward or back, about its side-to-side line'),
      num('Turn', 4, [-180, 180, 0.5], 1, '°', 'Turned about the garment\'s length'),
      num('Tilt sideways', 5, [-60, 60, 0.5], 1, '°', 'Tipped to a side, about its front-to-back line'),
    ]),
    sub('Size', [
      num('Size', 6, [30, 250, 1], 100, '%', 'Wider and deeper alike (the gizmo\'s yellow cube)'),
      num('Width', 7, [30, 250, 1], 100, '%', 'Side to side'),
      num('Depth', 8, [30, 250, 1], 100, '%', 'Front to back'),
    ]),
  ];
  const heroItems: Items = [
    section('His clothes', [
      custom('wear', () => wearing),
      shirtBar && custom('shirt', () => shirtBar),
      offNow.has(garment) && note(`${gar.title} off: tick ${garment === 'pants' || garment === 'shoes' ? 'their' : 'its'} box to put ${garment === 'pants' || garment === 'shoes' ? 'them' : 'it'} on again. ${garment === 'pants' || garment === 'shoes' ? 'Their' : 'Its'} sizes are kept.`, { inline: true }),
      custom('parts', () => parts),
      note(rdef[2]),
    ]),
    section(`${gar.title} · ${whole ? 'whole' : rdef[1].toLowerCase()}${paired ? (alike ? ', both sides' : side === 'l' ? ', his left' : ', his right') : ''}`,
      ed ? sizing : [note(heroReady ? 'Nothing picked.' : 'Loading him…')]),
    section('As made', [
      changed(heroAll()) ? buttons(
        changed(picked) && button(whole ? 'This whole' : 'This ring', () => resetRings(picked, `Main character: ${what} as made`), { title: `${what[0].toUpperCase()}${what.slice(1)} back as made` }),
        changed(heroAll(garment)) && button(gar.title, () => resetRings(heroAll(garment), `Main character: ${gar.title.toLowerCase()} as made`), { title: `Every ring of the ${gar.title.toLowerCase()} and its whole back as made` }),
        button('Everything', () => resetRings(heroAll(), 'Main character: his clothes as made'), { title: 'All his clothes back as made' }),
      ) : note('His clothes are as made.', { inline: true }),
      note('Pick a garment, then Whole or one of its rings (or click a ring in the picture), and size it here or with the gizmo (the toolbox: Move M, Turn R, Stretch S; the yellow cube sizes all of it). View plays his clips in what you made; Save keeps it for the game.', { tone: 'tip' }),
    ], { open: false }),
  ];

  // (a pose made of the clip's frame showing now, and Pose opened on it)
  const fromFrame = () => {
    const st = stage.current, m = st?.clipBones();
    if (!st || !m) return;
    writePose(poseOf(m, st.restOf()), `Pose: from ${(TITLES[clip] ?? clip).toLowerCase()}`);
    setMode('pose');
  };
  const animItems: Items = [
    isHero && note('His clothes as sized in Clothes: he plays the clips in them, as the game draws him.', { tone: 'tip' }),
    section('Clip', [
      c ? row('Clip', `${TITLES[c.name] ?? c.name} (${c.name})`) : note('Loading the clips…'),
      c && row('Made', MADE[c.made] ?? c.made),
      c?.src && row('Mixamo', c.src),
      c && row('Length', `${c.len} frames, ${(c.len / 30).toFixed(2)} s`),
      c && speed > 0 && (loop ? row('Speed', `${speed.toFixed(2)} m/s at its own pace; ${c.stride.toFixed(2)} m a cycle`)
        : row('Carries', `${c.stride.toFixed(2)} m over it${c.kind === 'turn' && c.turn ? `, turning ${Math.abs(c.turn).toFixed(0)}° ${c.turn > 0 ? 'left' : 'right'}` : ''}`)),
      c && steps > 0 && row('Steps', `${steps.toFixed(0)} a minute at its own pace (${(steps * rate).toFixed(0)} as played)`),
      note('In the game a clip is played at the person\'s own speed against the clip\'s, so the feet keep to the ground: the pace below does the same here.', { tone: 'tip' }),
    ]),
    ...GROUPS.map(([title, names]) => group(title, [custom(title, () => <div className="ppl-chips">{names.map(clipButton)}</div>)], { tone: 'plain', key: title })),
    standing.length > 0 && group('Standing', [custom('standing', () => <div className="ppl-chips">{standing.map(clipButton)}</div>)], { tone: 'plain', key: 'standing', open: false }),
    section('Play', [
      toggle('Playing', playing, setPlaying, { hint: 'Space' }),
      slider('Pace', rate, [0.25, 2, 0.05], setRate, { hint: 'Against the clip\'s own: a person walking faster than the clip plays it faster' }),
      toggle('Ground moves', moving, setMoving, { hint: 'The floor goes by at the clip\'s speed (off: on the spot)' }),
      toggle('Bones', showBones.anim, setShowBones, { hint: 'The skeleton over the body as it moves' }),
      button('Pose from this frame', fromFrame, { title: 'The frame showing now as the pose in Pose: to start a pose from, or to see his clothes and weights in' }),
    ]),
  ];
  // (Clothes on a street person: how the picture's is dressed)
  const lookItems: Items = [
    section('Look', [
      slider('Skin', look.skin, [0, 1, 0.01], (v) => setLook({ ...look, skin: v })),
      select('Hairstyle', String(look.style), [0, 1, 2, 3, 4, 5, 6, 7].map((k) => ({ value: String(k), label: `Style ${k + 1}` })), (v) => setLook({ ...look, style: Number(v) })),
      select('Hair colour', String(look.hair), [['0', 'Black'], ['1', 'Softer black'], ['2', 'Brown'], ['3', 'Grey']].map(([value, label]) => ({ value, label })), (v) => setLook({ ...look, hair: Number(v) })),
      select('Face', String(look.face), [0, 1, 2, 3, 4, 5, 6, 7].map((k) => ({ value: String(k), label: `Face ${k + 1}` })), (v) => setLook({ ...look, face: Number(v) })),
      color('Top', look.top, (v) => setLook({ ...look, top: v })),
      color('Bottom', look.bottom, (v) => setLook({ ...look, bottom: v })),
      check('Sandals', look.sandals, (v) => setLook({ ...look, sandals: v })),
      !b?.own && slider('Build', look.build, [-0.12, 0.28, 0.01], (v) => setLook({ ...look, build: v })),
      note('The picture\'s only: in the game the street life dresses each person.'),
    ]),
  ];

  // ---- the Rig's panel: the bones as a tree, the picked one, its share of the body in colours, the brush
  const tails = useMemo(() => (rest ? restTails(rest) : null), [rest]);
  const bj: V3 | null = bone !== null && rest ? [rest[bone * 3], rest[bone * 3 + 1], rest[bone * 3 + 2]] : null;
  const blen = bone !== null && bj && tails ? Math.hypot(tails[bone][0] - bj[0], tails[bone][1] - bj[1], tails[bone][2] - bj[2]) : 0;
  const cm = (x: number) => (Math.abs(x) * 100).toFixed(1);
  const whose = isHero ? 'his' : 'their';
  const boneTree = custom('tree', () => <BoneTree picked={bone} hover={hoverBone} onPick={setBone} onHover={setHoverBone} counts={mode === 'rig' ? shares?.count : null} />);
  /** bone `b`'s weights back as his pack has them (-1: all of them), one undo step */
  const asPacked = (b: number) => {
    const wb = painter.current;
    if (!wb || !wb.asMade(b)) return;
    writeWeights(wb.patches(), b < 0 ? 'Main character: his weights as packed' : `Main character: ${boneTitle(b).toLowerCase()}'s weights as packed`);
  };
  const rigItems: Items = [
    section('Bones', [boneTree], { key: 'rig-bones', hint: 'The skeleton every person here moves on: click a bone, here or in the picture' }),
    bone !== null && bj && section(boneTitle(bone), [
      row('Hangs from', PARENT[bone] < 0 ? 'Nothing: it carries the body' : boneTitle(PARENT[bone])),
      row('Carries', childrenOf(bone).map(boneTitle).join(', ') || 'Nothing'),
      row('Length', `${cm(blen)} cm`),
      row('Joint', `${cm(bj[1])} cm up, ${Math.abs(bj[0]) < 0.0005 ? 'in the middle' : `${cm(bj[0])} cm to ${whose} ${bj[0] > 0 ? 'left' : 'right'}`}, ${cm(bj[2])} cm ${bj[2] >= 0 ? 'forward' : 'back'}`),
      shares && row('Moves', `${shares.count[bone].toLocaleString()} of ${shares.nv.toLocaleString()} vertices`),
    ], { key: 'rig-bone' }),
    section('Weights', [
      toggle('Colours', showWeights, setShowWeights, { hint: 'The body in the picked bone\'s share of it: grey none, blue a little, green half, red all' }),
      showWeights && custom('scale', () => <WeightScale />),
      bone === null && note('Pick a bone to see what of the body it moves.', { inline: true }),
      toggle('Stand in the pose', inPose, setInPose, { hint: 'As posed in Pose (off: at rest). A shoulder, an elbow or a knee is easier to judge, and to paint, while it is bent' }),
    ], { key: 'rig-weights' }),
    section('Brush', isHero ? [
      custom('brush', () => (
        <div className="ppl-chips" role="radiogroup" aria-label="Brush">{BRUSH_MODES.map((m) => (
          <button key={m.id} type="button" role="radio" aria-checked={tl === 'paint' && brush.mode === m.id} className={`ppl-chip ${tl === 'paint' && brush.mode === m.id ? 'on' : ''}`} title={m.hint}
            onClick={() => { setBrush({ mode: m.id }); setTool('paint'); }}><Icon name={m.icon} size={13} />{m.title}</button>
        ))}</div>
      )),
      // (plain sliders: the brush's own settings are not steps of the undo list)
      custom('reach', () => (
        <>
          <label className="rig-range" title="The brush's reach ([ and ])">Size <input type="range" min={1} max={15} step={0.5} value={Math.round(brush.radius * 1000) / 10} aria-label="Brush size"
            onChange={(e) => setBrush({ radius: Number(e.target.value) / 100 })} /><span>{(brush.radius * 100).toFixed(1)} cm</span></label>
          <label className="rig-range" title="How much a dab gives or takes">Strength <input type="range" min={5} max={100} step={5} value={Math.round(brush.strength * 100)} aria-label="Brush strength"
            onChange={(e) => setBrush({ strength: Number(e.target.value) / 100 })} /><span>{Math.round(brush.strength * 100)}%</span></label>
        </>
      )),
      toggle('Mirror', brush.mirror, (v) => setBrush({ mirror: v }), { hint: 'The same on his other side, for the other side\'s bone' }),
      toggle('Through the layers', brush.through, (v) => setBrush({ through: v }), { hint: 'Every layer under the brush: his skin, each of his shirts, his trousers (off: only the one the brush is on)' }),
      !paintReady && note('Reading his light level…', { inline: true }),
      staleWeights.size > 0 && note('His model was packed again since his weights were painted: the painting no longer fits it and is not shown. Painting now starts from the pack\'s weights.', { tone: 'warn', inline: true }),
      note('Pick the brush (B) and a bone, then paint on him: what is under the brush takes more of that bone. Shift takes away. Ctrl or ⌘ and a click picks the bone under the pointer. [ and ] size the brush. His light level, which the lower presets draw, is painted with it. Save keeps it for the game.', { tone: 'tip' }),
    ] : [note('Only the main character\'s weights are painted here. A street person shows theirs.', { inline: true })], { key: 'rig-brush' }),
    isHero && section('As packed', [
      shares && shares.painted > 0 ? buttons(
        bone !== null && button('This bone', () => asPacked(bone), { title: `${boneTitle(bone)}'s weights back as his pack has them` }),
        button('Everything', () => asPacked(-1), { title: 'All his weights back as his pack has them' }),
      ) : note('His weights are as packed.', { inline: true }),
      shares && shares.painted > 0 && row('Painted', `${shares.painted.toLocaleString()} vertices`),
    ], { key: 'rig-packed', open: false }),
  ];

  // ---- the Pose's panel: where a pose starts, the poses kept, the bones, the picked bone's turns, the whole-body
  // controls (src/npc/pose.ts CONTROLS: the car editor's driver's are some of them)
  const turned = poseTurns(pose);
  const degOf = (x: number) => Math.round(((x * 180) / Math.PI) * 10) / 10;
  const boneSliders = bone === null ? [] : turnLabels(bone).map((label, axis) => slider(label, Math.max(-180, Math.min(180, degOf(turned[bone][axis]))), [-180, 180, 0.5], (v) => {
    const p = poseNowOf(), c = controlTurns(p.v).turns[bone], own = [...(p.t[BONES[bone]] ?? [0, 0, 0])] as V3;
    own[axis] = v - (c[axis] * 180) / Math.PI;
    writePose({ ...p, t: { ...p.t, [BONES[bone]]: own } }, null);
  }, { key: `bone-${bone}-${axis}`, suffix: '°', history: `Pose: ${boneTitle(bone).toLowerCase()}, ${label.toLowerCase()}`,
    hint: `About the body's ${axis === 0 ? 'side-to-side' : axis === 1 ? 'upright' : 'front-to-back'} line, on top of the bones it hangs from` }));
  const hipsPlace = bone !== B.hips ? [] : (['To the left', 'Up', 'Forward'] as const).map((label, axis) => slider(label, Math.round(pose.at[axis] * 1000) / 10, [-100, 100, 0.5], (v) => {
    const p = poseNowOf(), at = [...p.at] as V3;
    at[axis] = v / 100;
    writePose({ ...p, at }, null);
  }, { key: `hips-at-${axis}`, suffix: 'cm', history: `Pose: hips ${label.toLowerCase()}`, hint: 'Where the hips stand from where they do at rest: the whole body goes with them' }));
  const boneAtRest = () => {
    if (bone === null) return;
    const p = poseNowOf(), t = { ...p.t };
    delete t[BONES[bone]];
    writePose({ ...p, t, at: bone === B.hips ? [0, 0, 0] : p.at }, `Pose: ${boneTitle(bone).toLowerCase()} as at rest`);
  };
  const poseModeItems: Items = [
    section('Pose', [
      custom('starts', () => (
        <div className="ppl-chips">
          {STARTS.map((x) => <button key={x.name} type="button" className="ppl-chip" title={x.hint} onClick={() => writePose(x.pose, `Pose: ${x.name.toLowerCase()}`)}>{x.name}</button>)}
          <button type="button" className="ppl-chip" title={`The frame of ${TITLES[clip] ?? clip} showing in Animations, as a pose`} onClick={fromFrame}>From the clip's frame</button>
        </div>
      )),
      buttons(
        button('Mirror', () => writePose(mirrorPose(pose), 'Pose: mirrored'), { title: 'The pose the other way round: the left side\'s turns on the right, the right\'s on the left' }),
        button('Left to right', () => writePose(copySide(pose, 'L'), 'Pose: the left side on the right'), { title: 'The left arm\'s and leg\'s turns on the right too' }),
        button('Right to left', () => writePose(copySide(pose, 'R'), 'Pose: the right side on the left'), { title: 'The right arm\'s and leg\'s turns on the left too' }),
      ),
      note('Pick a bone, in the picture or under Bones. Turn (R) turns it about its joint, by the gizmo or its numbers. Move (M) drags a hand or a foot and its arm or leg follows; it drags the hips, and the feet stay where they stand. Nothing in the game plays a kept pose yet: here a pose stands the body for Rig and for judging clothes.', { tone: 'tip' }),
    ], { key: 'pose-start' }),
    section('Kept poses', [custom('saved', () => (
      <SavedPoses list={savedPoses}
        onApply={(i) => writePose(savedPoses[i].pose, `Pose: ${savedPoses[i].name}`)}
        onKeep={(i) => writePoses(savedPoses.map((x, k) => (k === i ? { name: x.name, pose } : x)), `Pose kept as ${savedPoses[i].name}`)}
        onRename={(i, name) => writePoses(savedPoses.map((x, k) => (k === i ? { name, pose: x.pose } : x)), `Pose named ${name}`)}
        onDelete={(i) => writePoses(savedPoses.filter((_, k) => k !== i), `Pose ${savedPoses[i].name} thrown away`)}
        onAdd={(name) => writePoses([...savedPoses, { name, pose }], `Pose kept as ${name}`)} />
    ))], { key: 'pose-kept' }),
    section('Bones', [boneTree], { key: 'pose-bones' }),
    bone !== null && section(boneTitle(bone), [
      ...boneSliders,
      ...hipsPlace,
      buttons(button('As at rest', boneAtRest, { title: `${boneTitle(bone)}'s own turn dropped${bone === B.hips ? ', the hips back where they stand at rest' : ''}` })),
    ], { key: 'pose-bone' }),
    group('Whole-body controls', poseItems({ keys: [...POSE_KEYS, ...(fingered ? FINGER_KEYS : [])], value: (k) => pose.v[k] ?? CONTROL[k].def,
      put: (k, v) => { const p = poseNowOf(); writePose({ ...p, v: { ...p.v, [k]: v } }, null); }, history: (label) => `Pose: ${label}`, prefix: 'pose.' }), { tone: 'plain', key: 'pose-controls', open: false }),
  ];

  const items: Items = mode === 'clothes' ? (isHero ? heroItems : lookItems) : mode === 'rig' ? rigItems : mode === 'pose' ? poseModeItems : animItems;

  const freeL = EDGE + (lib ? GAP + LIB_W + GAP : GAP), freeR = EDGE + (ctl ? GAP + CTL_W + GAP : GAP);
  const frame = { '--veh-lib': `${LIB_W}px`, '--veh-ctl': `${CTL_W}px`, '--veh-fl': `${freeL}px`, '--veh-fr': `${freeR}px`,
    '--veh-tr': `${ctl ? freeR : EDGE + GAP + RAIL + 8}px` } as CSSProperties;
  return (
    <div className="fmod veh-win ppl-win clay" style={frame} role="dialog" aria-modal="true" aria-label="People">
      <header className="veh-head">
        <h2><Icon name="streetlife" size={17} /> People {b && <span className="fmod-name">{isHero ? 'Main character' : bodyTitle(b)}</span>}</h2>
        <button type="button" className="veh-round veh-close" title="Close (Esc)" aria-label="Close" onClick={shut}><Icon name="x" size={18} /></button>
      </header>
      {/* (as the vehicles window: View and Edit, then what keeps the changes) */}
      <div className="veh-topbar">
        <div className="veh-glass veh-tabs" role="tablist" aria-label="Mode">
          {MODES.map((m) => (
            <button key={m.id} type="button" role="tab" aria-selected={mode === m.id} className={mode === m.id ? 'on' : ''} onClick={() => setMode(m.id)}
              title={`${m.hint} (Tab: the next mode)`}>{m.title}</button>
          ))}
        </div>
        <div className="veh-glass veh-keep" role="toolbar" aria-label="Changes">
          <UndoRedo />
          <span className="veh-keep-sep" />
          <button type="button" className={`tool wide ${dirty ? 'tool-active' : ''}`} disabled={!dirty} onClick={() => void saveAll()}
            title={dirty ? `Save the changes into the world data (${SAVE_KEY}): the game starts with his clothes and his weights as they are here` : 'Saved: nothing new to save'}><Icon name="save" /> {dirty ? 'Save' : 'Saved'}</button>
        </div>
      </div>
      <div className="fmod-stage veh-stage" ref={box} style={{ cursor: camMove ? toolCursor(camMove) : tl === 'paint' ? 'crosshair' : toolCursor(tl) }}
        title={edit && hover ? ringTitle(hover) : posing && hoverBone !== null && tl !== 'paint' ? `${boneTitle(hoverBone)} (click to pick)` : undefined} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        onWheel={wheel} onContextMenu={(e) => e.preventDefault()}>
        <canvas ref={canvas} />
        {(!ready || err) && <div className="fmod-wait">{err ? `They could not be shown: ${err}` : 'Loading the people…'}</div>}
      </div>
      {lib ? (
        <aside className="veh-float veh-lib" aria-label="The people">
          <div className="veh-float-head"><span>People{list ? ` · ${list.length}` : ''}</span>
            <button type="button" className="veh-ghost" title="Hide the list" aria-label="Hide the list" onClick={() => { kept.lib = false; setLib(false); }}><Icon name="panelLeftClose" size={15} /></button></div>
          <div className="veh-float-body">
            <Panel body items={[group('Main character', [custom('hero', () => <div className="face-grid veh-grid"><Card b={HERO_CARD} on={isHero} onPick={openPeople} /></div>)], { tone: 'plain', key: 'hero' }),
              ...[false, true].map((own) => group(own ? 'Sketchfab people' : 'Built here', [custom(String(own), () => (
              <div className="face-grid veh-grid">{(list ?? []).filter((x) => x.own === own).map((x) => <Card key={x.index} b={x} on={x.index === body} onPick={openPeople} />)}</div>
            ))], { tone: 'plain', key: String(own) }))]} />
          </div>
        </aside>
      ) : (
        <button type="button" className="veh-glass veh-rail veh-rail-l" title="Show the people" aria-label="Show the people" onClick={() => { kept.lib = true; setLib(true); }}><Icon name="panelLeftOpen" size={16} /></button>
      )}
      {ctl ? (
        <aside className="veh-float veh-ctl" aria-label="Clips">
          <div className="veh-float-head"><span>{mode === 'clothes' ? (isHero ? 'His clothes' : 'Clothes') : mode === 'rig' ? 'Rig' : mode === 'pose' ? 'Pose' : `Clips${clips.length ? ` · ${clips.length}` : ''}`}</span>
            <button type="button" className="veh-ghost" title="Hide the panel" aria-label="Hide the panel" onClick={() => { kept.ctl = false; setCtl(false); }}><Icon name="panelRightClose" size={15} /></button></div>
          <div className="veh-float-body"><Panel body items={items} /></div>
        </aside>
      ) : (
        <button type="button" className="veh-glass veh-rail veh-rail-r" title="Show the panel" aria-label="Show the panel" onClick={() => { kept.ctl = true; setCtl(true); }}><Icon name="panelRightOpen" size={16} /></button>
      )}
      {ready && <ViewGizmo driver={gizmo} />}
      {ready && (
        <div className="veh-bars">
          <div className="veh-bar-side veh-bar-l">{mode === 'rig' ? (
            <div className="veh-glass veh-options hero-options">
              <span className="hero-pick" title={bone !== null ? `${boneTitle(bone)}: the body shows its share` : 'Click a bone, in the picture or in the panel'}><Icon name="ppl.bone" size={15} /> {bone !== null ? boneTitle(bone) : 'No bone picked'}</span>
              {tl === 'paint' && (
                <>
                  <div className="fmod-tools" role="radiogroup" aria-label="Brush">
                    {BRUSH_MODES.map((m) => (
                      <button key={m.id} type="button" role="radio" aria-checked={brush.mode === m.id} className={brush.mode === m.id ? 'on' : ''} title={`${m.title}: ${m.hint}`} onClick={() => setBrush({ mode: m.id })}><Icon name={m.icon} size={14} /></button>
                    ))}
                  </div>
                  <span className="ppl-frame" title="The brush's reach and strength: set them in the panel; [ and ] size it">{(brush.radius * 100).toFixed(1)} cm · {Math.round(brush.strength * 100)}%</span>
                  <button type="button" className={`tool ${brush.mirror ? 'tool-active' : ''}`} aria-pressed={brush.mirror} onClick={() => setBrush({ mirror: !brush.mirror })}
                    title="Mirror: the same on his other side, for the other side's bone"><Icon name="hero.mirror" /></button>
                  <button type="button" className={`tool ${brush.through ? 'tool-active' : ''}`} aria-pressed={brush.through} onClick={() => setBrush({ through: !brush.through })}
                    title="Through the layers: his skin, each of his shirts and his trousers under the brush (off: only the one the brush is on)"><Icon name="ppl.layers" /></button>
                </>
              )}
            </div>
          ) : mode === 'pose' ? (
            <div className="veh-glass veh-options hero-options">
              <span className="hero-pick" title={bone !== null ? boneTitle(bone) : 'Click a bone, in the picture or in the panel'}><Icon name="ppl.bone" size={15} /> {bone !== null ? boneTitle(bone) : 'No bone picked'}</span>
              {bone !== null && tl === 'move' && !movable && <span className="veh-hint">Move drags the hips, a hand or a foot. Turn this bone (R).</span>}
              {bone === B.hips && tl === 'move' && (
                <button type="button" className={`tool ${plant ? 'tool-active' : ''}`} aria-pressed={plant} onClick={() => setPlant(!plant)}
                  title={plant ? 'The feet stay where they stand as the hips move: the legs bend (off: the whole body moves)' : 'The whole body moves with the hips (on: the feet stay where they stand)'}><Icon name="ppl.feet" /></button>
              )}
              {!isRest(pose) && <button type="button" className="tool" onClick={() => writePose(REST, 'Pose: at rest')} title="The whole pose back to rest"><Icon name="ppl.stand" /></button>}
            </div>
          ) : mode === 'anim' ? (
            <Transport playing={playing} frame={clipAt.f} len={clipAt.len} onPlay={setPlaying} onSeek={seekTo} onStep={stepFrame} />
          ) : edit && heroReady && (
            <div className="veh-glass veh-options hero-options">
              <span className="hero-pick" title={rdef[2]}><Icon name={`hero.${gar.id}`} size={15} /> {gar.title} · {whole ? 'Whole' : rdef[1]}</span>
              {paired && (
                <div className="fmod-tools" role="radiogroup" aria-label="Sides">
                  <button type="button" role="radio" aria-checked={alike} className={alike ? 'on' : ''} title="Both sides alike, mirrored" onClick={() => setAlike(true)}><Icon name="hero.mirror" size={14} /></button>
                  <button type="button" role="radio" aria-checked={!alike && side === 'l'} className={!alike && side === 'l' ? 'on' : ''} title="His left only" onClick={() => { setAlike(false); setSide('l'); }}>L</button>
                  <button type="button" role="radio" aria-checked={!alike && side === 'r'} className={!alike && side === 'r' ? 'on' : ''} title="His right only" onClick={() => { setAlike(false); setSide('r'); }}>R</button>
                </div>
              )}
              <button type="button" className={`tool ${showRings ? 'tool-active' : ''}`} aria-pressed={showRings} onClick={() => setShowRings(!showRings)}
                title={showRings ? 'Every ring shown: a click on one picks it (off: the picked ones alone)' : 'The picked ones alone (on: every ring, to click)'}><Icon name="hero.rings" /></button>
            </div>
          )}</div>
          <div className="veh-glass veh-toolbar" role="toolbar" aria-label="Tools">
            {modeTools.length > 0 && <div className="veh-tool-group">{tools(modeTools)}</div>}
            <div className="veh-tool-group">{tools(CAMERA_TOOLS)}</div>
          </div>
          <div className="veh-bar-side veh-bar-r">{mode !== 'clothes' && (
            <div className="veh-glass veh-options hero-options">
              <button type="button" className={`tool ${bonesOn ? 'tool-active' : ''}`} aria-pressed={bonesOn} onClick={() => setShowBones(!bonesOn)}
                title={bonesOn ? 'The bones shown over the body (off: the body alone)' : 'The body alone (on: the bones over it)'}><Icon name="ppl.bone" /></button>
              {mode === 'rig' && (
                <button type="button" className={`tool ${showWeights ? 'tool-active' : ''}`} aria-pressed={showWeights} onClick={() => setShowWeights(!showWeights)}
                  title={showWeights ? 'The body in the picked bone\'s colours (off: as it is drawn)' : 'The body as it is drawn (on: in the picked bone\'s colours)'}><Icon name="ppl.colours" /></button>
              )}
            </div>
          )}</div>
        </div>
      )}
      {ready && <div className="veh-drawn">{stats.tris.toLocaleString()} triangles · {stats.calls} draw{stats.calls === 1 ? '' : 's'}{mode === 'anim' && stats.speed > 0 ? ` · ${stats.speed.toFixed(2)} m/s` : ''}</div>}
      {asking && (
        <div className="veh-help-scrim" onPointerDown={(e) => { if (e.target === e.currentTarget) setAsking(false); }}>
          <div className="veh-ask" role="alertdialog" aria-modal="true" aria-label="Changes not saved">
            <h3>Save the changes?</h3>
            <p>His clothes, the poses or his weights have changed since the window opened, and the changes are not saved: the game starts with them as last saved.</p>
            <div className="veh-ask-btns">
              <button type="button" className="veh-ask-main" autoFocus onClick={() => { void saveAll().then(close); }}>Save</button>
              <button type="button" onClick={close}>Close without saving</button>
              <button type="button" onClick={() => setAsking(false)}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** a ring's name as the window shows it (its garment, its part, its side) */
function ringTitle(id: string): string {
  const r = heroRings().find((x) => x.id === id), g = GARMENTS.find((x) => x.id === r?.garment);
  if (!r || !g) return '';
  return `${g.title}: ${g.rings.find((x) => x[0] === r.ring)?.[1] ?? r.ring}${r.side ? (r.side === 'l' ? ', his left' : ', his right') : ''} (click to pick)`;
}
const SAVE_KEY = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘S' : 'Ctrl+S';
