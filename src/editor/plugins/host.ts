// What a plugin's asking does in the editor (docs/research/studio D10): its tools, panels and importers put in, the world read and
// changed, models added. An edit goes the way a person's does: one undo step, through the rows, so what others hold, what a role may do and
// the history hold for it too. Nothing it hands over is trusted to be what it should be.
import type { EntityBase, ToolId } from '@sculptor/core/types';
import { assetStore } from '@sculptor/modules/assets/assetRegistry';
import { nextId, useEditor } from '@sculptor/state/store';
import { setDockTab } from '@sculptor/ui/dockTabs';
import { hasIcon, registerIcon } from '@sculptor/ui/icons';
import { createElement } from 'react';
import { project } from '../../data/project';
import type { AssetPlace } from '../../data/worldEdits';
import type { Calls, Running } from '../../plugin/run';
import { lockedNow, shown, worldOf } from '../accra';
import { addStrokeTool, addToolBar, addToolButton } from '../extensions';
import { EDITOR_LINE, FatLine } from '../fatLine';
import { glyph } from '../frame/icons';
import { game } from '../game';
import { host } from '../host';
import { ASSETS, assetEntity, isAsset, recOf } from '../modules/placedAssets';
import { offered } from '../modules/assets';
import { bringIn } from '../project/files';
import { PluginPane, ToolFields } from './Pane';
import { renew, useParts } from './parts';

const set = useParts.setState;


const RAD = Math.PI / 180, MOST = 10000, FAR = 1e5;
type Rec = Record<string, unknown>;
const obj = (v: unknown, what: string): Rec => { if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error(`${what} is written { … }`); return v as Rec; };
const words = (v: unknown, what: string, most = 60): string => { if (typeof v !== 'string' || !v.trim()) throw new Error(`${what} has to be a text`); return v.trim().slice(0, most); };
const num = (v: unknown, what: string, min: number, max: number): number => { if (typeof v !== 'number' || !(v >= min && v <= max)) throw new Error(`${what} has to be a number from ${min} to ${max}, not ${String(v)}`); return v; };
/** a function it handed over, by its number */
const fn = (v: unknown): string => (v && typeof v === 'object' && typeof (v as { $f?: unknown }).$f === 'string' ? (v as { $f: string }).$f : '');
const idOf = (d: Rec, what: string): string => { const id = words(d.id, `${what}'s id`); if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) throw new Error(`${what}'s id is small letters, figures and dashes, not “${id}”`); return id; };
/** an icon: one of the editor's by name, or its own as the path of an SVG 24 across */
function icon(as: string, v: unknown, plain: string): string {
  if (typeof v === 'string' && hasIcon(v)) return v;
  if (typeof v !== 'string' || !/^[Mm][\dMmLlHhVvCcSsQqTtAaZz ,.e-]{3,4000}$/.test(v)) return plain;
  registerIcon(as, glyph(v));
  return as;
}

// ---- tools
let line: FatLine | null = null;
type P3 = { x: number; y: number; z: number };
const round = (v: number): number => Math.round(v * 100) / 100;
/** a press on the ground and a drag over it, as the plugin is told of them: once, when the button comes up */
function stroke(p: Running, d: { click: string; drag: string; radius: number }) {
  let pts: P3[] = [], from: P3 | null = null, shift = false;
  const gap = Math.max(0.5, d.radius / 4), done = (): void => { if (line) line.visible = false; };
  p.off.push(done);
  const add = (q: P3): void => {
    const l = pts[pts.length - 1];
    if (l && Math.hypot(q.x - l.x, q.z - l.z) < gap || pts.length >= MOST) return;
    pts.push({ x: q.x, y: q.y, z: q.z });
    if (!d.drag || pts.length < 2) return;
    if (!line) { line = new FatLine(512, EDITOR_LINE.draw, 3, 'editor_plugin_line'); host().overlay.add(line.group); }
    const last = pts.slice(-513);
    line.through(last.flatMap((a) => [a.x, a.y + 0.15, a.z]), last.length, false);
    line.visible = true;
  };
  const out = (q: P3): Rec => ({ x: round(q.x), y: round(-q.z) });
  return {
    begin(q: P3, s: boolean) { pts = []; shift = s; from = { ...q }; add(q); },
    move(q: P3) { add(q); },
    end() {
      const at = from, l = pts;
      from = null; pts = []; done();
      if (!at) return;
      const drag = d.drag && l.length > 1;
      void p.run(drag ? d.drag : d.click, drag ? l.map(out) : out(at), { shift }).then(() => renew(p));
    },
    radius: () => d.radius,
  };
}

