// The prints in the sand, shot the same way every time on the shore's page (playground/shore.html?q=<preset>&hold=1&life=1&ui=0):
// the player walks and runs over dry, damp and washed sand, the car crosses, the horse and the dog go round; then each print
// near, at eye level, from straight above and far. In the page: `(await import('/tools/shore/printshots.ts')).run('ha_')`.
type SPt = [number, number];
/* eslint-disable @typescript-eslint/no-explicit-any */
const s = () => (window as any).__shore, H = 75;
const key = (c: string, d: boolean) => s().key(c, d);
/** walked from (along, inland): `sec` of walking, jogging and running; the player's marks since */
export async function walk(along: number, inland: number, sec: [number, number, number], heading = H): Promise<any[]> {
  const S = s(), L = S.life, p = S.at(along, inland) as SPt, n = L.marks.length;
  S.look(p[0], p[1], 2, heading, -40);
  L.put('player', p[0], p[1], heading); await S.play(1); L.game.setView('game');
  key('KeyW', true); key('ControlLeft', true); await S.play(sec[0]); key('ControlLeft', false); await S.play(sec[1]);
  if (sec[2]) { key('ShiftLeft', true); await S.play(sec[2]); key('ShiftLeft', false); }
  key('KeyW', false); await S.play(0.8); L.game.setView('editor');
  return L.marks.slice(n).filter((m: any) => m.what === 1);
}
export async function drive(along: number, inland: number, sec: number, heading = H, turn = 0): Promise<any[]> {
  const S = s(), L = S.life, p = S.at(along, inland) as SPt, n = L.marks.length;
  S.look(p[0], p[1], 3, heading, -40);
  L.put('drive', p[0], p[1], heading); await S.play(1.5); L.game.setView('game');
  key('KeyW', true); await S.play(sec * 0.6); if (turn) key(turn > 0 ? 'KeyD' : 'KeyA', true); await S.play(sec * 0.4); if (turn) key(turn > 0 ? 'KeyD' : 'KeyA', false);
  key('KeyW', false); key('KeyS', true); await S.play(0.8); key('KeyS', false); await S.play(0.4); L.game.setView('editor');
  return L.marks.slice(n).filter((m: any) => m.what === 6);
}
/** views of one mark: over it, near and low, from a standing eye, from `up` m */
export async function views(pre: string, m: any, heading = H): Promise<string[]> {
  const S = s(), x = m.x, y = -m.z, a = (heading * Math.PI) / 180, back = (d: number, side = 0): SPt => [x - Math.sin(a) * d + Math.cos(a) * side, y - Math.cos(a) * d - Math.sin(a) * side], out: string[] = [];
  const shoot = async (id: string, p: SPt, up: number, pitch: number, hd = heading) => { S.look(p[0], p[1], up, hd, pitch); await S.play(0.25); out.push(await S.shot(pre + id)); };
  await shoot('top', [x, y], 1.1, -89);
  await shoot('near', back(0.7, 0.25), 0.55, -38);
  await shoot('eye', back(1.6), 1.7, -40);
  await shoot('back', back(-2.2, 0.6), 1.2, -26, heading + 180);
  await shoot('away', back(4), 1.7, -16);
  return out;
}
export async function run(pre: string): Promise<object> {
  const S = s(), L = S.life; await S.ready; await L.ready; L.show(false); await S.play(1);
  const out: Record<string, unknown> = {};
  for (const [id, inland] of [['dry_', 27], ['damp_', 9], ['wash_', 3]] as const) { const m = await walk(-10, inland, [3.5, 1.5, 1.5]); out[id] = m.length; if (m.length > 5) await views(pre + id, m[4]); }
  return { ...out, drawn: S.prints?.drawn, told: L.told.slice(0, 2), err: S.renderer.getContext().getError() };
}
export async function others(pre: string): Promise<object> {
  const S = s(), L = S.life, out: Record<string, unknown> = {};
  const c = await drive(-14, 24, 3, H, 1), c2 = await drive(-14, 6, 2.4, H, -1); if (c2.length > 20) await views(`${pre}car2_`, c2[Math.floor(c2.length * 0.4)]); out.car = c.length; if (c.length > 20) await views(`${pre}car_`, c[Math.floor(c.length * 0.4)]);
  for (const [id, what] of [['horse_', 2], ['goat_', 3], ['dog_', 4], ['hen_', 5]] as const) { const m = L.marks.filter((x: any) => x.what === what).at(-6); out[id] = !!m; if (m) await views(pre + id, m, (m.dir * 180) / Math.PI); }
  return { ...out, drawn: S.prints?.drawn, err: S.renderer.getContext().getError() };
}

/** a preset's set, small enough for one go: a walk on dry and on washed sand, the car, the paws and hooves; a sun that shows shapes */
export async function preset(pre: string): Promise<object> {
  const S = s(), L = S.life, out: Record<string, unknown> = {}; await S.ready; await L.ready; L.show(false); S.sun(38, 190);
  const a = S.at(0, 8) as SPt; S.look(a[0], a[1], 2, H, -20);
  // (they go round in some 20 s, and mark only within the preset's reach of the camera; on Low not at all)
  for (let k = 0; k < 11 && S.q.shorePrints > 8 && [2, 4].some((w) => L.marks.filter((x: any) => x.what === w).length < 9); k++) await S.play(2);
  for (const [id, what] of [['horse_', 2], ['dog_', 4]] as const) { const m = L.marks.filter((x: any) => x.what === what).at(-9); out[id] = !!m; if (m) { S.look(m.x, -m.z, 0.9, H, -89); await S.play(0.3); await S.shot(`${pre}${id}top`); } }
  for (const [id, inland] of [['dry_', 27], ['wash_', 6]] as const) { const m = await walk(-10, inland, [3, 0, 1.5]); out[id] = m.length; if (m.length > 5) await views(pre + id, m[4]); }
  const c = await drive(-14, 16, 2.2, H, 1); out.car = c.length; if (c.length > 20) await views(`${pre}car_`, c[Math.floor(c.length * 0.4)]);
  return { ...out, drawn: S.prints?.drawn, q: [S.q.shorePrints, S.q.shoreSand, S.q.sandRelief], programs: S.renderer.info.programs.length, err: S.renderer.getContext().getError() };
}
