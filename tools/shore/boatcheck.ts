// The Boat section and the Hull hole checked as things of the editor (docs/research/sea-shore/06-editable.md, "Not done until"),
// on the shore playground's real sea, without the city: a canoe off Labadi, the editor's own store, sync and modules. In the page
// (playground/shore.html?q=high&hold=1&ui=0&wash=2):
//   (await import('/tools/shore/boatcheck.ts')).run()
// Back: a line a check, ok or what went wrong.
import * as THREE from 'three';
import '../../src/editor/vendor/sculptor/modules/placement';
import type { EntityBase } from '../../src/editor/vendor/sculptor/core/types';
import { useEditor } from '../../src/editor/vendor/sculptor/state/store';
import { registerAccra, setPanes } from '../../src/editor/accra';
import { setHost, type EditorHost } from '../../src/editor/host';
import { assetsModule } from '../../src/editor/modules/assets';
import { addHole, changeHole, holeRec, holesIn, hullHolesModule, isHole } from '../../src/editor/modules/hullHoles';
import { installSync } from '../../src/editor/sync';
import { HOLES_MOST, HOW } from '../../src/shore/boats';
import type { Floods } from '../../src/render/shore/boats';
import type { PlacedAssets } from '../../src/render/placedAssets';
import type { WorldEditsData } from '../../src/data/worldEdits';

interface Shore {
  q: EditorHost['q']; camera: THREE.PerspectiveCamera; ground: EditorHost['terrain']; renderer: THREE.WebGLRenderer; floods: Floods | null;
  real: { assets: PlacedAssets | null; floods: Floods | null } | null;
  look(x: number, y: number, agl: number, hd: number, p: number): void; draw(n?: number): Promise<void>; play(sec: number): Promise<void>; at(a: number, i: number): [number, number]; boats(l: never[]): Promise<void>;
}

