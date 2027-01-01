// A project's own roads on a page of their own (playground/roads.html, dev only): what the Cars pack draws of them (src/roads/own, its worker,
// wasm/clay-roads) on a project's floor and under its sky (src/player/scene.ts), with the panel the editor has of them, and nothing else on.
//   ?q=<preset>&qset=…   &packs=sky,water   &night=1   &set=<a set below>   &ui=0   &hold=1 draws only when asked
// Click a road to pick it. window.__roads: { ready, sets, roads(), use(name), set(list), pick(id), patch(id, p), view(x, n, high, yaw, pitch), draw(), night(on), made, stats() }
import { useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { Route } from 'lucide-react';
import * as THREE from 'three';
import '../editor/ui/carsLibrary.css';
import './playground.css';
import '@sculptor/styles.css';
import '../editor/editor.css';
import { FreeCamera } from '../camera/freecam';
import { MouseNav } from '../camera/mouseNav';
import { getQuality } from '../core/quality';
import { PACKS, type PackId } from '../data/packs';
import type { ProjectFile } from '../data/project';
import type { WorldEditsData } from '../data/worldEdits';
import { ownRoadTabs } from '../editor/panels/ownRoad';
import { Panel } from '../editor/ui/panel/Panel';
import { group, note, row, select, slider, toggle, type Items } from '../editor/ui/panel/items';
import { initGround } from '../gen/groundKernel';
import { TerrainSampler } from '../gen/terrainSampler';
import { Frame } from '../geo/frame';
import { canvasFor, flatGround, floorOf, frameOf, plainUniforms, projectScene } from '../player/scene';
import type { Picker } from '../render/picker';
import { ownRoads } from '../roads/own';
import type { PathAdded } from '../traffic/pathEdits';
import { measureView, viewRect } from '../ui/viewport';

const params = new URLSearchParams(location.search), q = getQuality(params), ui = params.get('ui') !== '0', hold = params.get('hold') === '1';
const on = new Set(params.get('packs')?.split(',')), packs: ReadonlySet<PackId> = new Set(PACKS.map((p) => p.id).filter((id) => id !== 'cars' && on.has(id)));

type Pt = [number, number];
const road = (id: string, pts: Pt[], o: Partial<PathAdded> = {}): PathAdded => ({ id, name: id, lf: 1, lb: 1, cls: 10, hw: 3, swl: 0, swr: 0, noWalkL: true, noWalkR: true, pts, ...o });
const walk = (w = 2.4, pave = 'pavers'): object => ({ on: { curb: true, footway: true }, footway: { w, pave, pavers: { scheme: 'grey' } } });
const both = (s: object): { l: object; r: object } => ({ l: s, r: s }), ring = (r: number, x: number, y: number): Pt[] => Array.from({ length: 13 }, (_, i) => [x + r * Math.cos((i * Math.PI) / 6), y + r * Math.sin((i * Math.PI) / 6)]);
const SETS: Record<string, { says: string; roads: PathAdded[] }> = {
  'A few streets': { says: 'A main road, streets that cross it and join it, a bend, a one-way street and a track', roads: [
    road('Main road', [[-220, 0], [-60, 0], [60, 14], [240, 14]], { lf: 2, lb: 2, cls: 4, hw: 6.4, sides: both(walk(3)) }),
    road('Cross street', [[-20, -160], [-20, 0], [-28, 150]], { sides: both(walk(2)) }),
    road('Side street', [[90, 14], [100, 70], [60, 120], [-26, 110]]),
    road('One way', [[-110, 0], [-110, -90], [-20, -90]], { lb: 0, hw: 2 }),
    road('Track', [[160, 14], [175, -60], [140, -130]], { look: { material: 'dirt' }, sides: both({ on: { curb: false } }), hw: 2.6 }),
  ] },
  'One new road': { says: 'As it is drawn, nothing set', roads: [road('Road', [[-80, 0], [0, 10], [80, 0]])] },
  'Every surface': { says: 'The eight materials side by side', roads: ['asphalt', 'asphaltWorn', 'asphaltDusty', 'concrete', 'pavers', 'laterite', 'dirt', 'gravel'].map((m, i) => road(m, [[-90, i * 14], [90, i * 14]], { look: { material: m } })) },
  'Hard junctions': { says: 'Sharp angles, five ways, an end on an end, unlike sides, a ring', roads: [
    road('Sharp', [[-90, -20], [0, 0], [90, -22]]), road('Sharper', [[0, 0], [80, 30]], { sides: both(walk(1.6, 'concrete')) }), road('Fifth', [[0, 0], [-30, 80]], { lf: 2, lb: 2, hw: 6 }),
    road('Ring', ring(28, 140, -20), { lb: 0, hw: 3.5, sides: both(walk(1.5)) }), road('On an end', [[-90, -20], [-120, 40]], { look: { material: 'concrete' } }), road('Tight', [[-60, 90], [-20, 95], [-25, 130], [-70, 120]], { sides: both(walk(2)) }),
  ] },
};
const file: ProjectFile = { clay: 1, name: 'Roads', engine: '', block: 250, grid: [16, 16] }, data: WorldEditsData = { v: 1, settings: {}, blocks: {}, landmarks: {} };
let setIs = params.get('set') ?? 'A few streets', roads: PathAdded[] = structuredClone(SETS[setIs]?.roads ?? []), picked = '', version = 0, night = params.get('night') === '1';
const listen = new Set<() => void>(), told = (): void => { version++; for (const f of listen) f(); };

async function start(): Promise<void> {
  if (!ui) document.getElementById('pg-view')!.style.cssText = 'right:0;width:100%';
  await initGround();
  const canvas = document.getElementById('pg-view') as HTMLCanvasElement, look = canvasFor(packs, q), frame = new Frame(frameOf(file));
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: look.antialias, stencil: true, preserveDrawingBuffer: hold });
  renderer.setPixelRatio(look.ratio); renderer.autoClear = false; renderer.info.autoReset = false;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 1, 0.2, 90000), shared = plainUniforms(), terrain = new TerrainSampler(flatGround(frame, 0, location.origin));
  const resize = (): void => { measureView(canvas); camera.aspect = viewRect.w / viewRect.h; camera.updateProjectionMatrix(); renderer.setSize(viewRect.w, viewRect.h, false); };
  resize(); addEventListener('resize', resize);
  const w = await projectScene({ renderer, scene, camera, terrain, frame, shared, q, floor: floorOf(file, data), dataRoot: location.origin, data: () => data, packs });
  addEventListener('resize', w.resize);
  const made = ownRoads({ renderer, scene, camera, shared, q, level: 0 }), lay = (): void => { made.set(roads); told(); void made.settled().then(told); };
  const ray = new THREE.Raycaster(), at = new THREE.Vector2(), flat = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const aim = (x: number, y: number): THREE.Raycaster => { at.set(((x - viewRect.x) / viewRect.w) * 2 - 1, 1 - ((y - viewRect.y) / viewRect.h) * 2); camera.updateMatrixWorld(); ray.setFromCamera(at, camera); return ray; };
  const cam = new FreeCamera(camera, terrain, frame.ring), nav = new MouseNav(cam, canvas, { pick: (_: THREE.PerspectiveCamera, x: number, y: number) => aim(x, y).ray.intersectPlane(flat, new THREE.Vector3()) } as Picker, terrain);
  void nav;
  const view = (x: number, n: number, high: number, yaw: number, pitch: number): void => { cam.set({ x, y: high, z: -n, yaw: (-yaw * Math.PI) / 180, pitch: (pitch * Math.PI) / 180 }); cam.update(0); };
  view(-75, -80, 32, 30, -22);
  let down: Pt = [0, 0];
  canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
  canvas.addEventListener('click', (e) => { // (a drag turns the view)
    if (Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 5) { picked = made.drawn.roadAt(aim(e.clientX, e.clientY))?.id ?? ''; told(); } });
  const use = (name: string): void => { setIs = name; roads = structuredClone(SETS[name].roads); picked = ''; lay(); };
  const patch = (id: string, p: Partial<PathAdded>): void => { roads = roads.map((r) => (r.id === id ? { ...r, ...p } : r)); lay(); };
  const setNight = (v: boolean): void => { night = v; w.setNight(v); told(); };
  const draw = (dt = 0): void => { made.frame(performance.now() / 1000); w.frame(dt); renderer.info.reset(); renderer.clear(); w.draw(); };
  w.setNight(night); lay();

  const items = (): Items => {
    const r = roads.find((k) => k.id === picked);
    return [group('Roads', [
      select('Set', setIs, Object.keys(SETS).map((v) => ({ value: v, label: v })), use), note(SETS[setIs]?.says ?? ''),
      toggle('Night', night, setNight), row('Triangles', String(made.now.tris)),
      !r && note('Click a road to set how it looks.'),
    ], { key: 'set' }), ...(r ? ownRoadTabs({ road: () => roads.find((k) => k.id === picked)!, set: (p) => patch(picked, p), name: r.name ?? 'Road', worn: q.roadWear > 0, first: [
      slider('Width', r.hw * 2, [(r.lf + r.lb) * 2.6, (r.lf + r.lb) * 5, 0.1], (v) => patch(picked, { hw: v / 2 }), { suffix: ' m' }),
    ] }) : [])];
  };
  function Side() {
    useSyncExternalStore((f) => { listen.add(f); return () => listen.delete(f); }, () => version);
    return <aside className="clay pg-panel veh-float" aria-label="Roads"><header className="veh-float-head"><Route size={14} /><strong>Roads</strong></header><div className="veh-float-body"><Panel body items={items()} /></div></aside>;
  }
  if (ui) createRoot(document.getElementById('pg-panel')!).render(<Side />);

  let last = performance.now();
  if (!hold) renderer.setAnimationLoop(() => { const now = performance.now(), dt = Math.min((now - last) / 1000, 0.1); last = now; cam.update(dt); draw(dt); });
  Object.assign(window, { __roads: {
    ready: made.settled(), sets: Object.keys(SETS), roads: () => roads, use, patch, made, draw, renderer, scene, camera, q,
    set: (l: PathAdded[]) => { roads = l; lay(); }, pick: (id: string) => { picked = id; told(); }, night: setNight,
    /** x, n: east and north (m); high: over the floor; yaw from north, clockwise, and pitch in degrees */
view,
    stats: () => ({ ...made.now, calls: renderer.info.render.calls, drawnTris: renderer.info.render.triangles }),
  } });
}
void start().catch((e: unknown) => { console.error(e); document.getElementById('pg-note')!.textContent = String(e); });
