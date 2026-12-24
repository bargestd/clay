// The city's roads changed in the editor (Kobina, 15 Oct 2026: "select roads / road segments and edit them"; 16 Oct:
// "I see a faint orange path but no nodes to use to edit. also I expect full roads edit support like in flight sim
// (lane count, width, furniture and their customisations)"). The roads are the pipeline's (merged surfaces, kerbs,
// markings, the lane graph, the walls that follow them), so a change is written for its roads stage (city-edits.json:
// roads.py) and baked by it; until then it is a ghost over the road (src/editor/roadGhost.ts). With the select tool a
// click on a road picks it (any class: the editor's road index, src/editor/roadIndex.ts): its path is drawn yellow, with
// arrows the way it runs (its left and right are as you go that way), and a blue node on each of its nodes (a
// junction's larger; picked nodes and the picked stretch green). A node dragged along the ground moves, under the node
// cursor (src/editor/handleHover.ts), and a junction's node moves every road
// through it; a double-click on the road adds a node there, on a handle takes it out (Delete or Backspace takes the
// picked ones out): an end node or a junction's too, out of this road alone where other roads have it (Kobina, 14 Nov
// 2026); a click picks a node, Shift-click the nodes from it to another (a stretch), Ctrl/⌘-click one more or one less.
// A road's end let go on another road is placed on it and the bake makes the junction there, as drawn roads meet (that
// road is not changed); a T's stem end slides alone; Ctrl/⌘ K breaks a picked end away (Kobina, 14 Nov 2026:
// src/editor/roadEdit.ts joinTarget, breakAway; roads.py attach_ends).
// The road's Properties
// (src/editor/panels/cityRoad.tsx, config in the bands a drawn road's pane has) change the whole road or the picked
// stretch, as Clay's road panel does: lanes, width, one way, surface, sides (kerb, footway, drain, shoulder,
// guardrail), markings, street lights, palms, roadside trade, bus stops and bumps at a node, a junction's signals. The
// rows are src/editor/roadEdit.ts's. Save writes the file and, on the dev server, starts the bake (src/editor/bake.ts):
// the roads stage, in the background; when its road packs are live the editor loads them again by itself
// (src/editor/reloadCanvas.tsx reloadPacks), the edits show as the city's own and their ghosts go. The walls and the
// lane graph follow later, on their own.
import * as THREE from 'three';
import { DATA_ROOT } from '../../data/manifest';
import { MENU_HIT, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { groundPointUnder } from '@sculptor/state/canvasMenu';
import { entity, type AccraModule, type PressDrag } from '../accra';
import { EDITOR_LINE, FatLine } from '../fatLine';
import { addHandleHover } from '../handleHover';
import { NODE, PICKED_GREEN, makeHandles, nearNode, setHandles } from '../draw';
import { host } from '../host';
import { cityShown } from './cityLayers';
import { setData } from '../ui/props';
import { ROAD_CLASS, type WayNode } from '../roadIndex';
import { RoadGhosts } from '../roadGhost';
import { place } from '../../render/placeWorker';
import type { GhostArrays } from '../../gen/place/ghost';
import { bakeStatus, bakedVersion, currentBake, isBaked, isNodeBaked, loadBaked, onBake, startBake } from '../bake';
import { onRoadLive, roadLiveCurrent, startRoadLive } from '../roadLive';
import {
  GROUP_EDITS, addNode, backOnItsNode, breakAway, cannotBreak, clickNode, editEntity, editOf, groupEntity, isEdit, isJunction, isNodeRow, isPicked,
  isSignalRow, isStemEnd, joinTarget, moveNode, nodeEdits, nodeEntity, nodeOf, nodeSelection, nowNodes, onNodeSel, pendingCount, pidOf, roadIndex, scopeFor,
  setNodeSel, signalEntity, takeOutNodes, type JoinTarget,
} from '../roadEdit';
import { nodeEditKey } from '../../roads/nodeEdits';
import { keepShown } from '../shown';

export { GROUP_EDITS, roadIndex };
const GROUP_STREETS = 'g:streets';

let indexFailed = false;
/** whether the editor's road index can pick roads (else the old pickers do: minor roads and named streets) */
export const roadIndexUsable = () => !indexFailed;
export function indexReady(): Promise<boolean> {
  if (roadIndex.loaded) return Promise.resolve(true);
  return roadIndex.load().then(() => { refreshGhosts(); drawRoad(); return true; }, (e: unknown) => {
    indexFailed = true;
    console.warn('road index', e);
    useEditor.getState().setStatus('No editor road index (public/data/v1/ways-edit.json: run tools/editor/edit_index.py or the roads stage)');
    return false;
  });
}


/** the looks' lines as their roads lie now (a node moved): src/editor/roadEdit.ts editOf */
function relay(): void {
  const h = host();
  for (const r of h.cityEdits.data.roads) {
    if (!r.lookLine) continue;
    const e = useEditor.getState().entities[`redit:${r.id}`];
    if (!e) continue;
    const want = editOf(e);
    if (JSON.stringify(want.lookLine) !== JSON.stringify(r.lookLine)) h.cityEdits.setRoad(r.id, want);
  }
}

// ------------------------------------------------------------------ the ghosts
let ghosts: RoadGhosts | null = null;
let queued = false;

/** the ghosts made again (in the place worker, once a frame at most; a newer ask replaces one on its way) */
let asked = 0;
export function refreshGhosts(): void {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    const h = host(), s = useEditor.getState();
    if (!roadIndex.loaded) return;
    ghosts ??= new RoadGhosts(h.scene);
    // (what the live packs do not hold yet: ways-baked.json says what they do, and the bake holds it back until its
    // road packs are live; they pulse while the roads stage runs)
    const baking = currentBake()?.phase === 'roads';
    // (none while the live preview shows the edits as they are: the real roads are there, src/editor/roadLive.ts)
    const live = roadLiveCurrent();
    const items = live ? [] : h.cityEdits.data.roads.filter((r) => !isBaked(r))
      .map((edit) => ({ edit, baking, selected: s.selectedIds.includes(`redit:${edit.id}`) }));
    const nodes = live ? [] : nodeEdits().filter((n) => !isNodeBaked(n));
    const mine = ++asked;
    void place<GhostArrays>({ type: 'ghost', items, nodes }).then((a) => { if (mine === asked) ghosts?.set(a, useEditor.getState().editing); })
      .catch((e: unknown) => console.warn('road ghosts', e));
  });
}

