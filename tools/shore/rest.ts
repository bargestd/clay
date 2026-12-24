// What the ring (ring.ts) does not show, on the shore's page with the real sea (playground/shore.html?q=high&hold=1&ui=0&wash=2&life=1):
// waders close, the horse and dog at the water's edge, the wash over fresh prints, a patch under water, a low sun, prints going.
//   const r = await import('/tools/shore/rest.ts'); window.job = r.wade('rw_'), r.beasts('rb_'), r.wiped('rx_'), r.under('ru_'), r.low('rl_'), r.fading('rf_')
import { freshPatch } from '../../src/shore/settings';
import { walk } from './printshots';
import { through } from './splashshots';
type SPt = [number, number];
/* eslint-disable @typescript-eslint/no-explicit-any */
const s = () => (window as any).__shore, at = (a: number, i: number) => s().at(a, i) as SPt;
async function begin(): Promise<any> { const S = s(); await S.ready; await S.life.ready; S.life.show(false); S.set([]); S.lines({ wracks: [], tracks: [] }); return S; }
export async function wade(pre: string): Promise<object> { await begin(); return through(pre, 'player', -9, false, 3, 2.4); }
/** the camera `off` m from the newest mark of a kind (2 hoof, 4 paw), looking at it along `hd` */
export async function beasts(pre: string): Promise<object> {
  const S = await begin(), out: Record<string, number> = {}; S.look(...at(0, 6), 2, 165, -10);
  for (const [id, what, off, up, inland] of [['horse', 2, 4.2, 1.5, -20], ['dog', 4, 2.6, 0.9, -20]] as const) {
    let n = 0;
    for (let i = 0; i < 60 && n < 3; i++) {
      await S.play(0.25);
      const m = S.life.marks.filter((k: any) => k.what === what).at(-1), a = (165 * Math.PI) / 180;
      if (!m || !Number.isFinite(inland)) continue;
      S.look(m.x - Math.sin(a) * off, -m.z - Math.cos(a) * off, up, 165, -20); await S.play(0.05); await S.shot(`${pre}${id}_${n++}`); await S.play(0.9);
    }
    out[id] = n;
  }
  return out;
}
export async function wiped(pre: string): Promise<number> {
  const S = await begin(), m = await walk(-6, 0.5, [0.1, 3, 0]), k = m[Math.floor(m.length * 0.5)];
  if (!k) return 0;
  const a = (165 * Math.PI) / 180;
  for (let i = 0; i < 6; i++) { S.look(k.x - Math.sin(a) * 1.9, -k.z - Math.cos(a) * 1.9, 1.6, 165, -42); await S.play(i ? 2.5 : 0.1); await S.shot(pre + i); }
  return m.length;
}
export async function under(pre: string): Promise<number> {
  const S = await begin(); S.set([{ ...freshPatch('u1', S.box(-7, -5, 9, 7)), kind: 'shells' }, { ...freshPatch('u2', S.box(6, -5, 9, 7)), kind: 'loose' }]);
  await S.play(1); S.look(...at(0, 4), 5, 165, -32); await S.play(0.3); await S.shot(`${pre}slant`); S.look(...at(0, -5), 14, 345, -89); await S.play(0.3); await S.shot(`${pre}top`);
  await S.play(5); await S.shot(`${pre}top2`); S.set([]); return S.renderer.getContext().getError();
}
export async function low(pre: string): Promise<number> {
  const S = await begin(); S.lines({ wracks: [{ pts: [at(-30, 9), at(0, 8.2), at(34, 9.5)] }], tracks: [{ pts: [at(-6, 17), at(4, 5)], who: 'bare', count: 1 }, { pts: [at(-16, 15), at(16, 13)], who: 'car' }] });
  for (const [id, el] of [['low', 7], ['noon', 80], ['night', -20]] as const) {
    S.sun(el, 250); await S.play(1.5);
    S.look(...at(-1, 13.5), 1.6, 165, -46); await S.play(0.3); await S.shot(`${pre}${id}_down`);
    S.look(...at(-12, 12), 1.7, 85, -14); await S.play(0.3); await S.shot(`${pre}${id}_along`);
  }
  S.sun(48, 205); return S.renderer.getContext().getError();
}
/** a patch whose prints last 36 s: at once, and after 10, 20 and 40 s */
export async function fading(pre: string): Promise<number> {
  const S = await begin(); S.set([{ ...freshPatch('f1', S.box(0, 25, 40, 12)), kind: 'loose', prints: 0.6 }]); await S.play(1);
  const m = await walk(-10, 25, [0.1, 3, 0]), k = m[Math.floor(m.length * 0.5)]; if (!k) return 0;
  const a = (75 * Math.PI) / 180, t0 = performance.now();
  for (const t of [0, 10, 20, 40]) { while (performance.now() - t0 < t * 1000) await S.play(0.5); S.look(k.x - Math.sin(a) * 1.9, -k.z - Math.cos(a) * 1.9, 1.6, 75, -42); await S.play(0.1); await S.shot(pre + t); }
  S.set([]); return m.length;
}
/** the wet sand through a whole set of waves, from one place at a low sun, where the shine shows any step (the window hands
 *  over to the far rule some 15 m off: sandGlsl.ts); then after the camera jumps by less than the widest square, and running
 *  along the water's edge. `el`: the sun's height */
export async function strips(pre: string, el = 7, all = true): Promise<number> {
  const S = await begin(); S.sun(el, 250); S.look(...at(-12, 9), 1.7, 85, -14); await S.play(4);
  for (let i = 0; i < 6; i++) {
    S.look(...at(-12, 9), 1.7, 85, -14); await S.play(3); await S.shot(`${pre}eye_${i}`);
    S.look(...at(-12, 9), 12, 85, -40); await S.play(0.1); await S.shot(`${pre}top_${i}`);
    // (a terrain tile's edge, 67 m along, past the widest square: the plain ground's program takes over there)
    if (i > 1) { S.look(...at(34, 9), 12, 85, -22); await S.play(0.1); await S.shot(`${pre}tile_${i}`); }
  }
  if (all) {
    for (const [i, by] of [28, 39].entries()) {
      S.look(...at(-12 + by, 9), 1.7, 85, -14); await S.play(4); await S.play(4);
      S.look(...at(-12, 9), 1.7, 85, -14); await S.play(0.3); await S.shot(`${pre}jump_${i}`);
    }
    for (let k = 0; k <= 60; k++) { S.look(...at(-60 + k * 0.8, 8), 1.7, 85, -14); await S.play(0.1); if (k && k % 20 === 0) await S.shot(`${pre}run_${k / 20}`); }
  }
  S.sun(48, 205); return S.renderer.getContext().getError();
}