export async function run(): Promise<{ lines: string[]; failed: number }> {
  const S = (window as unknown as { __shore: Shore }).__shore, lines: string[] = [];
  let failed = 0;
  const ok = (what: string, yes: boolean, more = '') => { if (!yes) failed++; lines.push(`${yes ? 'ok  ' : 'BAD '} ${what}${more ? ` (${more})` : ''}`); };
  await S.boats([]);
  const p = S.at(0, -26), data = { assets: [{ id: 'try', asset: 'accra/canoe#18', x: p[0], y: p[1], dz: 0, turn: 0.2, scale: [1, 1, 1] }] } as unknown as WorldEditsData;
  setPanes({});
  setHost({ q: S.q, camera: S.camera, terrain: S.ground, worldEdits: { data }, scene: new THREE.Scene(), overlay: new THREE.Scene(), renderer: S.renderer, placedAssets: () => Promise.resolve(S.real!.assets), floods: () => S.real!.floods, beach: () => null, models: () => null } as unknown as EditorHost);
  const assets = assetsModule(), holes = hullHolesModule();
  for (const m of [assets, holes]) registerAccra(m);
  const st = () => useEditor.getState(), one = (id: string): EntityBase => st().entities[id], seed = () => Object.fromEntries([...holes.seed!().reverse(), ...assets.seed!().reverse()].map((e) => [e.id, e]));
  useEditor.setState({ entities: seed(), order: [], selectedIds: [], editing: true });
  installSync();
  await S.real!.assets!.set(data.assets!);
  const s = S.at(-7, -19);
  S.look(s[0], s[1], 3, 130, -14);
  await S.play(2);
  const boat = 'asset:try', how = () => S.real!.floods!.how('try'), all = () => Object.values(st().entities).filter(isHole);
  const until = async (f: () => boolean, sec: number) => { for (let t = 0; t < sec && !f(); t += 0.5) await S.play(0.5); return f(); };
  ok('her row is there, sound', !!one(boat) && how() === null);

  // ---- a hole: made from the panel, clicked on the hull, changed
  const first = addHole(boat)!;
  st().addEntity(first);
  ok('a hole made, filed under her', holesIn(boat).length === 1 && one(first.id).parentId === boat, one(first.id)?.name);
  ok('it lets the sea in', await until(() => (how()?.flow ?? 0) > 1, 6), `${how()?.flow.toFixed(1)} l/s, ${HOW[how()?.state ?? 0]}`);
  const at = S.real!.floods!.spot('try', 0.6, 40)!.at;
  const second = holes.createEntity!([at.x, at.y, at.z]) as EntityBase | null;
  if (second) st().addEntity(second);
  ok('one more where the hull is clicked', !!second && Math.abs(holeRec(second).along - 0.6) < 0.02 && Math.abs(holeRec(second).round - 40) < 4, second ? JSON.stringify([holeRec(second).along, holeRec(second).round]) : 'none');
  const said = holes.createEntity!([at.x + 30, at.y, at.z]) as EntityBase | null;
  ok('a click off her makes none, and says why', !said);
  if (second) {
    const f0 = how()!.flow;
    changeHole(second.id, (r) => { r.r = 0.3; r.long = 2; });
    ok('larger: more comes in', await until(() => (how()?.flow ?? 0) > f0 * 2, 5), `${f0.toFixed(1)} -> ${how()?.flow.toFixed(1)} l/s`);
  }
  for (const h of all()) changeHole(h.id, (r) => { r.plug = true; });
  ok('boarded up: nothing comes in', await until(() => Math.abs(how()?.flow ?? 9) < 0.5, 5), `${how()?.flow.toFixed(2)} l/s, ${((how()?.water ?? 0) * 1000).toFixed(0)} litres in her`);
  const w0 = how()!.water;
  st().updateEntity(boat, { data: { ...one(boat).data, boat: { bail: true } } });
  ok('baled: the water goes down', await until(() => (how()?.water ?? 9) < w0 * 0.8, 12), `${(w0 * 1000).toFixed(0)} -> ${((how()?.water ?? 0) * 1000).toFixed(0)} litres`);

  // ---- looked at alone, square on
  const seen = await holes.inspect!(one(first.id))!.open(first.id), spot = S.real!.floods!.spot('try', holeRec(one(first.id)).along, holeRec(one(first.id)).round)!.at;
  ok('Inspect: the camera a little off it', typeof seen !== 'string' && !!seen.from && Math.hypot(seen.from.x - spot.x, seen.from.y - spot.y, seen.from.z - spot.z) < 4, typeof seen === 'string' ? seen : seen.note);

  // ---- copied, hidden, deleted, undone
  st().duplicateEntities([first.id]);
  await S.draw(2);
  ok('Duplicate: another beside it, its own tear', all().length === 3 && new Set(all().map((e) => holeRec(e).seed)).size === 3 && new Set(all().map((e) => holeRec(e).along)).size === 3);
  st().updateEntity(first.id, { visible: false });
  ok('hidden', !!holeRec(one(first.id)).hidden);
  st().updateEntity(first.id, { visible: true });
  st().removeEntities([first.id]);
  ok('Delete', all().length === 2);
  st().undo();
  ok('undone', all().length === 3);
  for (let k = all().length; k < HOLES_MOST; k++) st().addEntity(addHole(boat, { along: 0.1 + k * 0.1, round: 120 })!);
  ok(`${HOLES_MOST} at the most`, all().length === HOLES_MOST && addHole(boat) === null);
  st().duplicateEntities([boat]);
  await S.draw(2);
  const twin = Object.values(st().entities).find((e) => e.kind === 'asset' && e.id !== boat);
  ok('she is copied with her holes', !!twin && holesIn(twin.id).length === HOLES_MOST, `${twin ? holesIn(twin.id).length : 'no copy'}`);

  // ---- saved, loaded, gone with her
  if (twin) st().removeEntities([twin.id]);
  ok('she is deleted with her holes', all().length === HOLES_MOST);
  st().updateEntity(boat, { data: { ...one(boat).data, boat: { load: 1200, age: 0.8 } } });
  await new Promise((r) => setTimeout(r, 600));
  await S.draw(2);
  holes.save!(); assets.save!();
  const file = JSON.parse(JSON.stringify(data)) as WorldEditsData;
  ok('saved', file.hullHoles?.length === HOLES_MOST && file.assets?.[0].boat?.load === 1200, `${JSON.stringify(file.hullHoles).length} bytes`);
  useEditor.setState({ entities: seed(), selectedIds: [] });
  holes.save!();
  ok('loaded and saved again: the same file', JSON.stringify(data.hullHoles) === JSON.stringify(file.hullHoles));
  st().removeEntities([boat]);
  await new Promise((r) => setTimeout(r, 300));
  holes.save!();
  ok('her row deleted: no hole left in the file', !data.hullHoles && all().length === 0, `${all().length} rows`);
  return { lines, failed };
}