// ------------------------------------------------------------------ the road picked: its line and node handles
/** the way the selection is about (a road picked, or an edit of one), while editing */
function pickedWay(): number | null {
  const s = useEditor.getState(), e = s.entities[s.selectedIds[0] ?? ''];
  if (!s.editing || s.selectedIds.length !== 1 || !e || e.kind !== 'roadedit' || !(isPicked(e) || isEdit(e))) return null;
  return Number(e.data.way);
}

// (Kobina, 16 Oct 2026: the road's path yellow, its nodes blue, the selected ones green; a junction's node is larger,
// and arrows along the path say which way the road runs: its left and right are as you go that way)
// (the nodes are every path's in the editor: src/editor/draw.ts makeHandles, NODE, nearNode)
let roadLine: FatLine | null = null, stretchLine: FatLine | null = null, arrows: FatLine | null = null, handles: THREE.Points | null = null;
/** the handles' nodes as drawn (what a press is tested against) */
let shownNodes: WayNode[] = [], shownWay = -1;

/** the line a few decimetres over the ground, every 8 m at most */
function drape(q: readonly WayNode[] | readonly [number, number][], lift: number): Float32Array {
  const h = host(), xy = q.map((n) => (Array.isArray(n) ? n as [number, number] : [(n as WayNode).x, (n as WayNode).y]));
  const out: number[] = [];
  for (let i = 0; i < xy.length; i++) {
    const a = xy[i], b = xy[Math.min(i + 1, xy.length - 1)];
    const n = i + 1 < xy.length ? Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 8)) : 1;
    for (let k = 0; k < n; k++) { const x = a[0] + ((b[0] - a[0]) * k) / n, y = a[1] + ((b[1] - a[1]) * k) / n; out.push(x, h.terrain.heightAt(x, y) + lift, -y); }
  }
  return new Float32Array(out);
}

