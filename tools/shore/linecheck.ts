// Wrack lines, tracks, print shapes and splash points checked as things of the editor (docs/research/sea-shore/06-editable.md,
// "Not done until"), on the shore playground, without the city: as sandcheck.ts does for the sand patches. In the page
// (playground/shore.html?q=high&hold=1&ui=0):
//   (await import('/tools/shore/linecheck.ts')).run()
// Back: a line a check, ok or what went wrong; and for every setting how much of the picture it changed.
import * as THREE from 'three';
import '../../src/editor/vendor/sculptor/modules/placement';
import type { EntityBase } from '../../src/editor/vendor/sculptor/core/types';
import { useEditor } from '../../src/editor/vendor/sculptor/state/store';
import { registerAccra, moduleFor, setPanes, type AccraModule } from '../../src/editor/accra';
import { drawClick, drawFinish } from '../../src/editor/draw';
import { setHost, type EditorHost } from '../../src/editor/host';
import { rowPts } from '../../src/editor/lines';
import { pathTable } from '../../src/editor/pathKind';
import { breakAt, breakAway, gapsIn } from '../../src/editor/paths';
import { sandGroupModules, sandModule } from '../../src/editor/modules/sand';
import { changeLine, changeShape, copyShape, isPrintShape, isTrack, isWrack, printShapesModule, shapeRowOf, shapesNow, shoreGroupModules, trackPath, trackRec, tracksModule, wrackPath, wrackRec, wracksModule } from '../../src/editor/modules/shoreLines';
import { changeSplash, isSplash, splashGroupModule, splashPointsModule, splashRec } from '../../src/editor/modules/splashPoints';
import { installSync } from '../../src/editor/sync';
import type { Beach } from '../../src/render/shore/beach';
import type { SPt } from '../../src/shore/settings';
import type { TrackRec, WrackRec } from '../../src/shore/lines';
import type { WorldEditsData } from '../../src/data/worldEdits';

interface Shore {
  q: EditorHost['q']; camera: THREE.PerspectiveCamera; ground: EditorHost['terrain']; beach: Beach | null; renderer: THREE.WebGLRenderer;
  look(x: number, y: number, agl: number, hd: number, p: number): void; draw(n?: number): Promise<void>; at(a: number, i: number): SPt; set(l: never[]): void; lines(o: object): void;
}

