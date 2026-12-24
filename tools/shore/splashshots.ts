// The splashes, shot the same way every time on the shore's page (playground/shore.html?q=<preset>&hold=1&life=1&ui=0): things
// dropped in with the clock held at an age, then whoever wades, rides and drives through, and comes out dripping; rain.
// In the page: `(await import('/tools/shore/splashshots.ts')).run('sc_')`; what it could not do is in what it gives back.
type SPt = [number, number];
/* eslint-disable @typescript-eslint/no-explicit-any */
const s = () => (window as any).__shore, H = 75;
/** `drop` done, then the picture at each age (s) after it */
export async function strip(name: string, drop: () => void, ages: number[]): Promise<number> {
  const S = s(), sp = S.splashes, told = sp.told, t0 = performance.now() / 1000;
  drop();
  for (let i = 0; i < 80 && sp.told === told; i++) await S.draw(1);
  sp.until = 1e9;
  const born = t0 - sp.epoch, lit = Object.getPrototypeOf(sp).lit;
  for (const [i, a] of ages.entries()) { sp.lit = (h: number) => { lit.call(sp, h); sp.u.uTime.value = born + a; }; await S.shot(name + i); }
  delete sp.lit; sp.until = 0;
  return sp.told - told;
}
export async function drops(pre: string): Promise<object> {
  const S = s(), at = (a: number, i: number) => S.at(a, i) as SPt, p = at(0, -22), out: Record<string, unknown> = {};
  S.life?.show(false); S.stand && (S.stand.time = 0); await S.draw(8);
  const eye = (i: number, up: number, pitch: number) => { const c = at(0, i); S.look(c[0], c[1], up, 165, pitch); };
  eye(-18.5, 1.6, -10);
  out.nut = await strip(`${pre}nut_`, () => S.drop(p, 1.5, 15.3, 0.2), [0.08, 0.25, 0.5]);
  out.man = await strip(`${pre}man_`, () => S.drop(p, 75, 4.4, 0.5), [0.1, 0.35, 0.8]);
  eye(-14, 1.3, 2);
  out.car = await strip(`${pre}car_`, () => S.drop(p, 1200, 6.8, 1.8), [0.15, 0.6, 1.4]);
  return out;
}
/** a Splash point, `high` m, seen going off by itself */
export async function point(pre: string, high = 2.5): Promise<number> {
  await s().play(4);
  const S = s(), c = S.at(0, -16) as SPt, n = S.splashes.told;
  S.look(c[0], c[1], 1.8, 165, 2);
  S.points([{ p: S.at(0, -24), high, every: 2 }]);
  for (let i = 0, was = S.splashes.told; i < 300; i++) { await S.draw(1); if (S.splashes.told !== was) break; }
  for (let i = 0; i < 4; i++) { await S.shot(`${pre}pt_${i}`); await S.play(0.12); }
  S.points([]);
  return S.splashes.told - n;
}
/** the player (or the car) through the water at (along, inland), seen from `off` m out at sea or up the beach */
export async function through(pre: string, what: 'player' | 'drive', inland: number, run: boolean, shots = 5, off = 3.2): Promise<object> {
  const S = s(), L = S.life, p = S.at(-10, inland) as SPt, n = S.splashes.told, m = L.marks.length;
  S.look(p[0], p[1], 2, H, -30);
  L.put(what, p[0], p[1], H); await S.play(1); L.game.setView('game');
  S.key('KeyW', true); if (run) S.key('ShiftLeft', true); if (what === 'player' && !run) S.key('ControlLeft', true);
  await S.play(what === 'drive' ? 2 : 1.6);
  for (let i = 0; i < shots; i++) {
    const q = L.marks.at(-1), a = (165 * Math.PI) / 180, ahead = what === 'drive' ? 2 : run ? 0.8 : 0.2, h = (H * Math.PI) / 180;
    if (q) S.look(q.x + Math.sin(h) * ahead - Math.sin(a) * off, -q.z + Math.cos(h) * ahead - Math.cos(a) * off, what === 'drive' ? 1.5 : 0.8, 165, -14);
    await S.shot(`${pre}${i}`); await S.play(0.1);
  }
  S.key('KeyW', false); if (run) S.key('ShiftLeft', false); if (what === 'player' && !run) S.key('ControlLeft', false);
  if (what === 'drive') { S.key('KeyS', true); await S.play(0.8); S.key('KeyS', false); }
  L.game.setView('editor');
  return { splashes: S.splashes.told - n, marks: L.marks.length - m };
}
/** out of the sea and up the dry sand: what drips off, and the spots it leaves */
export async function out(pre: string): Promise<object> {
  const S = s(), L = S.life, p = S.at(-10, -7) as SPt, n = S.splashes.told;
  S.look(p[0], p[1], 2, 345, -30);
  L.put('player', p[0], p[1], 345); await S.play(1); L.game.setView('game');
  S.key('KeyW', true);
  // (the camera with them: the sand's finest square is round it)
  for (let i = 0; i < 28; i++) { const q = L.marks.at(-1); if (q && i > 2) S.look(q.x, -q.z, 2, 345, -50); if (i === 16) await S.shot(`${pre}drip`); await S.play(0.25); }
  S.key('KeyW', false); await S.play(0.3); L.game.setView('editor');
  const q = L.marks.filter((k: any) => k.what === 1).at(-6);
  if (q) { S.look(q.x, -q.z, 1.5, 345, -60); await S.shot(`${pre}spots`); S.look(q.x + 2, -q.z - 1.5, 1.2, 300, -30); await S.shot(`${pre}spots2`); }
  return { splashes: S.splashes.told - n, at: q ? [q.x, q.z] : null };
}
export async function rain(pre: string): Promise<void> {
  const S = s(); S.rain(1); const c = S.at(0, 4) as SPt;
  S.look(c[0], c[1], 1.5, 165, -28); await S.play(1); await S.shot(`${pre}rain_0`);
  S.look(c[0], c[1], 0.5, 165, -18); await S.play(0.5); await S.shot(`${pre}rain_1`);
  S.rain(0);
}
export async function run(pre: string): Promise<object> {
  const S = s(); await S.ready; await S.life?.ready;
  const o: Record<string, unknown> = { drops: await drops(pre), point: await point(pre) };
  if (S.life) { o.walk = await through(`${pre}walk_`, 'player', -4, false, 4); o.run = await through(`${pre}run_`, 'player', -4, true, 5); o.car = await through(`${pre}drive_`, 'drive', -4, false, 4, 7); o.out = await out(pre); }
  await rain(pre);
  return { ...o, drawn: S.splashes.told, q: [S.q.shoreSplash, S.q.shoreWater, S.q.shoreRain], programs: S.renderer.info.programs.length, err: S.renderer.getContext().getError() };
}
/** a preset's set, short enough for one go: dropped in, run through, driven through, dripping, rain, and the wash over a track */
export async function preset(pre: string): Promise<object> {
  const S = s(), L = S.life, o: Record<string, unknown> = {}; await S.ready; await L?.ready; L?.show(false);
  const p = S.at(0, -22) as SPt, c = S.at(0, -18.5) as SPt; await S.draw(8);
  S.look(c[0], c[1], 1.6, 165, -10); o.man = await strip(`${pre}man_`, () => S.drop(p, 75, 4.4, 0.5), [0.35]);
  o.run = await through(`${pre}run_`, 'player', -4, true, 2, 2.4); o.car = await through(`${pre}drive_`, 'drive', -4, false, 1, 7); o.out = await out(pre); await rain(pre);
  S.lines({ tracks: [{ pts: [S.at(-6, 14), S.at(4, 2)], who: 'bare', count: 1 }, { pts: [S.at(2, 14), S.at(9, 1)], who: 'horse' }] });
  const w = S.at(2, 11) as SPt; S.look(w[0], w[1], 1.7, 165, -24); await S.play(6); await S.shot(`${pre}wash_0`); await S.play(3); await S.shot(`${pre}wash_1`);
  return { ...o, drawn: S.splashes?.told, q: [S.q.shoreSplash, S.q.shoreWater, S.q.shoreRain], programs: S.renderer.info.programs.length, err: S.renderer.getContext().getError() };
}