/** the picked road drawn (its line, the picked stretch, its nodes' handles), or nothing */
export function drawRoad(): void {
  const way = pickedWay(), h = host();
  if (way === null || !roadIndex.loaded) {
    if (roadLine) roadLine.visible = false;
    if (stretchLine) stretchLine.visible = false;
    if (arrows) arrows.visible = false;
    if (handles) handles.visible = false;
    shownNodes = []; shownWay = -1;
    return;
  }
  const ns = nowNodes(way);
  if (!roadLine) {
    roadLine = new FatLine(16384, EDITOR_LINE.select, 2, 'editor_road_picked');
    stretchLine = new FatLine(16384, PICKED_GREEN, 6, 'editor_road_stretch');
    arrows = new FatLine(2048, EDITOR_LINE.select, 3, 'editor_road_arrows');
    h.overlay.add(roadLine.group, stretchLine.group, arrows.group);
  }
  const p = drape(ns, NODE.lift);
  roadLine.through(p, p.length / 3, false);
  roadLine.visible = ns.length >= 2;
  // arrows along it, the way it runs: one every 25 m or so (at most 60), sized to how far the view is from the road
  {
    let len = 0;
    for (let i = 1; i < ns.length; i++) len += Math.hypot(ns[i].x - ns[i - 1].x, ns[i].y - ns[i - 1].y);
    const mid = ns[Math.floor(ns.length / 2)], cam = h.camera.position;
    const arm = Math.max(1.2, Math.min(12, 0.025 * Math.hypot(cam.x - mid.x, cam.y - h.terrain.heightAt(mid.x, mid.y), cam.z + mid.y)));
    const step = Math.max(25, len / 60, arm * 6), seg: number[] = [];
    let s0 = 0, next = step / 2;
    for (let i = 0; i + 1 < ns.length; i++) {
      const a = ns[i], b = ns[i + 1], l = Math.hypot(b.x - a.x, b.y - a.y);
      if (l < 1e-6) continue;
      const tx = (b.x - a.x) / l, ty = (b.y - a.y) / l;
      for (; next <= s0 + l; next += step) {
        const f = (next - s0) / l, x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f, g = h.terrain.heightAt(x, y) + 0.5;
        // (a chevron: two arms back from its tip, 35 degrees either side of the road)
        for (const sd of [1, -1]) {
          const c = Math.cos(0.61), sn = Math.sin(0.61) * sd, bx = -(tx * c - ty * sn), by = -(tx * sn + ty * c);
          const ex = x + bx * arm, ey = y + by * arm;
          seg.push(x, g, -y, ex, h.terrain.heightAt(ex, ey) + 0.5, -ey);
        }
      }
      s0 += l;
    }
    arrows!.segments(seg, seg.length / 6);
    arrows!.visible = seg.length > 0;
  }
  // the picked stretch (an edit row's, or the picked nodes'), wider and green
  const s = useEditor.getState(), e = s.entities[s.selectedIds[0] ?? ''];
  const sc = e ? scopeFor(e) : null;
  let part: WayNode[] = [];
  if (sc && sc.n0 !== undefined) {
    const a = ns.findIndex((n) => n.id === sc.n0), b = ns.findIndex((n) => n.id === sc.n1);
    if (a >= 0 && b >= 0) part = ns.slice(Math.min(a, b), Math.max(a, b) + 1);
  } else if (sc && (sc.t0 > 1e-6 || sc.t1 < 1 - 1e-6)) {
    const q = roadIndex.stretch(way, sc.t0, sc.t1);
    part = q.map(([x, y]) => ({ id: NaN, x, y }));
  }
  if (part.length >= 2) { const ps = drape(part, NODE.lift + 0.05); stretchLine!.through(ps, ps.length / 3, false); stretchLine!.visible = true; } else stretchLine!.visible = false;
  // the handles: a node of the index (it has ids) on every node; none on an index without them
  if (!handles) {
    handles = makeHandles('editor_road_nodes');
    h.overlay.add(handles);
  }
  const withIds = ns.filter((n) => Number.isFinite(n.id));
  const sel = nodeSelection(), picked = new Set(sel.way === way ? sel.ids : []);
  const pos = new Float32Array(withIds.length * 3), big = new Float32Array(withIds.length), on = new Float32Array(withIds.length);
  withIds.forEach((n, i) => {
    pos.set([n.x, h.terrain.heightAt(n.x, n.y) + NODE.lift, -n.y], i * 3);
    // (a junction's node 4 px larger)
    big[i] = isJunction(n.id) ? 4 : 0;
    on[i] = picked.has(n.id) ? 1 : 0;
  });
  setHandles(handles, pos, on, big);
  shownNodes = withIds; shownWay = way;
}

