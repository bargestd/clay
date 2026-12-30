// The Line tab of the train's page (Kobina, 29 Dec 2026: "just the rail line tracks for now. adding vehicle crossings and other infra"): the lines' nodes, the crossings and
// what stands along them picked, dragged, drawn and set, and the same calls for an agent. A drag, a slider and a call all write through the document (src/rail/book.ts).
// Picking is the editors' own: Ctrl or ⌘ adds or takes out, a Ctrl or ⌘ drag boxes; Shift picks a range in the list, where there is an order, and nothing in the view.
import { useState, type MouseEvent, type ReactNode } from 'react';
import * as THREE from 'three';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { button, buttons, custom, group, note, row, select, slider, text, toggle, type Items } from '../editor/ui/panel/items';
import { FIELDS, THINGS, type Crossing, type Field, type Pt, type RailBook, type RailLine, type Row, type SavedRail, type Sort, type Thing, type Wrote } from '../rail/book';
import type { RailLaid } from '../rail/laid';

type V3 = [number, number, number];
export interface LineHost { canvas: HTMLCanvasElement; camera: THREE.PerspectiveCamera; orbit: OrbitControls; svg: SVGElement; book: RailBook; laid(): RailLaid; ground(x: number, y: number): number; say(t: string, s?: number): void; told(): void; look(from: V3, to: V3, fov?: number): void;
  onLine(): string; drive(id: string): void; works(id: string): { down: number; warns: boolean } | null }
/** what is picked: a line's node (n: its number), or a crossing or a thing (n: -1). In the view a line's middles have dots too (n: 1000 + the node before): one dragged is a new node */
interface Pick { id: string; n: number }
type Draw = { do: 'line'; kind: RailLine['kind']; id?: string } | { do: 'crossings' } | { do: 'things'; what: string } | { do: 'gap'; id: string; from?: number };
const T = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, z, -y), cap = (t: string): string => t[0].toUpperCase() + t.slice(1);

export class LineEditor {
  /** the tab is open: the dots show and the mouse edits */
  on = false;
  picked: Pick[] = []; private drawing: Draw | null = null; private what = 'platform'; private kind: RailLine['kind'] = 'new';
  private dots: { id: string; n: number; x: number; y: number }[] = []; private svgWas = ''; private box: [number, number, number, number] | null = null; private last = -1; private stepKey = ''; private stepAt = 0;
  private down: { x: number; y: number; dot: Pick | null; add: boolean; moved: boolean; from: Pt | null; was: SavedRail } | null = null;
  private readonly v = new THREE.Vector3(); private readonly ray = new THREE.Raycaster();
  constructor(private readonly h: LineHost) {
    const c = h.canvas; c.addEventListener('pointerdown', this.press, { capture: true }); c.addEventListener('pointermove', this.move); c.addEventListener('pointerup', this.up); addEventListener('keydown', this.key, { capture: true });
  }
  private get book(): RailBook { return this.h.book; }
  has(p: Pick): boolean { return this.picked.some((x) => x.id === p.id && x.n === p.n); }
  pick(p: Pick[]): void { this.picked = p; this.h.told(); }
  private answer(w: Wrote): Wrote { if (w.refused.length) this.h.say(w.refused.join('\n'), 7); else if (w.adjusted.length) this.h.say(w.adjusted.join('\n'), 4); return w; }
  /** the same thing set again within a second is one step to undo (a slider's drag, a dot's) */
  private step(k: string, go: () => void): void { const t = performance.now(); this.book.held = k === this.stepKey && t - this.stepAt < 1000; this.stepKey = k; this.stepAt = t; go(); this.book.held = false; }
  private edit(ids: string[], patch: Record<string, unknown>): void { this.step(`${ids}|${Object.keys(patch)}`, () => this.answer(this.book.set(ids.map((id) => ({ id, ...patch }))))); }

