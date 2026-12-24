// The Sand patch and Sand kind checked as things of the editor (docs/research/sea-shore/06-editable.md, "Not done until"),
// on the shore playground, without the city: the editor's own store, sync, draw tool, path kind and module, over a small
// host whose ground and sand map are the page's. In the page (playground/shore.html?hold=1&ui=0):
//   (await import('/tools/shore/sandcheck.ts')).run()
// Back: a line a check, ok or what went wrong; and for every setting how much of the picture it changed.
import * as THREE from 'three';
import '../../src/editor/vendor/sculptor/modules/placement';
import { useEditor } from '../../src/editor/vendor/sculptor/state/store';
import { registerAccra, moduleFor, setPanes } from '../../src/editor/accra';
import { drawClick, drawCount, drawFinish, drawUndo, pickNodes, pickedNodes, showHandles } from '../../src/editor/draw';
import { setHost, type EditorHost } from '../../src/editor/host';
import { ringOf } from '../../src/editor/localRing';
import { pathTable } from '../../src/editor/pathKind';
import { changeKind, changePatch, copyKindRow, isSandKind, isSandPatch, kindRec, kindRowOf, kindsNow, patchRec, sandGroupModules, sandModule } from '../../src/editor/modules/sand';
import { installSync } from '../../src/editor/sync';
import { SAND_KINDS, kindsOf, patchesLaid, type SPt, type SandKindRec, type SandPatchRec } from '../../src/shore/settings';
import { beachNow, type Beach } from '../../src/render/shore/beach';
import type { WorldEditsData } from '../../src/data/worldEdits';

interface Shore {
  q: EditorHost['q']; camera: THREE.PerspectiveCamera; ground: EditorHost['terrain']; map: { settled: boolean } | null; beach: Beach | null; renderer: THREE.WebGLRenderer;
  look(x: number, y: number, agl: number, hd: number, p: number): void; draw(n?: number): Promise<void>; set(l: SandPatchRec[]): void; box(a: number, i: number, w: number, h: number): SPt[]; at(a: number, i: number): SPt;
}