/** the handle under a ray (within a few pixels' worth of its distance), or -1 */
function nodeUnder(ray: THREE.Ray): number {
  const h = host(), v = new THREE.Vector3();
  let best = -1, bd = Infinity;
  shownNodes.forEach((n, i) => {
    const d = nearNode(ray, v.set(n.x, h.terrain.heightAt(n.x, n.y) + NODE.lift, -n.y));
    if (d < bd) { bd = d; best = i; }
  });
  return best;
}

// ------------------------------------------------------------------ picking
function distTo(x: number, y: number, q: readonly (readonly [number, number])[]): number {
  let d = Infinity;
  for (let i = 0; i + 1 < q.length; i++) {
    const ax = q[i][0], ay = q[i][1], ex = q[i + 1][0] - ax, ey = q[i + 1][1] - ay, l2 = ex * ex + ey * ey || 1e-9;
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / l2));
    d = Math.min(d, Math.hypot(ax + ex * t - x, ay + ey * t - y));
  }
  return d;
}

/** a click on a road picks the road (as its nodes now are, where node edits moved it) */
function hitTest(probe: MenuProbe): MenuHitCandidate | null {
  if (indexFailed) return null;
  const p = groundPointUnder(probe.ray);
  if (!p) return null;
  if (!roadIndex.loaded) { void indexReady(); return null; }
  const x = p.x, y = -p.z, dist = probe.ray.origin.distanceTo(new THREE.Vector3(p.x, p.y, p.z));
  const hit = (way: number, t: number): MenuHitCandidate => ({ entityId: `rway:${way}`, kind: 'roadedit', subject: { way, t }, specificity: MENU_HIT.BODY - 1, distance: dist + 0.9 });
  // the roads node edits moved: where they will be
  const edits = nodeEdits();
  if (edits.length) {
    const ways = new Set<number>();
    for (const n of edits) { if (n.way !== undefined) ways.add(n.way); else for (const w of roadIndex.waysOf(n.id)) ways.add(w); }
    for (const way of ways) {
      const q = nowNodes(way).map((n) => [n.x, n.y] as [number, number]), hw = (roadIndex.byId.get(way)?.[0]?.width ?? 6) / 2;
      if (q.length >= 2 && distTo(x, y, q) < hw + 1) return hit(way, 0.5);
    }
  }
  const n = roadIndex.nearest(x, y, 1.5);
  return n ? hit(n.w.id, n.t) : null;
}

/** a road picked with the select tool, as a row under "Streets picked" (made when the click lands) */
function pickEntity(way: number, t: number): EntityBase | null {
  const w = roadIndex.byId.get(way)?.[0];
  if (!w) return null;
  const [x, y] = [w.pts[0], w.pts[1]];
  return entity({
    id: `rway:${way}`, name: w.name ?? `${ROAD_CLASS[w.cls] ?? 'Road'} ${way}`, kind: 'roadedit', parentId: GROUP_STREETS,
    position: [x, host().terrain.heightAt(x, y), -y], data: { picked: true, way, t, transient: true },
  });
}

function materialise(hit: MenuHitCandidate): void {
  const sub = hit.subject as { way?: number; t?: number };
  if (sub.way === undefined) return;
  const s = useEditor.getState(), id = `rway:${sub.way}`;
  if (s.entities[id]) { setData(id, 't', sub.t ?? 0.5); return; }
  const e = pickEntity(sub.way, sub.t ?? 0.5);
  if (!e) return;
  useEditor.setState((st) => {
    const add: Record<string, EntityBase> = { [e.id]: e };
    if (!st.entities[GROUP_STREETS]) add[GROUP_STREETS] = entity({ id: GROUP_STREETS, name: 'Streets picked', kind: 'group', data: {} });
    return { entities: { ...st.entities, ...add }, order: st.entities[GROUP_STREETS] ? st.order : [...st.order, GROUP_STREETS] };
  });
  keepShown([e, useEditor.getState().entities[GROUP_STREETS]]);
}

// ------------------------------------------------------------------ the nodes, by hand
const handTools = new Set(['select', 'move', 'rotate']);

addHandleHover((ray) => shownWay >= 0 && pickedWay() === shownWay && handTools.has(useEditor.getState().activeTool) && nodeUnder(ray) >= 0);