// ---- the world
const pid = (id: unknown): string => String(id).replace(/^asset:/, '');
const row = (id: unknown): EntityBase => {
  const e = useEditor.getState().entities[`asset:${pid(id)}`];
  if (!e || !isAsset(e)) throw new Error(`there is nothing placed with the id ${String(id)}`);
  return e;
};
/** a placed thing as a plugin has it: metres east and north of the middle, its height over the ground, degrees */
function face(e: EntityBase): Rec {
  const r = recOf(e), [a, b, c] = r.scale;
  return { id: r.id, name: e.name, asset: r.asset, x: r.x, y: r.y, z: r.dz, turn: round(r.turn / RAD), size: a === b && b === c ? a : r.scale, hidden: !shown(e) };
}
const known = (id: unknown): string => {
  const d = typeof id === 'string' ? assetStore.get(id) : undefined;
  if (!d || !(game().city || offered(d.id))) throw new Error(`there is no model “${String(id)}”: assets.list() has those there are`);
  if (d.kind === 'group') throw new Error(`${d.name} is a set of things: place them one by one`);
  return d.id;
};
function size(v: unknown): [number, number, number] {
  if (!Array.isArray(v)) { const s = num(v, 'a size', 0.001, 1000); return [s, s, s]; }
  if (v.length !== 3) throw new Error('a size is one number, or three: east, up, north');
  return v.map((s) => num(s, 'a size', 0.001, 1000)) as [number, number, number];
}
/** what it says of a thing, over what the thing is */
function laid(r: AssetPlace, t: Rec): AssetPlace {
  const o = { ...r };
  for (const [k, v] of Object.entries(t)) {
    if (v === undefined) continue;
    switch (k) {
      case 'asset': o.asset = known(v); break;
      case 'x': o.x = num(v, 'x', -FAR, FAR); break;
      case 'y': o.y = num(v, 'y', -FAR, FAR); break;
      case 'z': o.dz = num(v, 'z', -FAR, FAR); break;
      case 'turn': o.turn = num(v, 'turn', -FAR, FAR) * RAD; break;
      case 'size': o.scale = size(v); break;
      case 'name': o.name = words(v, 'a name'); break;
      case 'hidden': if (v) o.hidden = true; else delete o.hidden; break;
      case 'id': break;
      default: throw new Error(`a thing has no “${k}”: asset, name, x, y, z, turn, size, hidden`);
    }
  }
  return o;
}
/** a row again from its record, where it is filed: in a group its numbers are the group's */
function again(e: EntityBase, r: AssetPlace): EntityBase {
  const n = assetEntity(r, e.parentId ?? ASSETS), g = e.parentId && e.parentId !== ASSETS ? useEditor.getState().entities[e.parentId] : undefined;
  if (g) {
    const w = worldOf(g), dx = n.position[0] - w.x, dz = n.position[2] - w.z, c = Math.cos(w.rotationY), s = Math.sin(w.rotationY);
    n.position = [c * dx - s * dz, n.position[1] - w.y, s * dx + c * dz];
    n.rotation = [0, n.rotation[1] - w.rotationY, 0];
  }
  return { ...e, name: n.name, position: n.position, rotation: n.rotation, scale: n.scale, visible: r.hidden === undefined ? e.visible || !shown(e) : false, data: { ...e.data, assetId: n.data.assetId, dz: n.data.dz } };
}
/** all of it, or, with anything wrong in it, none: one step in the history */
function edit(p: Running, label: unknown, ops: unknown): string[] {
  if (!Array.isArray(ops) || ops.length > MOST) throw new Error(`an edit is ${MOST} changes at most`);
  const now = new Map<string, EntityBase | null>(), made: string[] = [];
  const cur = (id: unknown): EntityBase => {
    const k = `asset:${pid(id)}`, e = now.has(k) ? now.get(k) : row(id);
    if (!e) throw new Error(`${String(id)} was removed in this same edit`);
    if (lockedNow(e)) throw new Error(`${e.name} is locked`);
    return e;
  };
  for (const op of ops as Rec[]) {
    if ('add' in op) {
      const t = obj(op.add, 'a thing'), id = nextId('asset');
      if (typeof t.x !== 'number' || typeof t.y !== 'number') throw new Error('a thing to add needs x and y');
      const e = assetEntity(laid({ id, asset: known(t.asset), x: 0, y: 0, dz: 0, turn: 0, scale: [1, 1, 1] }, t));
      now.set(e.id, e); made.push(id);
    } else if ('change' in op) { const e = cur(op.change), was = recOf(e); now.set(e.id, again(e, laid({ ...was, name: e.name }, obj(op.to, 'a change')))); }
    else if ('remove' in op) now.set(cur(op.remove).id, null);
    else throw new Error('an edit adds, changes or removes');
  }
  const s = useEditor.getState();
  s.pushHistory(words(label, 'the name of an edit'));
  useEditor.setState((st) => {
    const entities = { ...st.entities };
    for (const [id, e] of now) if (e) entities[id] = e; else delete entities[id];
    return { entities, selectedIds: st.selectedIds.filter((id) => entities[id]) };
  });
  renew(p);
  return made;
}