export async function run(only = 'wrack,track,shape,splash'): Promise<{ lines: string[]; fields: Record<string, number>; failed: number }> {
  const S = (window as unknown as { __shore: Shore }).__shore, lines: string[] = [], data = {} as WorldEditsData, fields: Record<string, number> = {};
  let failed = 0;
  const ok = (what: string, yes: boolean, more = '') => { if (!yes) failed++; lines.push(`${yes ? 'ok  ' : 'BAD '} ${what}${more ? ` (${more})` : ''}`); };
  const st = () => useEditor.getState(), one = (id: string): EntityBase => st().entities[id], rows = (is: (e: EntityBase) => boolean) => Object.values(st().entities).filter(is);
  S.set([]);
  S.lines({ wracks: [], tracks: [] });
  setPanes({});
  setHost({ q: S.q, camera: S.camera, terrain: S.ground, worldEdits: { data }, scene: new THREE.Scene(), overlay: new THREE.Scene(), renderer: S.renderer, beach: () => S.beach } as unknown as EditorHost);
  const mods: Record<string, AccraModule> = { wrack: wracksModule(), track: tracksModule(), shape: printShapesModule(), splash: splashPointsModule() };
  [sandModule(), ...sandGroupModules(), ...Object.values(mods), ...shoreGroupModules(), splashGroupModule()].forEach(registerAccra);
  const seeds = () => Object.fromEntries([moduleFor('sandpatch')!, ...Object.values(mods)].flatMap((m) => m.seed!().reverse()).map((e) => [e.id, e]));
  useEditor.setState({ entities: seeds(), order: [], selectedIds: [], editing: true });
  installSync();
  // (the worker and the pictures of the weed and prints come a frame or two behind: drawn until two pictures are alike)
  const c = document.createElement('canvas'); c.width = 320; c.height = 200;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  const diff = (a: Uint8ClampedArray, b: Uint8ClampedArray) => { let s = 0; for (let i = 0; i < a.length; i += 4) s += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); return +(s / (a.length / 4)).toFixed(3); };
  const shot = async () => { await S.draw(2); g.drawImage(S.renderer.domElement, 0, 0, 320, 200); return g.getImageData(0, 0, 320, 200).data; };
  const see = async () => { let a = await shot(); for (let i = 0; i < 12; i++) { await new Promise((r) => setTimeout(r, 60)); const b = await shot(); if (diff(a, b) < 0.02) return b; a = b; } return a; };
  const v = S.at(0, 17);
  S.look(v[0], v[1], 1.7, 345, -32);
  const bare = await see(), noise = Math.max(0.02, diff(bare, await see()));
  lines.push(`     the same picture twice differs by ${noise}`);
  const saveAll = () => { for (const m of Object.values(mods)) m.save!(); };
  saveAll();
  ok('saved with nothing changed: nothing written', !data.wracks && !data.tracks && !data.printShapes && !data.splashPoints, JSON.stringify(data).slice(0, 80));

  for (const kind of ['wrack', 'track'] as const) {
    if (!only.includes(kind)) continue;
    const is = kind === 'wrack' ? isWrack : isTrack, path = kind === 'wrack' ? wrackPath : trackPath, mod = mods[kind], rec = (e: EntityBase): WrackRec | TrackRec => (kind === 'wrack' ? wrackRec(e) : trackRec(e)), say = (t: string) => `${kind}: ${t}`;
    const all = () => rows(is);
    // ---- drawn, seen, picked
    for (const p of [S.at(-5, 20), S.at(-1, 20.8), S.at(5, 20)]) drawClick(`${kind}.draw`, p[0], p[1]);
    drawFinish(`${kind}.draw`);
    const id = all()[0]?.id;
    ok(say('drawn new, and picked'), all().length === 1 && st().selectedIds[0] === id, one(id)?.name);
    if (kind === 'track') changeLine<TrackRec>(id, (r) => { r.who = 'bare'; r.count = 4; r.spread = 1.5; r.worn = 0; r.weight = 1.5; });
    const laid = await see();
    ok(say('it shows on the beach'), diff(bare, laid) > noise * 2, `${diff(bare, laid)}`);
    const ray = (p: SPt) => new THREE.Ray(new THREE.Vector3(p[0], S.ground.heightAt(p[0], p[1]) + 20, -p[1]), new THREE.Vector3(0, -1, 0));
    const hit = (a: number, i: number) => mod.contextMenu!.hitTest!({ pointer: { x: 0, y: 0 }, ray: ray(S.at(a, i)), selection: [], tool: 'select' } as never);
    ok(say('a click on it picks it, one beside it does not'), hit(-1, 20.8)?.entityId === id && !hit(-1, 26));
    // ---- every setting moves something
    const F = async (name: string, f: (r: never) => void) => { const was = await see(), keep = st().entities; changeLine(id, f as never); const d = (fields[say(name)] = diff(was, await see())); useEditor.setState({ entities: keep }); await see(); ok(say(`${name} moves the picture`), d > noise * 1.5, `${d}`); };
    if (kind === 'wrack') {
      await F('width', (r: WrackRec) => { r.width = 3; });
      await F('weed', (r: WrackRec) => { r.weed = 0; });
      await F('shells', (r: WrackRec) => { r.shells = r.shells > 0.5 ? 0 : 1; });
      await F('rubbish', (r: WrackRec) => { r.litter = 12; });
      await F('broken', (r: WrackRec) => { r.broken = 0.9; });
      await F('damp', (r: WrackRec) => { r.damp = r.damp === 0.9 ? 0 : 0.9; });
    } else {
      await F('who', (r: TrackRec) => { r.who = 'horse'; });
      await F('shape', (r: TrackRec) => { r.shape = 'trainer'; });
      await F('size', (r: TrackRec) => { r.size = 1.8; });
      await F('how many', (r: TrackRec) => { r.count = 1; });
      await F('how wide apart', (r: TrackRec) => { r.spread = 4; });
      await F('how old', (r: TrackRec) => { r.worn = 0.85; });
      await F('how hard', (r: TrackRec) => { r.weight = 0.3; });
      await F('dealt again', (r: TrackRec) => { r.seed += 3; });
    }
    // ---- reshaped, broken, moved, undone
    const n0 = rowPts(one(id));
    st().pushHistory('Reshape');
    path.spec.set(one(id), [n0[0], S.at(-3, 22) as never, ...n0.slice(1)], []);
    ok(say('a node added'), rowPts(one(id)).length === 4);
    st().undo();
    ok(say('undone'), rowPts(one(id)).length === 3);
    const cut = breakAt({ q: [...n0], gaps: [] }, [1]);
    path.spec.set(one(id), cut.q, cut.gaps);
    ok(say('broken apart: one row in two parts'), gapsIn(one(id).data, rowPts(one(id)).length).length === 1 && all().length === 1);
    const away = breakAway({ q: [...rowPts(one(id))], gaps: gapsIn(one(id).data, rowPts(one(id)).length) }, [1]);
    ok(say('a part broken away would be a line of its own'), away.away.length === 1 && away.away[0].length >= 2);
    path.spec.set(one(id), n0, []);
    const e = one(id), home = e.position;
    st().updateEntity(id, { position: [home[0] + 2, home[1], home[2]], rotation: [0, 0.4, 0] });
    ok(say('moved and turned whole'), Math.abs(rowPts(one(id)).reduce((s, p) => s + p[0], 0) - n0.reduce((s, p) => s + p[0], 0)) > 3);
    st().updateEntity(id, { position: home, rotation: [0, 0, 0] });
    // ---- looked at alone: it stays, the camera is given a place, and all is back after
    {
      const how = mod.inspect!(one(id))!, v = await how.open(id), before = await see();
      const seen = typeof v !== 'string' && !!v.from && Math.hypot(v.from.x - S.at(0, 20)[0], v.from.z + S.at(0, 20)[1]) < 12;
      if (typeof v !== 'string') { v.start(); const solo = await see(); v.stop(); ok(say('inspected alone: it is still there, and all is back after'), seen && diff(bare, solo) > noise && diff(before, await see()) <= noise * 2 + 0.05, v.note); } else ok(say('inspected alone'), false, v);
    }
    // ---- hidden, copied, merged, deleted, undone
    st().updateEntity(id, { visible: false });
    ok(say('hidden: the beach as it was'), diff(bare, await see()) <= noise * 2 + 0.05, `${diff(bare, await see())}`);
    st().updateEntity(id, { visible: true });
    ok(say('shown again as it was'), diff(laid, await see()) <= noise * 2 + 0.05, `${diff(laid, await see())}`);
    st().duplicateEntities([id]);
    const two = all().find((x) => x.id !== id)!;
    ok(say('Duplicate: a second beside it, same settings'), !!two && JSON.stringify({ ...one(id).data.look as object, seed: 0 }) === JSON.stringify({ ...two.data.look as object, seed: 0 }), two?.name);
    st().mergeEntities([id, two.id]);
    ok(say('Merge: one line of both'), all().length === 1 && rowPts(all()[0]).length >= 5, `${all().length} rows, ${rowPts(all()[0]).length} nodes`);
    st().undo();
    ok(say('a merge undone'), all().length === 2);
    st().removeEntities([two.id]);
    ok(say('Delete'), all().length === 1);
    // ---- saved and loaded
    saveAll();
    const file = JSON.parse(JSON.stringify(data)) as WorldEditsData, was = await see(), key = kind === 'wrack' ? 'wracks' : 'tracks';
    ok(say('saved'), file[key]?.length === 1, `${JSON.stringify(file[key]).length} bytes`);
    useEditor.setState({ entities: seeds(), selectedIds: [] });
    ok(say('loaded again: the same picture'), diff(was, await see()) <= noise * 2 + 0.05, `${diff(was, await see())}`);
    saveAll();
    ok(say('saved again: the same file'), JSON.stringify(data[key]) === JSON.stringify(file[key]));
    if (kind === 'track' && only.includes('shape')) {
      // ---- the shapes: changed under a track that leaves one, copied, deleted
      const tid = all()[0].id;
      changeLine<TrackRec>(tid, (r) => { r.shape = 'trainer'; });
      const row = shapeRowOf('trainer')!, S2 = async (name: string, f: (r: ReturnType<typeof shapesNow>[number]) => void) => { const a = await see(), keep = st().entities; changeShape(row.id, f); const d = (fields[`shape: ${name}`] = diff(a, await see())); useEditor.setState({ entities: keep }); await see(); ok(`shape: ${name} moves the picture`, d > noise * 1.5, `${d}`); };
      await S2('length', (r) => { r.length = 1.7; });
      await S2('width', (r) => { r.width = 1.7; });
      await S2('depth', (r) => { r.depth = 0.2; });
      await S2('rim', (r) => { r.rim = 3; });
      await S2('picture', (r) => { r.pic = 10; });
      const n = shapesNow().length;
      copyShape('trainer');
      const own = rows(isPrintShape).find((x) => !x.data.undeletable)!;
      ok('shape: copied, a row of its own', shapesNow().length === n + 1 && !!own, own?.name);
      changeShape(own.id, (r) => { r.name = 'Kobby\'s boot'; r.length = 1.3; });
      changeLine<TrackRec>(tid, (r) => { r.shape = own.data.sid as string; });
      saveAll();
      ok('shape: saved', data.printShapes?.length === 1, JSON.stringify(data.printShapes).slice(0, 120));
      st().removeEntities([shapeRowOf('trainer')!.id]);
      ok('shape: one of the sixteen cannot be deleted', !!shapeRowOf('trainer'));
      const withOwn = await see();
      st().removeEntities([own.id]);
      ok('shape: a made one deleted, its track still laid', shapesNow().length === n && all().length === 1 && diff(bare, await see()) > noise, `${diff(withOwn, await see())}`);
      st().undo();
      ok('shape: undone', shapesNow().length === n + 1 && diff(withOwn, await see()) <= noise * 2 + 0.05);
    }
    st().removeEntities(all().map((x) => x.id));
    ok(say('the last deleted: the bare beach'), diff(bare, await see()) <= noise * 2 + 0.05, `${diff(bare, await see())}`);
    const t = pathTable().find((x) => x.kind === kind)!;
    lines.push(`     path kind: ${Object.entries(t.features).filter(([, w]) => w === true).map(([f]) => f).join(', ')}`);
  }
  if (only.includes('splash')) {
    const mod = mods.splash, all = () => rows(isSplash), p = S.at(0, 21), h = S.ground.heightAt(p[0], p[1]);
    st().addEntities([mod.createEntity!([p[0], h, -p[1]]) as EntityBase], undefined, 'New splash point');
    const id = all()[0]?.id;
    ok('splash: put down where the ground was clicked', all().length === 1 && Math.abs(one(id).position[1] - Math.max(h, 0)) < 0.01, one(id)?.name);
    changeSplash(id, (r) => { r.high = 5; r.every = 1.5; r.surf = false; r.lift = 1; });
    ok('splash: its settings kept, and lifted', splashRec(one(id)).high === 5 && Math.abs(one(id).position[1] - Math.max(h, 0) - 1) < 0.01);
    st().duplicateEntities([id]);
    ok('splash: Duplicate', all().length === 2);
    st().updateEntity(all()[1].id, { visible: false });
    saveAll();
    const file = JSON.stringify(data.splashPoints);
    ok('splash: saved, the hidden one as hidden', data.splashPoints?.length === 2 && data.splashPoints.filter((r) => r.hidden).length === 1, file);
    useEditor.setState({ entities: seeds(), selectedIds: [] });
    saveAll();
    ok('splash: loaded and saved again: the same file', JSON.stringify(data.splashPoints) === file);
    st().removeEntities(all().map((x) => x.id));
    saveAll();
    ok('splash: deleted, nothing left in the file', !data.splashPoints);
    st().undo();
    ok('splash: undone', all().length === 2);
    st().removeEntities(all().map((x) => x.id));
  }
  return { lines, fields, failed };
}