/** a press on a node's handle: a drag moves the node along the ground (one undo step), a click picks it. As drawn
 *  roads meet (Kobina, 14 Nov 2026: "moving where road A joins road B doesn't reshape road B"): the road's end let go on
 *  another road (within its half width and MEET_SLACK) is placed on it, snapping onto its line or its node there, and the
 *  bake makes the junction; road B is not changed. The end of a T's stem slides alone (it leaves the node the road
 *  through it keeps); a node where only ends meet, or one this road runs through, moves every road there (the
 *  junction). Ctrl/⌘ K breaks a picked end away. */
function pressAt(probe: MenuProbe, ev: PointerEvent): PressDrag | null {
  const way = pickedWay();
  if (way === null || way !== shownWay || !handTools.has(useEditor.getState().activeTool)) return null;
  const i = nodeUnder(probe.ray);
  if (i < 0) return null;
  const n0 = shownNodes[i], x0 = ev.clientX, y0 = ev.clientY, shift = ev.shiftKey, meta = ev.ctrlKey || ev.metaKey;
  const ns = nowNodes(way), ring = ns.length > 2 && ns[0].id === ns[ns.length - 1].id;
  const end = !ring && (ns[0]?.id === n0.id || ns[ns.length - 1]?.id === n0.id);
  let dragging = false, n = n0, target: JoinTarget | null = null, said = '';
  const status = (t: string) => { if (t !== said) { said = t; useEditor.getState().setStatus(t); } };
  return {
    move(ray, e) {
      const st = useEditor.getState();
      if (!dragging) {
        if (Math.hypot(e.clientX - x0, e.clientY - y0) < 4) return;
        dragging = true;
        if (end && isStemEnd(way, n0) && !cannotBreak(way, n0)) {
          // (a T's stem: its end leaves the junction's node, which the road through it keeps where it is)
          st.pushHistory('Move road end');
          n = breakAway(way, n0) ?? n0;
        } else st.pushHistory(isJunction(n0.id) ? 'Move junction' : 'Move road node');
      }
      const g = groundPointUnder(ray);
      if (!g) return;
      let x = g.x, y = -g.z;
      target = end ? joinTarget(way, n.id, x, y) : null;
      if (target) {
        x = target.x; y = target.y;
        status(`Let go to place the end on ${target.name}${target.node === null ? '' : ' at its node'}: they meet there once baked.`);
      } else if (end) status('Let go on another road to place the end on it (within a few metres of its edge it meets it).');
      moveNode(n, x, y);
      n = nowNodes(way).find((m) => m.id === n.id) ?? n;
    },
    end() {
      if (!dragging) { clickNode(way, n.id, shift, meta); return; }
      if (!target) { if (said) useEditor.getState().setStatus(''); return; }
      if (backOnItsNode(way, n, target)) {
        const back = nowNodes(way).find((m) => m.id === target!.node);
        if (back) setNodeSel({ way, ids: [back.id], anchor: back.id });
        useEditor.getState().setStatus(`Back on ${target.name} where it was.`);
        return;
      }
      setNodeSel({ way, ids: [n.id], anchor: n.id });
      useEditor.getState().setStatus(`Placed on ${target.name}${target.node === null ? '' : ' at its node'}: they meet there once baked (${target.name} is not changed). Drag the end off it, or Ctrl/⌘ K, to part them.`);
    },
  };
}

/** a double-click on a handle takes the node out; on the road, adds one there */
function doubleClickAt(probe: MenuProbe): boolean {
  const way = pickedWay();
  if (way === null || way !== shownWay || !handTools.has(useEditor.getState().activeTool)) return false;
  const s = useEditor.getState(), i = nodeUnder(probe.ray);
  if (i >= 0) { takeOutNodes(way, [shownNodes[i].id]); return true; }
  const g = groundPointUnder(probe.ray);
  if (!g) return false;
  const x = g.x, y = -g.z, ns = nowNodes(way), hw = (roadIndex.byId.get(way)?.[0]?.width ?? 6) / 2;
  let best = -1, bd = hw + 2;
  for (let k = 0; k + 1 < ns.length; k++) { const d = distTo(x, y, [[ns[k].x, ns[k].y], [ns[k + 1].x, ns[k + 1].y]]); if (d < bd) { bd = d; best = k; } }
  if (best < 0 || !Number.isFinite(ns[best].id)) return false;
  // on the line between the two nodes, under the pointer
  const a = ns[best], b = ns[best + 1], ex = b.x - a.x, ey = b.y - a.y, t = Math.max(0, Math.min(1, ((x - a.x) * ex + (y - a.y) * ey) / (ex * ex + ey * ey || 1e-9)));
  s.pushHistory('Add road node');
  const id = addNode(way, a.id, a.x + ex * t, a.y + ey * t);
  setNodeSel({ way, ids: [id], anchor: id });
  return true;
}