export async function run(): Promise<{ lines: string[]; fields: Record<string, number>; failed: number }> {
  const S = (window as unknown as { __shore: Shore }).__shore, lines: string[] = [], data = {} as WorldEditsData;
  let failed = 0;
  const ok = (what: string, yes: boolean, more = '') => { if (!yes) failed++; lines.push(`${yes ? 'ok  ' : 'BAD '} ${what}${more ? ` (${more})` : ''}`); };
  const st = () => useEditor.getState(), settle = () => S.draw(2), patches = () => Object.values(st().entities).filter(isSandPatch), one = (id: string) => st().entities[id];
  S.set([]);
  setPanes({});
  setHost({ q: S.q, camera: S.camera, terrain: S.ground, worldEdits: { data }, scene: new THREE.Scene(), overlay: new THREE.Scene(), renderer: S.renderer, beach: () => S.beach } as unknown as EditorHost);
  registerAccra(sandModule());
  sandGroupModules().forEach(registerAccra);
  const mod = moduleFor('sandpatch')!, seed = () => Object.fromEntries(mod.seed!().reverse().map((e) => [e.id, e]));
  useEditor.setState({ entities: seed(), order: [], selectedIds: [], editing: true });
  installSync();
  await settle();
  ok('nine kinds as rows, none can be deleted', Object.values(st().entities).filter((e) => isSandKind(e) && e.data.undeletable).length === 9);
  mod.save!();
  ok('saved with nothing changed: nothing written', !data.sandKinds && !data.sandPatches, JSON.stringify(data));

  // ---- the picture, and how much of it changed
  const c = document.createElement('canvas'); c.width = 320; c.height = 200;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  const see = async (): Promise<Uint8ClampedArray> => { await S.draw(3); g.drawImage(S.renderer.domElement, 0, 0, 320, 200); return g.getImageData(0, 0, 320, 200).data; };
  const diff = (a: Uint8ClampedArray, b: Uint8ClampedArray) => { let s = 0; for (let i = 0; i < a.length; i += 4) s += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); return +(s / (a.length * 0.75)).toFixed(3); };
  // (a grain that flashes is one or two pixels: the pixels that got brighter are counted, at full size)
  const gl = S.renderer.getContext(), full = async (): Promise<Uint8Array> => { await S.draw(3); const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, b = new Uint8Array(w * h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b); return b; };
  const flashes = (a: Uint8Array, b: Uint8Array) => { let n = 0; for (let i = 1; i < a.length; i += 4) if (b[i] - a[i] > 8) n++; return n; };
  const v = S.at(0, 19);
  S.look(v[0], v[1], 1.7, 345, -32);
  const bare = await see(), noise = diff(bare, await see());
  lines.push(`     the same picture twice differs by ${noise}`);

  // ---- drawn
  const ring = S.box(0, 25, 9, 7);
  st().setTool('sand.draw');
  for (const p of [...ring, S.at(30, 30)]) drawClick('sand.draw', p[0], p[1]);
  drawUndo('sand.draw');
  ok('a point undone while drawing', drawCount() === 4, `${drawCount()} points`);
  drawFinish('sand.draw');
  const id = patches()[0]?.id;
  ok('drawn new, and picked', patches().length === 1 && st().selectedIds[0] === id, one(id)?.name);
  st().setTool('select');
  changePatch(id, (p) => { p.kind = 'stained'; });
  const laid = await see();
  ok('it shows on the beach', diff(bare, laid) > noise + 1, `${diff(bare, laid)}`);

  // ---- picked by a click
  const ray = (a: number, i: number) => { const p = S.at(a, i), h = S.ground.heightAt(p[0], p[1]); return new THREE.Ray(new THREE.Vector3(p[0], h + 20, -p[1]), new THREE.Vector3(0, -1, 0)); };
  const hit = (a: number, i: number) => mod.contextMenu!.hitTest!({ pointer: { x: 0, y: 0 }, ray: ray(a, i), selection: [], tool: 'select' } as never);
  ok('a click in it picks it, one beside it does not', hit(0, 25)?.entityId === id && !hit(9, 25));

  // ---- every setting moves something
  const fields: Record<string, number> = {};
  const tryIt = async (name: string, f: () => void) => { const was = await see(), keep = st().entities; f(); fields[name] = diff(was, await see()); useEditor.setState({ entities: keep }); await settle(); };
  const P = (name: string, f: (p: SandPatchRec) => void) => tryIt(`patch ${name}`, () => changePatch(id, f));
  await P('kind', (p) => { p.kind = 'shells'; });
  await P('cover', (p) => { p.cover = 0.4; });
  await P('dampness', (p) => { p.damp = 0.6; });
  await P('trodden', (p) => { p.trodden = 1; });
  await P('ripples', (p) => { p.ripples = 1; });
  await P('edge', (p) => { p.edge = p.ring.map(() => 1); });
  const kid = kindRowOf('stained')!.id, K = (name: string, f: (k: SandKindRec) => void) => tryIt(`kind ${name}`, () => changeKind(kid, f));
  await K('scan', (k) => { k.scan = 'trodden'; });
  await K('colour', (k) => { k.tint = [1.2, 1.1, 1]; });
  await K('relief', (k) => { k.relief = 3; });
  await K('size', (k) => { k.tile = 5; });
  await K('light and dark', (k) => { k.grain = 3; });
  await K('ripples', (k) => { k.ripples = 1; });
  await K('weed', (k) => { k.weed = 1; });
  await K('holds water', (k) => { k.water = 0.9; });
  for (const [k, d] of Object.entries(fields)) ok(`${k} moves the picture`, d > noise + 0.05, `${d}`);

  const keep = st().entities, dull = await full();
  changePatch(id, (p) => { p.sparkle = 10; });
  const own = flashes(dull, await full());
  useEditor.setState({ entities: keep });
  changeKind(kid, (k) => { k.sparkle = 10; });
  const ofKind = flashes(dull, await full());
  useEditor.setState({ entities: keep });
  ok('sparkle, the patch\'s own and its kind\'s: grains flash', own > 20 && ofKind > 20, `${own} and ${ofKind} pixels`);

  // ---- reshaped, an edge by node, moved, turned, scaled
  const n0 = ringOf(one(id));
  changePatch(id, (p) => { p.edge = [1, 0, 0, 0]; });
  st().pushHistory('Reshape');
  mod.pressAt; showHandles(n0, true); pickNodes([2]);
  ok('nodes can be picked', pickedNodes().join() === '2');
  (await import('../../src/editor/modules/sand')).sandPath.spec.set(one(id), [...n0.slice(0, 2), S.at(8, 31), ...n0.slice(2)] as never);
  let e = one(id);
  ok('a node added: the outline and each node\'s edge kept', ringOf(e).length === 5 && patchRec(e).edge?.[0] === 1 && patchRec(e).edge?.length === 5, JSON.stringify(patchRec(e).edge));
  st().undo();
  ok('undone', ringOf(one(id)).length === 4);
  st().redo();
  ok('done again', ringOf(one(id)).length === 5);
  st().undo();
  e = one(id);
  st().updateEntity(id, { position: [e.position[0] + 3, e.position[1], e.position[2]], rotation: [0, 0.3, 0], scale: [1.5, 1, 1.5] });
  const moved = ringOf(one(id)), mx = moved.reduce((s, p) => s + p[0], 0) / 4 - n0.reduce((s, p) => s + p[0], 0) / 4, len = (r: readonly (readonly number[])[]) => Math.hypot(r[1][0] - r[0][0], r[1][1] - r[0][1]);
  ok('moved, turned and scaled whole', Math.abs(mx - 3) < 0.05 && Math.abs(len(moved) / len(n0) - 1.5) < 0.01, `${mx.toFixed(2)} m, x${(len(moved) / len(n0)).toFixed(3)}`);
  const o3 = new THREE.Object3D(); o3.position.set(one(id).position[0] - 3, 0, one(id).position[2]);
  mod.preview!(one(id), o3);
  await settle();
  ok('a drag of the gizmo shows as it goes', S.map!.settled);
  st().updateEntity(id, { position: e.position, rotation: [0, 0, 0], scale: [1, 1, 1] });

  // ---- hidden, copied, merged, deleted, undone
  const before = await see();
  st().updateEntity(id, { visible: false });
  ok('hidden: the beach as it was', diff(bare, await see()) <= noise + 0.05, `${diff(bare, await see())}`);
  st().updateEntity(id, { visible: true });
  ok('shown again as it was', diff(before, await see()) <= noise + 0.05);
  st().updateEntity('g:sand', { visible: false });
  ok('the group\'s eye hides it', diff(bare, await see()) <= noise + 0.05);
  st().updateEntity('g:sand', { visible: true });
  st().duplicateEntities([id]);
  const two = patches().find((x) => x.id !== id)!;
  ok('Duplicate: a second beside it, same settings', !!two && Math.abs(ringOf(two)[0][0] - ringOf(one(id))[0][0] - 4) < 0.05 && patchRec(two).kind === 'stained', two?.name);
  st().mergeEntities([id, two.id]);
  ok('Merge: one patch round both', patches().length === 1 && ringOf(patches()[0]).length > 4 && patchRec(patches()[0]).kind === 'stained', `${patches().length} patches, ${ringOf(patches()[0]).length} nodes`);
  st().undo();
  ok('a merge undone', patches().length === 2);
  st().removeEntities([two.id]);
  ok('Delete', patches().length === 1);

  // ---- one over another: the higher in Layers on top, at once
  {
    st().duplicateEntities([id]);
    const top = patches().find((x) => x.id !== id)!;
    st().updateEntity(top.id, { position: one(id).position });
    changePatch(top.id, (p) => { p.kind = 'shells'; });
    const a = await see(), order = Object.keys(st().entities).filter((k) => isSandPatch(one(k)));
    st().moveEntities([order[1]], 'g:sand', order[0]);
    const b = await see();
    st().undo();
    ok('another order in Layers: the other one on top at once, and back', diff(a, b) > noise + 1 && diff(a, await see()) <= noise + 0.05, `${diff(a, b)}`);
    st().removeEntities([top.id]);
  }

  // ---- the kinds: copied, renamed, used, deleted, brought back
  copyKindRow('rippled', id);
  const made = patchRec(one(id)).kind;
  ok('a kind of its own: copied, and the patch takes it', made !== 'rippled' && kindsNow().length === 10, kindsNow().at(-1)!.name);
  changeKind(kindRowOf(made)!.id, (k) => { k.name = 'Kokrobite'; k.tint = [1.3, 1.2, 1.1]; });
  ok('renamed', kindRowOf(made)!.name === 'Kokrobite');
  st().duplicateEntities([kindRowOf(made)!.id]);
  await settle();
  const dup = kindsNow().slice(9).find((k) => k.id !== made)!;
  ok('Duplicate on a kind: a kind of its own', kindsNow().length === 11 && new Set(kindsNow().map((k) => k.id)).size === 11 && dup.from === made, `${dup.name}, from ${dup.from}`);
  st().removeEntities([kindRowOf('damp')!.id]);
  ok('one of the nine cannot be deleted', !!kindRowOf('damp'));
  mod.save!();
  const file = JSON.parse(JSON.stringify(data)) as WorldEditsData;
  ok('saved', file.sandPatches?.length === 1 && file.sandKinds?.length === 2 && file.sandPatches[0].kind === made, `${JSON.stringify(file).length} bytes`);
  const shown0 = await see();
  st().removeEntities([kindRowOf(made)!.id]);
  ok('a kind deleted: its patches take the one it was copied from', patchRec(one(id)).kind === 'rippled');
  mod.save!();
  ok('and are saved with it', data.sandPatches![0].kind === 'rippled' && data.sandKinds!.length === 1);
  st().undo();
  ok('undone: the kind and its patches back', patchRec(one(id)).kind === made && diff(shown0, await see()) <= noise + 0.05);

  // ---- loaded again: in the editor, and in the game without it
  Object.assign(data, file);
  useEditor.setState({ entities: seed(), selectedIds: [] });
  ok('loaded again in the editor: the same picture', diff(shown0, await see()) <= noise + 0.05, `${diff(shown0, await see())}`);
  mod.save!();
  ok('saved again: the same file', JSON.stringify([data.sandPatches, data.sandKinds]) === JSON.stringify([file.sandPatches, file.sandKinds]));
  const kinds = kindsOf(file.sandKinds);
  S.beach!.set({ ...beachNow({}), kinds });
  await S.draw(2);
  S.beach!.set({ ...beachNow({}), kinds, patches: patchesLaid(file.sandPatches, kinds) });
  ok('laid by the game from the file: the same picture', diff(shown0, await see()) <= noise + 0.05, `${diff(shown0, await see())}`);
  st().removeEntities([id]);
  ok('the last patch deleted: the bare beach', diff(bare, await see()) <= noise + 0.05, `${diff(bare, await see())}`);

  const t = pathTable().find((x) => x.kind === 'sandpatch')!;
  lines.push(`     path kind: ${Object.entries(t.features).filter(([, w]) => w === true).map(([f]) => f).join(', ')}`, ...Object.entries(t.features).filter(([, w]) => w !== true).map(([f, w]) => `     not ${f}: ${w}`));
  ok('nine kinds in the shader\'s order', SAND_KINDS.every((k, i) => kindsNow()[i].id === k.id), kindRec(kindRowOf('loose')!).name);
  return { lines, fields, failed };
}