// ---- the rest
const SECRET = /^(cookie|host|origin|referer|proxy-|sec-)/i;
async function fetched(p: Running, url: unknown, o: unknown): Promise<Rec> {
  const u = new URL(words(url, 'an address', 4000)), h = (o ? obj(o, 'what goes with an address') : {}) as { method?: unknown; headers?: unknown; body?: unknown };
  if (u.protocol !== 'https:' || u.port || u.username || !p.file.network.includes(u.hostname)) throw new Error(`it may not: ${u.protocol === 'https:' ? `“${u.host}” is not in the network list of its plugin.json` : 'only https'}`);
  const headers = Object.fromEntries(Object.entries(h.headers ? obj(h.headers, 'headers') : {}).filter(([k]) => !SECRET.test(k)).map(([k, v]) => [k, String(v)]));
  const body = typeof h.body === 'string' || ArrayBuffer.isView(h.body) || h.body instanceof ArrayBuffer ? h.body as BodyInit : undefined;
  // (none of this person's own sign-ins go with it, and it is not led on to another site)
  const r = await fetch(u, { method: typeof h.method === 'string' ? h.method : 'GET', headers, body, credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', cache: 'no-store' });
  const bytes = new Uint8Array(await r.arrayBuffer());
  if (bytes.length > 64e6) throw new Error('what came back is over 64 MB');
  return { ok: r.ok, status: r.status, bytes };
}
const drawer = (p: Running): string => `clay.plugin.${project().id || 'city'}.${p.file.id}`;
const kept = (p: Running): Rec => { try { return JSON.parse(localStorage.getItem(drawer(p)) ?? '{}') as Rec; } catch { return {}; } };

export const calls: Calls = {
  'tools.add'(p: Running, v: unknown) {
    const d = obj(v, 'a tool'), id = (p.own ? words(d.id, "a tool's id") : `plugin:${p.file.id}/${idOf(d, 'a tool')}`) as ToolId, name = words(d.name, "a tool's name"), click = fn(d.onClick), drag = fn(d.onDrag), options = fn(d.options);
    const hint = typeof d.hint === 'string' ? d.hint.slice(0, 300) : undefined;
    if (!p.own && !click && !drag) throw new Error(`the tool ${name} needs onClick or onDrag`);
    p.off.push(addToolButton({ id, icon: icon(id, d.icon, hasIcon(id) ? id : 'fr.star'), name, hint }));
    if (click || drag) p.off.push(addStrokeTool(id, stroke(p, { click, drag, radius: d.radius === undefined ? 1 : num(d.radius, "a tool's radius", 0.1, 500) })));
    if (click || drag || options) p.off.push(addToolBar(id, () => createElement(ToolFields, { p, name, run: options })));
    p.off.push(() => { if (useEditor.getState().activeTool === id) useEditor.getState().setTool('select'); });
  },
  'panels.add'(p: Running, v: unknown) {
    const d = obj(v, 'a panel'), id = `plugin:${p.file.id}/${idOf(d, 'a panel')}`, title = words(d.title, "a panel's title", 40), run = fn(d.show);
    if (!run) throw new Error(`the panel ${title} needs show`);
    setDockTab(id, { title, icon: icon(id, d.icon, 'panels'), Component: () => createElement(PluginPane, { id }) });
    set((s) => ({ panels: { ...s.panels, [id]: { p, run } } }));
    p.off.push(() => { set((s) => { const { [id]: _, ...panels } = s.panels; return { panels }; }); setDockTab(id, null); });
  },
  'panels.renew'(p: Running) { renew(p); },
  'importers.add'(p: Running, v: unknown) {
    const d = obj(v, 'an importer'), id = `${p.file.id}/${idOf(d, 'an importer')}`, run = fn(d.onFile), ends = Array.isArray(d.ends) ? d.ends.map((e) => String(e).toLowerCase()) : [];
    if (!run) throw new Error('an importer needs onFile');
    if (!ends.length || ends.some((e) => !/^\.[a-z0-9]{1,12}$/.test(e) || e === '.glb' || e === '.gltf')) throw new Error('an importer\'s “ends” is a list such as [\'.csv\'], and never .glb or .gltf, which Clay reads itself');
    set((s) => ({ importers: { ...s.importers, [id]: { p, name: words(d.name ?? d.id, "an importer's name"), ends, run } } }));
    p.off.push(() => set((s) => { const { [id]: _, ...importers } = s.importers; return { importers }; }));
  },
  'world.things'(_p: Running, which?: { ids?: unknown[]; name?: string; asset?: string; near?: { x: number; y: number; within: number } }) {
    const all = useEditor.getState().entities;
    if (which?.ids) return which.ids.flatMap((i) => { const e = all[`asset:${pid(i)}`]; return e && isAsset(e) ? [face(e)] : []; });
    const n = which?.near;
    return Object.values(all).filter((e) => isAsset(e) && (which?.name === undefined || e.name === which.name) && (which?.asset === undefined || e.data.assetId === which.asset)).map(face)
      .filter((t) => !n || Math.hypot((t.x as number) - n.x, (t.y as number) - n.y) <= n.within);
  },
  'world.picked'() { const s = useEditor.getState(); return s.selectedIds.flatMap((i) => { const e = s.entities[i]; return e && isAsset(e) ? [face(e)] : []; }); },
  'world.pick'(_p: Running, ids: unknown[]) { useEditor.getState().select(ids.map((i) => row(i).id)); },
  'world.heights'(_p: Running, l: unknown[]) {
    if (!Array.isArray(l) || l.length > MOST) throw new Error(`${MOST} heights at most`);
    return l.map((q) => { const [x, y] = q as number[]; return round(host().terrain.heightAt(num(x, 'x', -FAR, FAR), num(y, 'y', -FAR, FAR))); });
  },
  'world.edit': edit,
  'assets.list'(_p: Running, find?: unknown) {
    const q = typeof find === 'string' ? find.toLowerCase().split(/\s+/).filter(Boolean) : [];
    return assetStore.list().filter((d) => d.kind !== 'group' && (game().city || offered(d.id)) && q.every((w) => `${d.name} ${d.category} ${d.tags.join(' ')}`.toLowerCase().includes(w))).map((d) => ({ id: d.id, name: d.name, category: d.category }));
  },
  'assets.add'(_p: Running, name: unknown, bytes: unknown) {
    if (!(bytes instanceof ArrayBuffer) && !ArrayBuffer.isView(bytes)) throw new Error('a model is the bytes of a .glb file');
    return bringIn(new File([bytes as BlobPart], `${words(name, "a model's name").replace(/\.glb$/i, '')}.glb`));
  },
  'net.fetch': fetched,
  'keep.get'(p: Running, k: unknown) { return kept(p)[String(k)]; },
  'keep.set'(p: Running, k: unknown, v: unknown) {
    const t = JSON.stringify({ ...kept(p), [String(k)]: v });
    if (t.length > 1e5) throw new Error('a plugin keeps 100 KB at most');
    localStorage.setItem(drawer(p), t);
  },
  on(p: Running, what: unknown) {
    if (what === 'pick') p.off.push(useEditor.subscribe((s, was) => { if (s.selectedIds !== was.selectedIds) void p.run('on/pick', s.selectedIds.filter((i) => i.startsWith('asset:')).map(pid)).then(() => renew(p)); }));
    else if (what === 'change') {
      let due = 0;
      p.off.push(useEditor.subscribe((s, was) => { if (s.entities !== was.entities) { clearTimeout(due); due = window.setTimeout(() => void p.run('on/change').then(() => renew(p)), 150); } }), () => clearTimeout(due));
    } else throw new Error(`there is no “${String(what)}” to listen for: pick, change`);
  },
  say(p: Running, t: unknown) { useEditor.getState().setStatus(`${p.file.name}: ${String(t).slice(0, 200)}`); },
} as unknown as Calls;