// Delete (or Backspace) with nodes of the picked road picked takes them out, one undo step (before the editor's Delete,
// which would let go of the road's row); Ctrl/⌘ K breaks the picked end away from its junction (as a path's nodes break
// apart or away: src/editor/draw.ts); not while typing in a field
addEventListener('keydown', (e) => {
  const del = e.key === 'Delete' || e.key === 'Backspace', brk = e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey;
  if (!del && !brk) return;
  const way = pickedWay(), sel = nodeSelection(), t = e.target as HTMLElement | null;
  if (way === null || sel.way !== way || !sel.ids.length || !handTools.has(useEditor.getState().activeTool)) return;
  if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
  e.preventDefault(); e.stopImmediatePropagation();
  if (del) { takeOutNodes(way, sel.ids); return; }
  breakEnds(way, sel.ids);
}, { capture: true });

/** the picked ends of a road broken away from their junctions (one undo step); the status says what was done */
export function breakEnds(way: number, ids: readonly number[]): void {
  const st = useEditor.getState();
  let done = 0, why = '';
  const now: number[] = [];
  for (const id of ids) {
    const n = nowNodes(way).find((m) => m.id === id);
    if (!n) continue;
    const no = cannotBreak(way, n);
    if (no) { why = no; continue; }
    if (!done) st.pushHistory(ids.length > 1 ? 'Break road ends away' : 'Break road end away');
    const m = breakAway(way, n);
    if (m) now.push(m.id);
    done++;
  }
  if (done) setNodeSel({ way, ids: now, anchor: now[0] ?? null });
  st.setStatus(!done ? why || 'Nothing to break away.' : `${done === 1 ? "This road's end" : `${done} ends of this road`} broken away from the junction (pulled back off the other roads): drag ${done === 1 ? 'it' : 'one'} onto a road to join it again.`);
}

// ------------------------------------------------------------------ for its Properties (src/editor/panels/cityRoad.tsx)
/** the city's signal sites, read once (to say whether a junction has signals as built) */
let sites: { x: number; y: number; r: number }[] | null = null;
let sitesAsked = false;
export function signalSites(): { x: number; y: number; r: number }[] | null {
  if (!sitesAsked) {
    sitesAsked = true;
    void fetch(`${DATA_ROOT}signals.json`).then((r) => r.json()).then((d: { sites: { x: number; y: number; r: number }[] }) => {
      sites = d.sites.map((s) => ({ x: s.x, y: s.y, r: s.r }));
    }).catch(() => { sites = []; });
  }
  return sites;
}

/** the road picked as a row (made if it is not one yet) and selected */
export function selectRoad(way: number): void {
  const id = `rway:${way}`, w = roadIndex.byId.get(way)?.[0];
  if (!w) return;
  useEditor.setState((st) => st.entities[id] ? {} : {
    entities: { ...st.entities, [id]: entity({ id, name: w.name ?? `${ROAD_CLASS[w.cls] ?? 'Road'} ${way}`, kind: 'roadedit', parentId: 'g:streets', data: { picked: true, way, t: 0.5, transient: true } }) },
  });
  useEditor.getState().select([id]);
}