  // ---------------------------------------------------------------- over the view
  private px(x: number, y: number, z: number): Pt | null { const v = this.v.set(x, z, -y).project(this.h.camera), c = this.h.canvas; return v.z > 1 || v.z < -1 ? null : [(v.x + 1) * 0.5 * c.clientWidth, (1 - v.y) * 0.5 * c.clientHeight]; }
  overlay(): void {
    let s = ''; this.dots = [];
    if (this.on) {
      const { book, h } = this, laid = h.laid(), lift = (x: number, y: number): number => h.ground(x, y) + 0.6, eye = h.camera.position, dot = (id: string, n: number, a: Pt | null, r: number, shape: 'o' | 'd' | 's', lit: boolean): void => {
        if (!a) return; this.dots.push({ id, n, x: a[0], y: a[1] }); const on = this.has({ id, n }), fill = on ? '#ff8a1f' : '#fff', o = on || lit ? 1 : 0.7, k = on ? r + 2 : r;
        s += shape === 'o' ? `<circle cx="${a[0].toFixed(1)}" cy="${a[1].toFixed(1)}" r="${k}" fill="${fill}" fill-opacity="${o}" stroke="#000" stroke-opacity=".6"/>` : `<rect x="${(a[0] - k).toFixed(1)}" y="${(a[1] - k).toFixed(1)}" width="${2 * k}" height="${2 * k}" fill="${fill}" fill-opacity="${o}" stroke="#000" stroke-opacity=".6"${shape === 'd' ? ` transform="rotate(45 ${a[0].toFixed(1)} ${a[1].toFixed(1)})"` : ''}/>`; };
      for (const l of book.lines) {
        if (l.hidden) continue; const w = laid.way(l.id)!, lit = this.picked.some((p) => p.id === l.id) || (this.drawing?.do === 'line' && this.drawing.id === l.id) || (this.drawing?.do === 'gap' && this.drawing.id === l.id);
        if (lit) { let d = '', was = false; const m = Math.min(400, Math.ceil(w.length() / 12)); for (let i = 0; i <= m; i++) { const [x, y] = laid.at(l.id, (w.length() * i) / m), a = this.px(x, y, lift(x, y)); if (a) d += `${was ? 'L' : 'M'}${a[0].toFixed(1)} ${a[1].toFixed(1)}`; was = !!a; } s += `<path d="${d}" stroke="#ff8a1f" stroke-width="1.8" fill="none"/>`;
          let e = ''; was = false; for (const p of l.pts) { const a = this.px(p[0], p[1], lift(p[0], p[1])); if (a) e += `${was ? 'L' : 'M'}${a[0].toFixed(1)} ${a[1].toFixed(1)}`; was = !!a; } s += `<path d="${e}" stroke="#fff" stroke-opacity=".5" stroke-dasharray="4 4" fill="none"/>`; }
        l.pts.forEach((p, n) => { dot(l.id, n, this.px(p[0], p[1], lift(p[0], p[1])), lit ? 6 : 5, 'o', lit); const q = l.pts[n + 1]; if (lit && q && !this.drawing) { const x = (p[0] + q[0]) / 2, y = (p[1] + q[1]) / 2; dot(l.id, 1000 + n, this.px(x, y, lift(x, y)), 3, 'o', false); } });
      }
      // (what stands along the lines shows its dot within a kilometre and a half)
      for (const c of [...book.crossings, ...book.things]) { if (c.hidden || Math.hypot(c.at[0] - eye.x, c.at[1] + eye.z) > 1500) continue; const x = 'wide_m' in c && !('what' in c), p = x ? null : laid.stand(c as Thing), at: Pt = p ? [p[0], p[1]] : c.at; dot(c.id, -1, this.px(at[0], at[1], lift(at[0], at[1])), x ? 6 : 4, x ? 'd' : 's', false);
        if (this.has({ id: c.id, n: -1 })) { const a = this.px(at[0], at[1], lift(at[0], at[1])); if (a) s += `<text x="${a[0] + 12}" y="${a[1] - 8}" fill="#fff">${c.name.replace(/[<&]/g, '')}</text>`; } }
      if (this.box) { const [a, b, c, d] = this.box; s += `<rect x="${Math.min(a, c)}" y="${Math.min(b, d)}" width="${Math.abs(c - a)}" height="${Math.abs(d - b)}" fill="#ff8a1f22" stroke="#ff8a1f"/>`; }
    }
    if (s !== this.svgWas) this.h.svg.innerHTML = this.svgWas = s;
  }
  private onGround(e: PointerEvent): Pt | null {
    const c = this.h.canvas; this.ray.setFromCamera(new THREE.Vector2((e.offsetX / c.clientWidth) * 2 - 1, 1 - (e.offsetY / c.clientHeight) * 2), this.h.camera);
    const { origin: o, direction: d } = this.ray.ray, over = (t: number): number => o.y + d.y * t - this.h.ground(o.x + d.x * t, -(o.z + d.z * t));
    for (let t = 0, dt = 2; t < 9000; t += dt, dt = Math.max(2, t * 0.02)) if (over(t + dt) < 0) { let a = t, b = t + dt; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (over(m) < 0) b = m; else a = m; } return [+(o.x + d.x * b).toFixed(2), +(-(o.z + d.z * b)).toFixed(2)]; }
    return null;
  }
  private under(e: PointerEvent): Pick | null { let best: Pick | null = null, r = 12; for (const d of this.dots) { const k = Math.hypot(d.x - e.offsetX, d.y - e.offsetY) + (d.n >= 1000 ? 3 : 0); if (k < r) { r = k; best = { id: d.id, n: d.n }; } } return best; }

  private readonly press = (e: PointerEvent): void => {
    if (!this.on || e.button) return; const add = e.ctrlKey || e.metaKey, dot = this.under(e); this.stepKey = '';
    this.down = { x: e.offsetX, y: e.offsetY, dot, add, moved: false, from: this.onGround(e), was: this.book.save() }; if (dot || add) { this.h.orbit.enabled = false; this.h.canvas.setPointerCapture(e.pointerId); e.stopImmediatePropagation(); }
  };
  private readonly move = (e: PointerEvent): void => {
    if (!this.on) return; const d = this.down; if (!d) { if (!e.buttons) this.h.canvas.style.cursor = this.under(e) ? 'pointer' : this.drawing ? 'crosshair' : ''; return; }
    if (!d.moved && Math.hypot(e.offsetX - d.x, e.offsetY - d.y) < 4) return;
    if (d.add) { d.moved = true; if (!d.dot) this.box = [d.x, d.y, e.offsetX, e.offsetY]; return; }
    if (!d.dot) { d.moved = true; return; }
    const g = this.onGround(e); if (!g || !d.from) return;
    // (a dot between two nodes, dragged, is a node there)
    if (!d.moved && d.dot.n >= 1000) { const n = d.dot.n - 999; this.answer(this.book.addNode(d.dot.id, n, d.from)); d.dot = { id: d.dot.id, n }; d.was = this.book.save(); this.picked = [d.dot]; this.stepKey = 'drag'; this.stepAt = performance.now(); }
    d.moved = true; if (!this.has(d.dot)) this.pick([d.dot]);
    const by: Pt = [g[0] - d.from[0], g[1] - d.from[1]], list: ({ id: string } & Record<string, unknown>)[] = [], laid = this.h.laid();
    for (const l of d.was.lines) { const ns = this.picked.filter((p) => p.id === l.id && p.n >= 0).map((p) => p.n); if (ns.length) list.push({ id: l.id!, pts: l.pts!.map((p, n) => (ns.includes(n) ? [+(p[0] + by[0]).toFixed(2), +(p[1] + by[1]).toFixed(2)] : p)) }); }
    for (const p of this.picked) if (p.n < 0) {
      const c = this.book.get(p.id) as Crossing | Thing | null; if (!c) continue; const b = [...(d.was.crossings ?? []), ...(d.was.things ?? [])].find((r) => r.id === p.id)!;
      // (along its line; one thing alone goes with the mouse, over to the other side and out from the track too)
      if ('what' in c && this.picked.length === 1) { const n = laid.near(c.line, g); if (!n) continue; const a = laid.at(c.line, n[0]), at = [a[0], a[1]]; list.push({ id: p.id, at, ...(THINGS[c.what].off > 0 ? { side: n[1] < 0 ? 'left' : 'right', ...(c.what === 'platform' ? {} : { off_m: Math.max(1.9, +Math.abs(n[1]).toFixed(1)) }) } : {}) }); }
      else list.push({ id: p.id, at: this.picked.length === 1 ? g : [b.at![0] + by[0], b.at![1] + by[1]] });
    }
    if (list.length) this.step('drag', () => this.answer(this.book.set(list)));
  };
  private readonly up = (e: PointerEvent): void => {
    const d = this.down; this.down = null; if (!this.on || !d) return; this.h.orbit.enabled = true;
    if (this.box) { const [a, b, c, f] = this.box; this.box = null; this.pick([...this.picked, ...this.dots.filter((s) => s.n < 1000 && s.x > Math.min(a, c) && s.x < Math.max(a, c) && s.y > Math.min(b, f) && s.y < Math.max(b, f) && !this.has(s)).map(({ id, n }) => ({ id, n }))]); return; }
    if (d.moved) { this.stepKey = ''; return; }
    if (this.drawing && !d.add) { const g = this.onGround(e); if (g) this.put(g); return; }
    if (d.dot) { if (d.dot.n >= 1000) { this.answer(this.book.addNode(d.dot.id, d.dot.n - 999, d.from!)); this.pick([{ id: d.dot.id, n: d.dot.n - 999 }]); return; } const p = d.dot; this.pick(d.add ? (this.has(p) ? this.picked.filter((x) => x.id !== p.id || x.n !== p.n) : [...this.picked, p]) : [p]); return; }
    if (!d.add) this.pick([]);
  };
  /** a click with something in hand */
  private put(g: Pt): void {
    const D = this.drawing!, { book, h } = this;
    if (D.do === 'line') {
      const l = D.id ? book.lines.find((r) => r.id === D.id) : null;
      if (l) this.answer(book.addNode(l.id, l.pts.length, g)); else { const w = this.answer(book.place('lines', [{ kind: D.kind, pts: [g], ...(D.kind === 'new' ? {} : { top_kmh: 40 }) }])); if (!w.ok) return; D.id = w.ids[0]; }
      this.pick([{ id: D.id!, n: (book.get(D.id!) as RailLine).pts.length - 1 }]); return;
    }
    if (D.do === 'gap') {
      const l = book.lines.find((r) => r.id === D.id), n = l && h.laid().near(l.id, g); if (!l || !n) return; if (Math.abs(n[1]) > 25) { h.say('Click on the line itself', 3); return; }
      if (D.from === undefined) { D.from = n[0]; h.say('Now where they begin again', 6); h.told(); return; } const a = Math.min(D.from, n[0]), b = Math.max(D.from, n[0]); this.drawing = null; if (b - a < 1) { h.told(); return; } this.answer(book.set([{ id: l.id, gaps: [...l.gaps, [+a.toFixed(1), +b.toFixed(1)]] }])); return;
    }
    const line = this.nearest(g); if (!line) { h.say('Click by a line: nothing is within 60 m', 3); return; }
    if (D.do === 'crossings') { const w = this.answer(book.place('crossings', [{ line: line.id, at: g, ...(line.old ? { surface: 'boards', guard: 'hand barriers' } : {}) }])); this.drawing = null; h.say('', 0); if (w.ok) this.pick([{ id: w.ids[0], n: -1 }]); return; }
    const w = this.answer(book.place('things', [{ what: D.what, line: line.id, at: g, side: line.off < 0 ? 'left' : 'right', ...(D.what === 'platform' && line.old ? { old: true, top_m: 0.35, wide_m: 3, long_m: 40, off_m: 1.5 } : {}) }])); this.drawing = null; if (w.ok) this.pick([{ id: w.ids[0], n: -1 }]);
  }
  private nearest(g: Pt): { id: string; off: number; old: boolean } | null { let best = 60, o: { id: string; off: number; old: boolean } | null = null; for (const l of this.book.lines) { if (l.hidden) continue; const n = this.h.laid().near(l.id, g); if (n && Math.abs(n[1]) < best) { best = Math.abs(n[1]); o = { id: l.id, off: n[1], old: l.kind !== 'new' }; } } return o; }

  takeOut(): void {
    const lines = [...new Set(this.picked.filter((p) => p.n >= 0).map((p) => p.id))], rest = this.picked.filter((p) => p.n < 0).map((p) => p.id); this.stepKey = '';
    for (const id of lines) { this.answer(this.book.removeNodes(id, this.picked.filter((p) => p.id === id).map((p) => p.n))); this.book.held = true; } if (rest.length) this.answer(this.book.remove(rest)); this.book.held = false; this.pick([]);
  }
  private frame(p: Pick): void { const r = this.book.get(p.id); if (!r) return; const a = 'pts' in r ? r.pts[Math.min(p.n, r.pts.length - 1)] : r.at, b = 'pts' in r ? 90 : 26, g = this.h.ground(a[0], a[1]); this.h.look([a[0] - b * 0.5, a[1] - b, g + b * 0.45], [a[0], a[1], g + 1], 50); }
  private readonly key = (e: KeyboardEvent): void => {
    if (!this.on || (e.target as HTMLElement | null)?.closest?.('input, textarea, select')) return; const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), did = (): void => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (mod && k === 'z') { did(); this.stepKey = ''; if (!(e.shiftKey ? this.book.redo() : this.book.undo())) this.h.say(e.shiftKey ? 'Nothing to do again' : 'Nothing to undo', 2); this.trim(); }
    else if (mod && k === 'd' && this.picked.length) { did(); const w = this.answer(this.book.duplicate([...new Set(this.picked.map((p) => p.id))])); if (w.ok) this.pick(w.ids.map((id) => ({ id, n: this.book.sortOf(id) === 'lines' ? 0 : -1 }))); }
    else if ((k === 'delete' || k === 'backspace') && this.picked.length) { did(); this.takeOut(); }
    else if ((k === 'escape' || k === 'enter') && (this.drawing || this.picked.length)) { did(); if (this.drawing) { this.drawing = null; this.h.told(); } else this.pick([]); }
    else if (k === 'f' && !mod && this.picked.length) { did(); this.frame(this.picked[0]); }
  };
  private trim(): void { this.pick(this.picked.filter((p) => { const r = this.book.get(p.id); return r && (p.n < 0 || p.n < ((r as RailLine).pts?.length ?? 0)); })); }

  // ---------------------------------------------------------------- the panel
  private draw(d: Draw, t: string): void { this.drawing = d; this.h.say(t, 8); this.h.told(); }
  private fields(sort: Sort, rows: Row[], which: string[]): Items {
    const ids = rows.map((r) => r.id), first = rows[0] as unknown as Record<string, unknown>;
    return which.map((k) => {
      const f: Field = FIELDS[sort][k], label = f.label ?? cap(k), v = first[k], o = { hint: f.is }, set = (x: unknown): void => this.edit(ids, { [k]: x });
      if (f.type === 'number') { const [a, b] = f.range!; return slider(label, v as number, [a, b, b - a > 60 ? 1 : b - a > 12 ? 0.5 : 0.05], set, { ...o, suffix: f.unit ? ` ${f.unit}` : '' }); }
      if (f.type === 'choice') return select(label, v as string, f.of!.map((x) => ({ value: x, label: THINGS[x]?.label ?? cap(x) })), set, o);
      return f.type === 'on/off' ? toggle(label, !!v, set, o) : text(label, String(v ?? ''), set);
    });
  }
  private pickedItems(): Items {
    const rows = [...new Set(this.picked.map((p) => p.id))].map((id) => this.book.get(id)).filter((r): r is Row => !!r), sorts = new Set(rows.map((r) => this.book.sortOf(r.id))); if (!rows.length) return [note('Click a dot in the view, or a row below. \u2318 or Ctrl adds or takes out; \u2318 or Ctrl and a drag boxes.', { inline: true })];
    const end = buttons(button('Look at it (F)', () => this.frame(this.picked[0])), button('Copy (\u2318D)', () => { const w = this.answer(this.book.duplicate(rows.map((r) => r.id))); if (w.ok) this.pick(w.ids.map((id) => ({ id, n: this.book.sortOf(id) === 'lines' ? 0 : -1 }))); }), button('Delete', () => this.takeOut()));
    if (sorts.size > 1) return [note(`${rows.length} picked, of different sorts: they can be moved, copied and deleted together.`, { inline: true }), end];
    const sort = [...sorts][0]!, one = rows.length === 1;
    if (sort === 'lines') {
      const l = rows[0] as RailLine, laid = this.h.laid(), w = laid.way(l.id)!, R = w.radii(), ns = this.picked.filter((p) => p.id === l.id).map((p) => p.n), n = ns[0], q = w.drive(10, l.top_kmh); let steep = 0; for (let i = 4; i < q.length; i += 4) steep = Math.max(steep, Math.abs(this.h.ground(q[i], q[i + 1]) - this.h.ground(q[i - 4], q[i - 3])) * 10);
      return [one && text('Name', l.name, (x) => this.edit([l.id], { name: x })), ...this.fields('lines', rows, ['kind', 'top_kmh', 'buffer_start', 'buffer_end', 'hidden']),
        one && row('Length', `${w.length().toFixed(0)} m, steepest ${steep.toFixed(1)} %`),
        one && ns.length === 1 && n > 0 && n < l.pts.length - 1 && slider(`Bend at node ${n + 1}`, Math.round(R[n]) || 700, [50, 3000, 10], (x) => this.edit([l.id], { radius: { ...l.radius, [n]: x } }), { suffix: ' m', hint: 'its radius: as wide as this, or as wide as fits between the nodes beside it' }),
        one && ns.length === 1 && R[n] > 0 && row('As laid', `${R[n].toFixed(0)} m, limit ${Math.min(l.top_kmh, Math.floor((Math.sqrt(0.65 * R[n]) * 3.6 + 0.01) / 5) * 5)} km/h`),
        ...(one ? l.gaps.map((g, k) => row(`Rails up, ${g[0].toFixed(0)} to ${g[1].toFixed(0)} m`, <button type="button" className="btn" onClick={() => this.edit([l.id], { gaps: l.gaps.filter((_, i) => i !== k) })}>Lay them again</button>)) : []),
        one && buttons(button('Go on drawing it', () => this.draw({ do: 'line', kind: l.kind, id: l.id }, 'Click to go on from its end; Esc when done')), button('Take rails up', () => this.draw({ do: 'gap', id: l.id }, 'Click on the line where they stop'))),
        one && buttons(button(this.h.onLine() === l.id ? 'The train is on it' : 'Put the train on it', () => this.h.drive(l.id), { active: this.h.onLine() === l.id })), end];
    }
    if (sort === 'crossings') { const c = rows[0] as Crossing, st = this.h.works(c.id); return [one && text('Name', c.name, (x) => this.edit([c.id], { name: x })), ...this.fields('crossings', rows, ['wide_m', 'turn_deg', 'surface', 'guard', 'warning_signs', 'stop_signs', 'bollards', 'blocks', 'stop_lines', 'road_m', 'hidden']), one && st && row('Now', st.down > 0.99 ? 'shut for the train' : st.warns ? 'closing' : st.down > 0 ? 'opening' : 'open to the road'), end]; }
    const t = rows[0] as Thing, same = rows.every((r) => (r as Thing).what === t.what), sets = same ? THINGS[t.what].sets ?? [] : [];
    return [one && text('Name', t.name, (x) => this.edit([t.id], { name: x })), ...this.fields('things', rows, [...(one ? ['what'] : []), 'side', 'off_m', ...(t.what === 'platform' ? [] : ['faces', 'turn_deg']), ...sets, 'hidden']), end];
  }
  items(): Items {
    const b = this.book, all: { id: string; n: number; name: string; is: string; hidden: boolean }[] = [...b.lines.map((l) => ({ id: l.id, n: 0, name: l.name, is: `${(this.h.laid().way(l.id)!.length() / 1000).toFixed(2)} km`, hidden: l.hidden })), ...b.crossings.map((c) => ({ id: c.id, n: -1, name: c.name, is: 'crossing', hidden: c.hidden })), ...b.things.map((t) => ({ id: t.id, n: -1, name: t.name, is: THINGS[t.what]?.label.split(',')[0].toLowerCase() ?? t.what, hidden: t.hidden }))];
    const click = (i: number, e: MouseEvent): void => { const p = { id: all[i].id, n: all[i].n }, on = this.picked.some((x) => x.id === p.id); if (e.shiftKey && this.last >= 0) { this.pick(all.slice(Math.min(this.last, i), Math.max(this.last, i) + 1).map(({ id, n }) => ({ id, n }))); return; } this.last = i; this.pick(e.ctrlKey || e.metaKey ? (on ? this.picked.filter((x) => x.id !== p.id) : [...this.picked, p]) : [p]); };
    const D = this.drawing;
    return [
      group('Put down', [
        D && note(D.do === 'line' ? 'Click along the ground, a node at each bend. Esc when done.' : D.do === 'gap' ? (D.from === undefined ? 'Click on the line where the rails stop.' : 'Click where they begin again.') : 'Click by a line, on the side it is to stand.', { inline: true }), D && buttons(button('Done (Esc)', () => { this.drawing = null; this.h.told(); }, { active: true })),
        select('Track', this.kind, [{ value: 'new', label: 'New line, standard gauge' }, { value: 'old', label: 'Old line, narrow' }, { value: 'buried', label: 'Old line, sunk in earth' }], (x) => { this.kind = x as RailLine['kind']; this.h.told(); }), buttons(button('Draw a line', () => this.draw({ do: 'line', kind: this.kind }, 'Click along the ground, a node at each bend; Esc when done'))),
        buttons(button('Vehicle crossing', () => this.draw({ do: 'crossings' }, 'Click on a line where the road crosses it'))),
        select('Beside the line', this.what, Object.entries(THINGS).map(([k, t]) => ({ value: k, label: t.label })), (x) => { this.what = x; this.h.told(); }, { hint: THINGS[this.what].is }), buttons(button(`Put down: ${THINGS[this.what].label.toLowerCase()}`, () => this.draw({ do: 'things', what: this.what }, 'Click by a line, on the side it is to stand'))),
      ], { tone: 'create' }),
      group(this.picked.length > 1 ? `Picked: ${this.picked.length}` : 'Picked', this.pickedItems(), { tone: 'selection' }),
      group('On the ground', [custom('all', () => <div className="li-table" role="grid">{all.map((r, i) => <button key={r.id} type="button" className={`li-row${this.picked.some((p) => p.id === r.id) ? ' on' : ''}${r.hidden ? ' off' : ''}`} style={{ gridTemplateColumns: '1fr auto' }} onClick={(e) => click(i, e)} onDoubleClick={() => this.frame({ id: r.id, n: r.n })}><span>{r.name}</span><span style={{ opacity: 0.6 }}>{r.is}</span></button>)}</div>)]),
      group('Undo and share', [buttons(button('Undo (\u2318Z)', () => { this.book.undo(); this.trim(); }), button('Redo (\u21e7\u2318Z)', () => { this.book.redo(); this.trim(); })), buttons(button('Copy as JSON', () => { void navigator.clipboard.writeText(JSON.stringify(b.save(), null, 1)); this.h.say('Copied', 2); }), button('Paste JSON', () => { void navigator.clipboard.readText().then((t) => { b.load(JSON.parse(t) as SavedRail); this.pick([]); this.h.say('Loaded', 2); }).catch((e: Error) => this.h.say(e.message, 6)); }))]),
    ];
  }
  agentItems(): Items { return [group('What an agent calls', [note('The panel, the mouse and an agent write through the same calls. describe() says every field, its range and what it means; each write answers what it did, what it refused and why.', { inline: true }), custom('agent', () => <Agent book={this.book} />)])]; }
}
const CALLS = ['describe', 'list', 'get', 'place', 'set', 'addNode', 'removeNodes', 'remove', 'duplicate', 'save', 'undo', 'redo'];
function Agent({ book }: { book: RailBook }): ReactNode {
  const [src, setSrc] = useState("place('crossings', [{ at: [-300, 60], wide_m: 7, guard: 'half barriers' }])"), [out, setOut] = useState('');
  const run = (): void => { try { const m = /^\s*(?:book\.)?([a-zA-Z]+)\(([\s\S]*)\)\s*;?\s*$/.exec(src); if (!m || !CALLS.includes(m[1])) throw new Error(`One call at a time: ${CALLS.join(', ')}`);
    // (what is typed here runs in this dev page alone, as typed in its console)
    const args = new Function(`return [${m[2]}]`)() as unknown[]; setOut(JSON.stringify((book as unknown as Record<string, (...a: unknown[]) => unknown>)[m[1]](...args), null, 1) ?? 'done'); } catch (e) { setOut(e instanceof Error ? e.message : String(e)); } };
  return <div className="li-agent"><textarea aria-label="A call" rows={5} value={src} spellCheck={false} onChange={(e) => setSrc(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) run(); }} /><button type="button" className="btn" onClick={run}>Run ({'\u2318\u21b5'})</button><pre>{out}</pre></div>;
}
