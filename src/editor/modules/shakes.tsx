// The game's kinds of camera shake, in the editor: as many as its maker likes, each named, tried, copied, changed and deleted here, and what
// happens in the game given one of them (src/camera/shakeKinds.ts). Kept in world.json `shakes`. One row, so undo and Save have it as all else.
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { shaking } from '../../camera/shake';
import { NEW_SHAKE, SHAKE_EVENTS, type ShakeEvent, type ShakeKind, type ShakesRec } from '../../camera/shakeKinds';
import { setSetting, setting } from '../../game/kit/settings';
import { entity, registerAccra, type AccraModule } from '../accra';
import { host } from '../host';
import { onFrame } from '../frame';
import { setData, setDataStep } from '../ui/props';
import { button, buttons, group, note, section, select, slider, text, type Items } from '../ui/panel/items';

const ROW = 'shakes', NUMBERS: readonly [keyof Omit<ShakeKind, 'name'>, string, [number, number, number], string][] = [
  ['side', 'Sides (°)', [0, 10, 0.05], 'the furthest it can go; most jolts go about half as far'], ['up', 'Up, down (°)', [0, 10, 0.05], 'the furthest it can go; most jolts go about half as far'], ['over', 'Tilt (°)', [0, 15, 0.05], 'the furthest it can go; most jolts go about half as far'],
  ['speed', 'Swings a second', [0.5, 30, 0.5], 'few: a boat; many: an engine'], ['held', 'Swings while held', [0.5, 30, 0.5], 'in an area that shakes all the while'],
  ['lasts', 'Lasts (s)', [0.05, 10, 0.05], 'the hardest one; a softer one is over sooner'], ['strong', 'Strong motor', [0, 2, 0.05], 'the gamepad\'s'], ['weak', 'Weak motor', [0, 2, 0.05], 'the gamepad\'s'],
];
const recOf = (e: EntityBase): ShakesRec => ({ kinds: (e.data.kinds as ShakesRec['kinds']) ?? {}, on: (e.data.on as ShakesRec['on']) ?? {} });
const kindsNow = (): ShakesRec['kinds'] => recOf(useEditor.getState().entities[ROW]!).kinds;
const named = (want: string): string => { const had = new Set(Object.values(kindsNow()).map((k) => k.name)); let t = want, i = 2; while (had.has(t)) t = `${want} ${i++}`; return t; };
/** (asked for by hand, it is felt even where the player's own switch is off) */
function tryIt(id: string): void { const was = setting('camera.shake'); if (!was) setSetting('camera.shake', 1); shaking.kick(1, id); if (!was) setTimeout(() => setSetting('camera.shake', 0), 1000 * (kindsNow()[id]?.lasts ?? 1) + 300); }
export function addShake(from: ShakeKind = NEW_SHAKE, name = from.name): string {
  const id = `s${Math.random().toString(36).slice(2, 8)}`; setDataStep(ROW, 'kinds', { ...kindsNow(), [id]: { ...from, name: named(name) } }, 'New shake'); return id;
}
function panel(e: EntityBase): Items {
  const { kinds, on } = recOf(e), list = Object.entries(kinds);
  const put = (id: string, p: Partial<ShakeKind>): void => setData(ROW, 'kinds', { ...kindsNow(), [id]: { ...kindsNow()[id], ...p } });
  return [group('Camera shakes', [
    !list.length && note('None of your own yet: whatever shakes the camera uses the plain shake.', { inline: true }),
    buttons(button('New shake', () => addShake())),
    section('What sets them off', [
      ...(Object.entries(SHAKE_EVENTS) as [ShakeEvent, string][]).map(([ev, label]) => select(label, on?.[ev] && (on[ev] === 'none' || kinds[on[ev]]) ? on[ev] : '', [{ value: '', label: 'The plain shake' }, { value: 'none', label: 'Nothing' }, ...list.map(([id, k]) => ({ value: id, label: k.name }))],
        (v) => { const { [ev]: _, ...rest } = on ?? {}; setDataStep(ROW, 'on', v ? { ...rest, [ev]: v } : rest, label); }, { key: ev })),
      note("In a script: this.world.shake(0.6, 'its name').", { inline: true }),
    ]),
    ...list.map(([id, k]) => section(k.name, [
      buttons(button('Try it', () => tryIt(id)), button('Duplicate', () => addShake(k)), button('Delete', () => { const { [id]: _, ...rest } = kindsNow(); setDataStep(ROW, 'kinds', rest, `Delete ${k.name}`); })),
      text('Name', k.name, (v) => v.trim() && put(id, { name: v }), { history: 'Shake name' }),
      ...NUMBERS.map(([f, label, range, hint]) => slider(label, k[f], range, (v) => put(id, { [f]: v }), { key: `${id}-${f}`, history: label, hint })),
    ], { key: id })),
  ], { tone: 'selection', key: ROW })];
}
/** a shake tried is seen in the editor too, where the page itself shakes the camera only while the game is played */
let ticking: (() => void) | null = null, given = 0;
function lend(): void {
  shaking.allow(host().q.cameraShake);
  ticking ??= onFrame((dt) => { const own = shaking.given !== given; if (!own) shaking.frame(host().camera, dt); given = shaking.given; });
}
function shakesModule(): AccraModule {
  const seed = (): EntityBase[] => { const r = host().worldEdits.data.shakes; return [entity({ id: ROW, name: 'Camera shakes', kind: 'shakes', data: { undeletable: true, icon: 'shake', kinds: structuredClone(r?.kinds ?? {}), on: structuredClone(r?.on ?? {}) } })]; };
  const tell = (r: ShakesRec): void => { const any = Object.keys(r.kinds).length || Object.keys(r.on ?? {}).length; host().worldEdits.set('shakes', any ? r : undefined); shaking.kinds(r); };
  return { id: ROW, title: 'Camera shakes', kind: 'shakes', panel, seed() { lend(); shaking.kinds(host().worldEdits.data.shakes); return seed(); }, rows: seed, apply(e, prev) { if (!prev || prev.data !== e.data) tell(recOf(e)); } };
}
export const addShakes = (): void => registerAccra(shakesModule());