// ------------------------------------------------------------------ the module
export function cityRoadsModule(): AccraModule {
  return {
    id: 'cityroads',
    title: 'Road edits',
    kind: 'roadedit',
    seed() {
      const d = host().cityEdits.data;
      const out: EntityBase[] = [...(d.nodes ?? []).map(nodeEntity), ...(d.signals ?? []).map(signalEntity)];
      if (!d.roads.length) { if (out.length) void Promise.all([indexReady(), loadBaked(), bakeStatus()]).then(() => refreshGhosts()); return out; }
      // (the rows need the index for their names and places: made now, named again when it arrives)
      void Promise.all([indexReady(), loadBaked(), bakeStatus()]).then(() => {
        const s = useEditor.getState();
        for (const r of d.roads) {
          const cur = s.entities[`redit:${r.id}`], e = editEntity(r);
          if (cur && cur.name !== e.name && !r.note) s.updateEntity(cur.id, { name: e.name, position: e.position, data: { ...cur.data, base: e.data.base } });
        }
        refreshGhosts();
      });
      return [...out, groupEntity(), ...d.roads.map(editEntity)];
    },
    apply(e) {
      const h = host();
      if (isNodeRow(e)) {
        const n = nodeOf(e), key = nodeEditKey(n), cur = h.cityEdits.data.nodes?.find((m) => nodeEditKey(m) === key);
        if (JSON.stringify(cur) !== JSON.stringify(n)) { h.cityEdits.setNode(key, n); relay(); }
        refreshGhosts(); drawRoad();
        return;
      }
      if (isSignalRow(e)) {
        const g = e.data.g as { node: number; off?: boolean };
        h.cityEdits.setSignal(g.node, g);
        return;
      }
      if (!isEdit(e)) return;
      const want = editOf(e), cur = h.cityEdits.data.roads.find((r) => r.id === want.id);
      if (!cur || JSON.stringify(cur) !== JSON.stringify(want)) h.cityEdits.setRoad(want.id, want);
      void indexReady();
      void loadBaked();
      refreshGhosts();
    },
    removed(e) {
      const h = host();
      if (isNodeRow(e)) { h.cityEdits.setNode(nodeEditKey(nodeOf(e)), null); relay(); refreshGhosts(); drawRoad(); return; }
      if (isSignalRow(e)) { h.cityEdits.setSignal((e.data.g as { node: number }).node, null); return; }
      if (!isEdit(e)) return;
      h.cityEdits.setRoad(pidOf(e), null);
      refreshGhosts();
    },
    // a stretch is the road's own: a copy would be the same stretch twice
    duplicable: () => false,
    canReparent: (e, parent) => !isEdit(e) || parent?.id === GROUP_EDITS,
    gizmo: () => null,
    pressAt,
    doubleClickAt,
    bounds(e, out) {
      if (isNodeRow(e) || isSignalRow(e)) return false;
      const way = Number(e.data.way), q = nowNodes(way);
      if (!q.length) return false;
      const h = host();
      out.makeEmpty();
      for (const n of q) out.expandByPoint(new THREE.Vector3(n.x, h.terrain.heightAt(n.x, n.y), -n.y));
      out.expandByScalar(4);
      out.max.y += 5;
      return true;
    },
    ownOutline: (e) => isPicked(e) || isEdit(e),
    editing() { refreshGhosts(); drawRoad(); },
    save() { /* the city edits are kept as they change (apply) */ },
    saved(to) {
      // the dev server bakes what waits for it (in the background); a static build leaves it to the next data run
      const pending = pendingCount();
      if (!pending || to !== 'file') return '';
      void startBake().then(() => refreshGhosts());
      return `; baking ${pending} road edit${pending === 1 ? '' : 's'} in the background: they show by themselves when the roads stage is done (a few minutes)`;
    },
    // (not while the City's Roads are hidden from the view)
    contextMenu: { hitTest: (p) => (cityShown('roads') ? hitTest(p) : null), provider: () => null },
    materialise: (hit) => { if (hit.kind === 'roadedit') materialise(hit); },
  };
}

// the selection, the node picks and the bake change what the road's line, its handles and the ghosts show; a road
// picked anew starts with no node picked
let lastSel: readonly string[] = [];
let lastEditing = false;
useEditor.subscribe((s) => {
  if (s.selectedIds === lastSel && s.editing === lastEditing) return;
  const touchesEdits = [...s.selectedIds, ...lastSel].some((id) => id.startsWith('redit:'));
  lastSel = s.selectedIds; lastEditing = s.editing;
  {
    const e = s.entities[s.selectedIds[0] ?? ''];
    const way = e && e.kind === 'roadedit' && (isPicked(e) || isEdit(e)) ? Number(e.data.way) : -1;
    if (way !== nodeSelection().way) setNodeSel({ way, ids: [], anchor: null });
    if (touchesEdits) refreshGhosts();
  }
  drawRoad();
});
onNodeSel(() => drawRoad());
// (the live preview of the edits in, or out of date: the ghosts go, or come back)
onRoadLive(() => refreshGhosts());
startRoadLive();
// (the roads stage starting or ending, the baked list read again: the ghosts pulse, or go)
let lastPhase = '', lastVersion = 0;
onBake(() => {
  const phase = currentBake()?.phase ?? '';
  if (phase !== lastPhase || bakedVersion !== lastVersion) { lastPhase = phase; lastVersion = bakedVersion; refreshGhosts(); }
});
