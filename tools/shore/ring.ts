// The last look at the whole shore, the same ring on every preset, on the shore's page with the real sea
// (playground/shore.html?q=<preset>&hold=1&ui=0&wash=2&life=1). In the page:
//   const r = await import('/tools/shore/ring.ts'); window.job = r.sand('fh_'); then r.wet('fh_'), r.boats('fh_'), r.air('fh_')
// Each gives back what it did and the GL error. Shots go to docs/screens/look/shore (git-ignored).
import { lay, round, until } from './boatshots';
import { strip, through } from './splashshots';
type SPt = [number, number];
/* eslint-disable @typescript-eslint/no-explicit-any */
const s = () => (window as any).__shore;
const end = () => ({ drawn: s().splashes?.told ?? 0, programs: s().renderer.info.programs.length, err: s().renderer.getContext().getError() });
async function shot(name: string, at: SPt, agl: number, hd: number, pitch: number, wait = 0.1): Promise<void> { s().look(at[0], at[1], agl, hd, pitch); await s().play(wait); await s().shot(name); }

/** the beach as it lies, the wet edge from the eye, tracks and weed on it, and the wash going over prints */
export async function sand(pre: string): Promise<object> {
  const S = s(), at = (a: number, i: number) => S.at(a, i) as SPt;
  await S.ready; await S.life?.ready; S.life?.show(false); S.set([]);
  S.lines({ wracks: [{ pts: [at(-30, 9), at(0, 8.2), at(34, 9.5)] }], tracks: [{ pts: [at(-6, 17), at(4, 1)], who: 'bare', count: 1 }, { pts: [at(2, 17), at(9, 0)], who: 'horse' }, { pts: [at(-16, 15), at(16, 13)], who: 'car' }] });
  await S.play(4);
  await shot(`${pre}eye_sea`, at(0, 15), 1.7, 165, -14);
  await shot(`${pre}eye_along`, at(-14, 9), 1.7, 75, -12);
  await shot(`${pre}eye_back`, at(-6, 2), 1.7, 345, -10);
  await shot(`${pre}eye_down`, at(-1, 11), 1.6, 165, -48);
  await shot(`${pre}edge`, at(3, 5), 1.7, 120, -20);
  await S.play(5); await shot(`${pre}edge2`, at(3, 5), 1.7, 120, -20);
  await shot(`${pre}wash`, at(4, 6.5), 1.6, 165, -30, 3);
  await shot(`${pre}wash2`, at(4, 6.5), 1.6, 165, -30, 4);
  return end();
}
/** the same from 25, 60 and 150 m straight down, 30 m at a slant and far off along the shore */
export async function air(pre: string): Promise<object> {
  const S = s(), at = (a: number, i: number) => S.at(a, i) as SPt;
  await S.ready; S.life?.show(false);
  for (const h of [25, 60, 150]) await shot(`${pre}top${h}`, at(0, 8), h, 345, -89, 0.5);
  await shot(`${pre}slant`, at(-30, 22), 30, 100, -34, 0.5);
  await shot(`${pre}far`, at(-160, 20), 12, 78, -5, 0.5);
  return end();
}
/** somebody dropped in, running through, a horse and a dog in it, rain on the wash */
export async function wet(pre: string): Promise<object> {
  const S = s(), at = (a: number, i: number) => S.at(a, i) as SPt, p = at(0, -22);
  await S.ready; await S.life?.ready; S.life?.show(false);
  S.look(...at(0, -18.5), 2.5, 165, -14); await S.play(1);
  await strip(`${pre}man_`, () => S.drop(p, 75, 4.4, 0.5), [0.35]);
  await S.play(1.5); await S.shot(`${pre}rings`);
  const run = S.life ? await through(`${pre}run_`, 'player', -3, true, 2, 2.4) : null;
  S.rain(1); await shot(`${pre}rain`, at(0, 4), 1.3, 165, -24, 1); S.rain(0);
  return { run, ...end() };
}
/** a holed canoe part full, one going down, and what the hole looks like */
export async function boats(pre: string): Promise<object> {
  const S = s(), H = { along: 0.4, round: 45 };
  await S.ready; await S.life?.ready; S.life?.show(false); S.look(...(S.at(0, -18.5) as SPt), 1.6, 165, -10); await S.play(0.5);
  await lay({ load: 400, age: 0.4 }, [{ ...H, r: 0.2 }]); await S.play(3);
  await round(`${pre}bo_`, ['within', 'hole', 'side', 'high'], H);
  await lay({ load: 2500, age: 0.9, water: 9 }, [{ ...H, r: 0.4 }]);
  const how = await until(3, 25); await S.play(3);
  await round(`${pre}bs_`, ['side', 'high', 'far'], H);
  const b = S.floods.how('boat0'); await S.boats([]);
  return { how, b, ...end() };
}
