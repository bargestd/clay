// The people viewer (Kobina, 23 Oct 2026: "the assets browser had a coming soon for cars and full body humans. let's add
// the full body humans section and make a preview modal like the vehicle one and use it to preview the walkings"): the
// street's people as cards (the Assets panel's Full-body people) and a window over the editor like the vehicles' one:
// the people at the left, the person large in the middle as the game draws them (src/editor/peoplePreview.ts), moving in
// the clip chosen at the right: Mixamo's walks, starts, stops, turns and runs (tools/npc/mixamo_bake.mjs), the head-load
// walks baked here (tools/npc/gait_bake.mjs), spiderbench's idles and talk. What they wear in the picture is the
// picture's only. Esc or the close button close it; ← → the next person, ↑ ↓ the next clip, Space pauses. The camera
// orbits on a left drag, pans on a right or middle one, comes closer on the wheel; F frames them again. The toolbox under
// the picture is the vehicles window's: the camera's two tools, and for the main character the transform tools. As the
// vehicles window, View and Edit at the top right with undo, redo and Save: the main character's Edit is his clothes.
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
import { button, buttons, check, color, custom, group, note, row, section, select, slider, sub, toggle, type Items } from './panel/items';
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
const useOpen = create<{ body: number | null }>(() => ({ body: null }));
export const openPeople = (body: number) => useOpen.setState({ body });
const close = () => useOpen.setState({ body: null });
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
type Tool = 'select' | 'move' | 'rotate' | 'scale' | 'orbit' | 'pan';
const CAMERA = new Set<Tool>(['orbit', 'pan']);
/** what his window keeps from one opening to the next: View (he moves, the clips) or Edit (he stands, his clothes) */
const heroKept = { garment: 'pants', ring: 'whole', alike: true, side: 'l' as 'l' | 'r', tool: 'move' as Tool, rings: true, mode: 'edit' as 'view' | 'edit' };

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
  const [mode, setModeState] = useState(heroKept.mode);
  const [garment, setGarmentState] = useState(heroKept.garment);
  const [ring, setRingState] = useState(heroKept.ring);
  const [alike, setAlikeState] = useState(heroKept.alike);
  const [side, setSideState] = useState(heroKept.side);
  const [tool, setToolState] = useState(heroKept.tool);
  const [showRings, setShowRingsState] = useState(heroKept.rings);
  const [hover, setHover] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [, setTick] = useState(0);
  const edit = isHero && mode === 'edit';
  const setMode = (m: 'view' | 'edit') => { heroKept.mode = m; setModeState(m); };
  const setGarment = (g: string) => { heroKept.garment = g; setGarmentState(g); const rs = GARMENTS.find((x) => x.id === g)?.rings ?? []; if (!rs.some((r) => r[0] === ring)) { heroKept.ring = 'whole'; setRingState('whole'); } };
  const setRing = (r: string) => { heroKept.ring = r; setRingState(r); };
  const setAlike = (v: boolean) => { heroKept.alike = v; setAlikeState(v); };
  const setSide = (v: 'l' | 'r') => { heroKept.side = v; setSideState(v); };
  const setTool = (v: Tool) => { heroKept.tool = v; setToolState(v); };
  // (the transform tools are his clothes' only, in Edit: anyone else, and View, have the camera's)
  const tl: Tool = edit || CAMERA.has(tool) ? tool : 'orbit';
  const setShowRings = (v: boolean) => { heroKept.rings = v; setShowRingsState(v); };
  const worn = useEditor((s) => s.entities[HERO_ROW]?.data);
  // (the garments he has off: the gizmo leaves one)
  const offKey = typeof worn?.off === 'string' ? worn.off : '';
  const dirty = useEditor((s) => s.dirty);
  // (his clothes as they were when the window opened: shutting it with them changed and not saved asks first)
  const atOpen = useRef<string | null>(null);
  atOpen.current ??= JSON.stringify(worn ?? {});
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
    });
    return () => { st.dispose(); stage.current = null; setReady(false); };
  }, []);
  useEffect(() => {
    const st = stage.current;
    if (!ready || !st) return;
    if (body === HERO_BODY) st.showHero().then(() => setHeroReady(true)).catch((e: unknown) => setErr(e instanceof Error ? e.message : String(e)));
    else st.show(body);
  }, [ready, body]);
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
  // (shut, asking first where his clothes changed and are not saved)
  const shut = () => {
    if (isHero && useEditor.getState().dirty && JSON.stringify(useEditor.getState().entities[HERO_ROW]?.data ?? {}) !== atOpen.current) setAsking(true);
    else close();
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (asking) return;
      if ((e.target as HTMLElement)?.closest?.('input, select, textarea')) return;
      const step = (k: number) => { if (!list?.length) return; const i = list.findIndex((x) => x.index === body); openPeople(list[(i + k + list.length) % list.length].index); };
      const next = (k: number) => { const i = order.indexOf(clip); if (order.length) setClip(order[(i + k + order.length) % order.length]); };
      const t = [...(edit ? TRANSFORM_TOOLS : []), ...CAMERA_TOOLS].find((x) => x.key === e.key.toLowerCase());
      if (t && !e.metaKey && !e.ctrlKey && !e.altKey) { setTool(t.id as Tool); e.preventDefault(); e.stopPropagation(); return; }
      if (e.key === 'f' || e.key === 'F' || e.key === 'Home') { stage.current?.home(); e.preventDefault(); e.stopPropagation(); return; }
      // (Tab: View and Edit, for him)
      if (e.key === 'Tab' && isHero && !e.metaKey && !e.ctrlKey) { setMode(edit ? 'view' : 'edit'); e.preventDefault(); e.stopPropagation(); return; }
      if (e.key === 'Escape') shut();
      else if (e.key === 'ArrowRight') step(1);
      else if (e.key === 'ArrowLeft') step(-1);
      else if (e.key === 'ArrowDown') next(1);
      else if (e.key === 'ArrowUp') next(-1);
      else if (e.key === ' ') setPlaying((p) => !p);
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    addEventListener('keydown', key, true);
    return () => removeEventListener('keydown', key, true);
  }, [list, body, order, clip, edit, asking]);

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
  const press = useRef<{ x: number; y: number } | null>(null);
  const [camMove, setCamMove] = useState<'orbit' | 'pan' | null>(null);
  const down = (e: React.PointerEvent) => {
    const st = stage.current;
    if (!st) return;
    // (the gizmo's own drag, which its own listener on the canvas began first: not the camera's)
    if (st.rings.gizmo.dragging) return;
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    const how = e.button === 1 || e.button === 2 || (e.button === 0 && tl === 'pan') ? 'pan' : 'orbit';
    drag.current = { x: e.clientX, y: e.clientY, turn: st.turn, tilt: st.tilt, how, moved: false };
    press.current = e.button === 0 && !CAMERA.has(tl) ? { x: e.clientX, y: e.clientY } : null;
    if (e.button === 1) e.preventDefault();
  };
  // (the ring under the pointer, a frame at most, in Edit while nothing is dragged)
  const hoverAt = useRef<{ x: number; y: number } | null>(null);
  const hoverRaf = useRef(0);
  const move = (e: React.PointerEvent) => {
    const st = stage.current, d = drag.current;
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
    drag.current = null;
    setCamMove(null);
    // (a click, not a drag: the ring under it picked)
    const p = press.current, st = stage.current, cv = canvas.current;
    press.current = null;
    if (!p || !st || !cv || !edit || Math.hypot(e.clientX - p.x, e.clientY - p.y) > 4) return;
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
  const tools = (list: readonly { id: string; label: string }[]) => list.map((x) => (
    <button key={x.id} type="button" className={`tool ${tl === x.id ? 'tool-active' : ''}`} title={x.label} aria-pressed={tl === x.id} onClick={() => setTool(x.id as Tool)}>
      <Icon name={x.id} />
    </button>
  ));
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

  const items: Items = edit ? heroItems : [
    isHero && note('His clothes as sized in Edit (Tab): he plays the clips in them, as the game draws him.', { tone: 'tip' }),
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
    ]),
    !isHero && section('Look', [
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

  const freeL = EDGE + (lib ? GAP + LIB_W + GAP : GAP), freeR = EDGE + (ctl ? GAP + CTL_W + GAP : GAP);
  const frame = { '--veh-lib': `${LIB_W}px`, '--veh-ctl': `${CTL_W}px`, '--veh-fl': `${freeL}px`, '--veh-fr': `${freeR}px`,
    '--veh-tr': `${ctl ? freeR : EDGE + GAP + RAIL + 8}px` } as CSSProperties;
  return (
    <div className="fmod veh-win clay" style={frame} role="dialog" aria-modal="true" aria-label="People">
      <header className="veh-head">
        <h2><Icon name="streetlife" size={17} /> People {b && <span className="fmod-name">{isHero ? 'Main character' : bodyTitle(b)}</span>}</h2>
        <button type="button" className="veh-round veh-close" title="Close (Esc)" aria-label="Close" onClick={shut}><Icon name="x" size={18} /></button>
      </header>
      {/* (as the vehicles window: View and Edit, then what keeps the changes) */}
      <div className="veh-topbar">
        <div className="veh-glass veh-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={!edit} className={!edit ? 'on' : ''} onClick={() => setMode('view')}
            title={isHero ? 'He plays the clips, in his clothes as sized (Tab)' : 'They play the clips'}>View</button>
          <button type="button" role="tab" aria-selected={edit} className={edit ? 'on' : ''} disabled={!isHero} onClick={() => setMode('edit')}
            title={isHero ? 'Size his clothes: each garment whole, or by its rings (Tab)' : 'Only the main character\'s clothes are sized here'}>Edit</button>
        </div>
        <div className="veh-glass veh-keep" role="toolbar" aria-label="Changes">
          <UndoRedo />
          <span className="veh-keep-sep" />
          <button type="button" className={`tool wide ${dirty ? 'tool-active' : ''}`} disabled={!dirty} onClick={() => void saveAll()}
            title={dirty ? `Save the changes into the world data (${SAVE_KEY}): the game starts with his clothes as sized` : 'Saved: nothing new to save'}><Icon name="save" /> {dirty ? 'Save' : 'Saved'}</button>
        </div>
      </div>
      <div className="fmod-stage veh-stage" ref={box} style={{ cursor: toolCursor(camMove ?? tl) }} title={edit && hover ? ringTitle(hover) : undefined} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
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
          <div className="veh-float-head"><span>{edit ? 'His clothes' : `Clips${clips.length ? ` · ${clips.length}` : ''}`}</span>
            <button type="button" className="veh-ghost" title="Hide the panel" aria-label="Hide the panel" onClick={() => { kept.ctl = false; setCtl(false); }}><Icon name="panelRightClose" size={15} /></button></div>
          <div className="veh-float-body"><Panel body items={items} /></div>
        </aside>
      ) : (
        <button type="button" className="veh-glass veh-rail veh-rail-r" title="Show the panel" aria-label="Show the panel" onClick={() => { kept.ctl = true; setCtl(true); }}><Icon name="panelRightOpen" size={16} /></button>
      )}
      {ready && <ViewGizmo driver={gizmo} />}
      {ready && (
        <div className="veh-bars">
          <div className="veh-bar-side veh-bar-l">{edit && heroReady && (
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
            {edit && <div className="veh-tool-group">{tools(TRANSFORM_TOOLS)}</div>}
            <div className="veh-tool-group">{tools(CAMERA_TOOLS)}</div>
          </div>
          <div className="veh-bar-side veh-bar-r" />
        </div>
      )}
      {ready && <div className="veh-drawn">{stats.tris.toLocaleString()} triangles · {stats.calls} draw{stats.calls === 1 ? '' : 's'}{stats.speed > 0 ? ` · ${stats.speed.toFixed(2)} m/s` : ''}</div>}
      {asking && (
        <div className="veh-help-scrim" onPointerDown={(e) => { if (e.target === e.currentTarget) setAsking(false); }}>
          <div className="veh-ask" role="alertdialog" aria-modal="true" aria-label="Changes not saved">
            <h3>Save his clothes?</h3>
            <p>His clothes have changed since the window opened, and the changes are not saved: the game starts with them as last saved.</p>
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
