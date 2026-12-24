// gpuocean's settings pane on the surf page (Kobina, 24 Dec 2026: "bring the gpu ocean settings pane here so I can do some tweaking and
// see"). His project's own panel, built as its src/ui.js builds it and dressed as its index.html dresses it, from the same table
// (vendor/spec.js): its water groups, straight on the sea that is on the page. Added to them: what the new look has of its own
// (host.ts SurfLook), its reflections and light, the weather, the coast's waves and the tide, and what each pass takes on the graphics
// card. What is moved is kept in this browser, and can be copied out as numbers; nothing of it reaches the game by itself.
// `?pane=0`: without it; `?pane=1`: with it on a page that is held.
// (TypeScript: the page's own controls, nothing of it is in the game.)
import type { GpuSea } from '../render/gpuocean';
import type { SurfLook } from '../render/gpuocean/host';
import { presetParams } from '../render/gpuocean/inland';
import { OCEAN_PARAMS, SEA_NET } from '../render/gpuocean/params';
import { SPEC, type SpecItem } from '../render/gpuocean/vendor/spec';
import { OCEAN_LOOKS, specLabel, WATER_GROUPS } from '../editor/panels/waterLook';
import { SURF_FIELDS, type SeaObj } from '../sea/objects';
import type { SeaShape } from '../sea/shape';

type Val = number | string | boolean;
interface Item { id: string; label: string; type?: 'select' | 'check'; options?: { value: string; label: string }[]; min?: number; max?: number; step?: number; hint?: string; start: Val; get(): Val; set(v: Val): void;
  /** puts it back where it was (none: by setting `start`) */
  back?(): void }
interface Group { name: string; open?: boolean; items: Item[]; note?(): string }
export interface PaneHost {
  sea: GpuSea; shape: SeaShape | null; preset: string; old: boolean;
  /** where the camera is, metres east and north of the city's centre */
  eye(): { x: number; y: number };
  weather(cover: number, rain: number): void; cover: number; rain: number;
  night(on: boolean): void; dark: boolean;
  /** the city's sun shadows are on the page (`?shade=1`) */
  shade: boolean;
}
const KEY = 'accra.oceanPane';
interface Kept { open: Record<string, boolean>; shut: boolean; vals: Record<string, Val> }

const CSS = `
#ocean{position:fixed;top:10px;left:10px;max-height:calc(100vh - 40px);width:300px;overflow-y:auto;padding:10px 14px;box-sizing:border-box;background:rgba(10,20,30,.66);color:#eee;border-radius:8px;font:12px/1.7 system-ui,sans-serif;user-select:none;backdrop-filter:blur(6px);z-index:5;color-scheme:dark;scrollbar-width:thin;scrollbar-color:rgba(255,255,255,.25) transparent}
#ocean:not([open]){width:auto}
#ocean>summary{cursor:pointer;font-weight:600;list-style:none;display:flex;gap:8px;align-items:baseline}
#ocean>summary::-webkit-details-marker,#ocean .group>summary::-webkit-details-marker{display:none}
#ocean .fps{margin-left:auto;font-variant-numeric:tabular-nums;opacity:.75;font-weight:400}
#ocean .group{margin-top:10px}
#ocean .group>summary{cursor:pointer;list-style:none;display:flex;align-items:center;gap:6px;margin:0 0 2px;font-size:11px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;opacity:.6;border-bottom:1px solid rgba(255,255,255,.12);padding-bottom:2px}
#ocean .group>summary::before{content:'\\25B8';font-size:9px;opacity:.8}
#ocean .group[open]>summary::before{content:'\\25BE'}
#ocean .group>summary:hover{opacity:.9}
#ocean label,#ocean .cost div{display:grid;grid-template-columns:108px 1fr 38px;gap:8px;align-items:center}
#ocean label>span{text-align:right;font-variant-numeric:tabular-nums;opacity:.85}
#ocean label>span:first-child{text-align:left}
#ocean label.moved>span:first-child{color:#ffd479;opacity:1;cursor:pointer}
#ocean input[type=range]{width:100%;min-width:0;margin:0}
#ocean input[type=checkbox]{justify-self:start;margin:0}
#ocean select,#ocean button{width:100%;background:rgba(255,255,255,.1);color:#eee;border:1px solid rgba(255,255,255,.2);border-radius:4px;padding:1px 3px;font:inherit}
#ocean button{cursor:pointer;padding:2px 6px}
#ocean .acts{display:flex;gap:6px;margin-top:8px}
#ocean .cost div{grid-template-columns:108px 1fr 56px;font-variant-numeric:tabular-nums}
#ocean .cost i{height:4px;border-radius:2px;background:#5fd3bc;display:block}
#ocean .cost b{font-weight:400;text-align:right;opacity:.85}
#ocean p{margin:8px 0 0;opacity:.6;line-height:1.5}`;

/** what the new look has of its own (host.ts SURF_LOOK), in plain words */
const LOOK: [keyof SurfLook, string, string][] = [
  ['patches', 'wind patches', 'How much the wind roughens the sea in patches, seen from afar.'],
  ['shade', 'shadows', 'How dark the shadows are that fall on the water.'],
  ['spray', 'spray', 'How much water is thrown up where a wave breaks.'],
  ['bubbles', 'foam bubbles', 'How much of the foam is single bubbles, close up.'],
  ['relief', 'foam height', 'How far the foam stands up from the water, close up.'],
  ['lace', 'foam lace', 'How much of the old foam is a net with holes in it.'],
  ['sand', 'stirred sand', 'How much sand the breaking waves carry in them.'],
];

/** his sliders that reach nothing in the new sea, and so are not offered on it: the old foam's plates and its rim (its white water is
 *  drawn another way), the six ripple layers' stretch (the wind's own waves stand there), the sky seen from below, the motes and the port's
 *  edge (composite.ts draws the eye under water), the wire view, and the wash's old depth (which only sets the wash back to rest) and its foam's overshoot */
const NOT_NEW = new Set(['plate', 'noiseScale', 'noiseSpeed', 'laceLow', 'laceHigh', 'crestStart', 'crestFull', 'crestScale', 'contactWidth', 'streaks', 'rippleAniso', 'rippleStrength', 'depth', 'lapOvershoot', 'particleDensity', 'waterlineThickness', 'wireframe']);

function groups(o: PaneHost): Group[] {
  const { sea } = o, ocean = sea.ocean, p = ocean.params as unknown as Record<string, Val>, out: Group[] = [], net = ocean.surf > 0 ? SEA_NET : {};
  const own = (id: string): Val => ({ ...OCEAN_PARAMS, ...net } as unknown as Record<string, Val>)[id];
  const live = (id: string, label: string, r: [number, number, number], get: () => number, set: (v: number) => void, hint?: string): Item => ({ id, label, min: r[0], max: r[1], step: r[2], hint, start: get(), get, set: (v) => set(Number(v)) });
  if (ocean.surf > 0) out.push({ name: 'white water', open: true, items: LOOK.filter(([k]) => k !== 'shade' || o.shade).map(([k, label, hint]) => live(`look.${k}`, label, [0, 1, 0.01], () => ocean.look[k], (v) => { ocean.look[k] = v; }, hint)) });
  for (const g of SPEC) {
    if (!WATER_GROUPS[g.group] || g.group === 'edge') continue;
    out.push({ name: WATER_GROUPS[g.group].toLowerCase(), open: g.group === 'waves', items: g.items.filter((it) => !it.skipParam && !it.inland && !(ocean.surf > 0 && NOT_NEW.has(it.id))).map((it: SpecItem) => ({
      id: it.id, label: specLabel(it).toLowerCase(), type: it.type, options: it.options?.map((v) => ({ value: v, label: v })), min: it.min, max: it.max, step: it.step, hint: it.hint,
      start: it.type === 'check' ? false : own(it.id) ?? it.value ?? 0, get: () => p[it.id], set: (v) => { p[it.id] = v; } })) });
  }
  out.push({ name: 'reflections and light', items: [
    live('refl.sky', 'sky in the water', [0, 2, 0.01], () => ocean.refl.sky, (v) => { ocean.refl.sky = v; }),
    live('refl.sun', 'sun glitter', [0, 2, 0.01], () => ocean.refl.sun, (v) => { ocean.refl.sun = v; }),
    ...(sea.pass.envSteps > 0 ? [live('envAmount', 'land and boats', [0, 2, 0.01], () => (sea.env ? sea.envAmount : 0), (v) => { sea.env = v > 0; sea.envAmount = v; }, 'How much of the land and the boats is mirrored.')] : []),
    live('gain', 'brightness', [0.2, 4, 0.02], () => sea.gain, (v) => { sea.gain = v; }),
  ] });
  let { cover, rain } = o;
  out.push({ name: 'weather', items: [
    live('cover', 'cloud', [0, 1, 0.01], () => cover, (v) => { o.weather((cover = v), rain); }), live('rain', 'rain', [0, 1, 0.01], () => rain, (v) => { o.weather(cover, (rain = v)); }),
    { id: 'night', label: 'night', type: 'check', start: o.dark, get: () => o.dark, set: (v) => { o.night((o.dark = v === true)); } },
  ] });
  const shape = o.shape;
  if (shape && ocean.surf > 0) {
    const tide = () => shape.now.own.tide, was = shape.now;
    // (the waves he is looking at: where a stretch of shore has waves of its own drawn, those, as the kernel has them (swell.rs whose_waves), or,
    // before the first frame, the nearest within the 900 m they are heard; else the coast's own)
    const drawn = () => shape.now.things.surf.filter((r) => !r.hidden && r.pts.length >= 2);
    const mine = (): SeaObj | null => {
      const list = drawn(), k = ocean.surfWhose();
      if (k >= -1) return list[k] ?? null;
      const e = o.eye(), far = (r: SeaObj) => Math.min(...r.pts.map(([x, y]) => Math.hypot(x - e.x, y - e.y)));
      return list.reduce<SeaObj | null>((a, r) => (far(r) < Math.min(900, a ? far(a) : Infinity) ? r : a), null);
    };
    const setOf = (r: SeaObj, now = shape.now): Record<string, number> => now.styles.find((s) => s.id === r.style)?.set ?? r.set;
    const waves = (k: string): number => { const r = mine(); return r ? setOf(r)[k] : (shape.now.own.waves as unknown as Record<string, number>)[k]; };
    const put = (k: string, v: number): void => {
      const { things, own } = shape.now, m = mine();
      if (!m) { shape.change({ own: { ...own, waves: { ...own.waves, [k]: v } } }); return; }
      shape.change({ things: { ...things, surf: things.surf.map((r) => (r.id === m.id ? { ...r, style: undefined, set: { ...setOf(r), [k]: v } } : r)) } });
    };
    const back = (k: string): void => {
      const { things, own } = shape.now;
      shape.change({ own: { ...own, waves: { ...own.waves, [k]: (was.own.waves as unknown as Record<string, number>)[k] } },
        things: { ...things, surf: things.surf.map((r) => { const q = was.things.surf.find((f) => f.id === r.id); return q ? { ...r, set: { ...r.set, [k]: setOf(q, was)[k] } } : r; }) } });
    };
    out.push({ name: 'waves on the shore', note: () => { const r = mine(); return r ? `Of ${r.name || 'the surf drawn here'}, the stretch you are at.` : 'The coast\'s own, wherever none are drawn.'; }, items: SURF_FIELDS.map((f) => live(`shore.${f.k}`, `${f.label.toLowerCase()}${f.by === 100 || !f.suffix ? '' : ` (${f.suffix.trim()})`}`, [f.lo, f.hi, f.step], () => waves(f.k), (v) => put(f.k, v), f.hint)).map((it, i) => ({ ...it, back: () => back(SURF_FIELDS[i].k) })) });
    out.push({ name: 'tide', items: [
      { id: 'tide.held', label: 'hold it', type: 'check', start: tide().held, get: () => tide().held, set: (v) => { shape.change({ own: { ...shape.now.own, tide: { ...tide(), held: v === true } } }); } },
      live('tide.at', 'held at (m)', [-0.9, 0.9, 0.05], () => tide().at, (v) => { shape.change({ own: { ...shape.now.own, tide: { ...tide(), at: v } } }); }),
    ] });
  }
  return out;
}

/** puts the pane on the page; `tick` once a frame with how long it was (s) */
export function oceanPane(o: PaneHost): { tick(dt: number): void; set(id: string, v: Val): void; items: Item[]; reset(): void; numbers(): Record<string, Val> } {
  let kept: Kept = { open: {}, shut: false, vals: {} };
  try { kept = { ...kept, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Kept>) }; } catch { /* (nothing kept) */ }
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(kept)); } catch { /* (a private window) */ } };
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, into: Element | null, text?: string, cls?: string): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; into?.appendChild(e); return e; };
  el('style', document.head, CSS);
  const root = el('details', document.body);
  root.id = 'ocean'; root.open = !kept.shut;
  root.addEventListener('toggle', () => { kept.shut = !root.open; keep(); });
  const head = el('summary', root, 'gpu ocean'), fps = el('span', head, '', 'fps');
  // (its controls are its own: keys on them are not flights, nor is a drag on it a turn of the view)
  for (const e of ['keydown', 'pointerdown', 'wheel'] as const) root.addEventListener(e, (x) => x.stopPropagation());
  const all: Item[] = [], shown = new Map<string, () => void>();
  const again = (q: Record<string, string | null>): void => { const u = new URL(location.href); for (const [k, v] of Object.entries(q)) { if (v === null) u.searchParams.delete(k); else u.searchParams.set(k, v); } location.href = u.href; };
  const home = (it: Item): void => { if (it.back) it.back(); else it.set(it.start); };
  const control = (into: Element, it: Item): void => {
    const l = el('label', into), name = el('span', l, it.label);
    if (it.hint) l.title = it.hint;
    let show: () => void;
    const mark = () => { const m = kept.vals[it.id] !== undefined; l.classList.toggle('moved', m); name.title = m ? 'Click to put it back' : it.hint ?? ''; };
    const set = (v: Val) => { it.set(v); kept.vals[it.id] = v; keep(); show(); };
    if (it.type === 'select') {
      const s = el('select', l); for (const c of it.options ?? []) el('option', s, c.label).value = c.value;
      s.addEventListener('change', () => set(s.value)); el('span', l); show = () => { s.value = String(it.get()); mark(); };
    } else if (it.type === 'check') {
      const b = el('input', l); b.type = 'checkbox';
      b.addEventListener('change', () => set(b.checked)); el('span', l); show = () => { b.checked = it.get() === true; mark(); };
    } else {
      const r = el('input', l), n = el('span', l);
      r.type = 'range'; r.min = String(it.min ?? 0); r.max = String(it.max ?? 1); r.step = String(it.step ?? 0.01);
      r.addEventListener('input', () => set(parseFloat(r.value)));
      show = () => { const v = Number(it.get()); r.value = String(v); n.textContent = String(+v.toFixed(3)); mark(); };
    }
    name.addEventListener('click', (e) => { if (kept.vals[it.id] === undefined) return; e.preventDefault(); home(it); delete kept.vals[it.id]; keep(); show(); });
    shown.set(it.id, show); all.push(it);
  };
  const section = (name: string, open: boolean): HTMLDetailsElement => {
    const d = el('details', root, undefined, 'group'); el('summary', d, name); d.open = kept.open[name] ?? open;
    d.addEventListener('toggle', () => { kept.open[name] = d.open; keep(); });
    return d;
  };
  const row = (into: Element, name: string, options: { value: string; label: string }[], at: string, pick: (v: string) => void): HTMLSelectElement => {
    const l = el('label', into); el('span', l, name);
    const s = el('select', l); for (const c of options) el('option', s, c.label).value = c.value;
    s.value = at; s.addEventListener('change', () => pick(s.value)); el('span', l);
    return s;
  };
  const top = section('scene', true);
  row(top, 'sea', [{ value: 'new', label: 'the new sea' }, { value: 'old', label: 'the old one' }], o.old ? 'old' : 'new', (v) => again({ qset: v === 'old' ? 'surf:0,hulls:0,wakes:0,wakeSpray:0' : null }));
  row(top, 'quality', ['low', 'medium', 'high', 'ultra'].map((v) => ({ value: v, label: v })), o.preset, (v) => again({ q: v }));
  const preset = row(top, 'preset', [{ value: '', label: "accra's own" }, ...OCEAN_LOOKS.map((l) => ({ value: l.value, label: l.label.toLowerCase() }))], '', (v) => {
    const p = presetParams(v || 'sea') as unknown as Record<string, Val>;
    for (const it of all) if (it.id in p && !it.type && it.id !== 'waveDir') { if (v) { it.set(p[it.id]); kept.vals[it.id] = p[it.id]; } else { it.set(it.start); delete kept.vals[it.id]; } shown.get(it.id)?.(); }
    keep();
  });
  const acts = el('div', top, undefined, 'acts'), put = (t: string, f: (b: HTMLButtonElement) => void) => { const b = el('button', acts, t); b.addEventListener('click', () => f(b)); };
  const reset = (): void => { for (const it of all) if (kept.vals[it.id] !== undefined) home(it); kept.vals = {}; preset.value = ''; keep(); for (const f of shown.values()) f(); };
  put('put all back', reset);
  put('copy numbers', (b) => { void navigator.clipboard.writeText(JSON.stringify(kept.vals, null, 1)).then(() => { b.textContent = 'copied'; }, () => { b.textContent = 'could not copy'; }).finally(() => setTimeout(() => { b.textContent = 'copy numbers'; }, 1500)); });
  const cost = section('cost on the graphics card', true), bars = el('div', cost, undefined, 'cost'), note = el('p', cost);
  const notes: (() => void)[] = [];
  for (const g of groups(o)) {
    const d = section(g.name, g.open === true);
    if (g.note) { const n = el('p', d), say = g.note; notes.push(() => { const t = say(); if (n.textContent !== t) { n.textContent = t; for (const it of g.items) shown.get(it.id)?.(); } }); }
    for (const it of g.items) control(d, it);
  }
  el('p', root, 'What you move turns yellow and is kept in this browser. Click a yellow name to put it back.');
  for (const it of all) { const v = kept.vals[it.id]; if (v !== undefined) it.set(v); }
  for (const f of shown.values()) f();
  for (const f of notes) f();
  let avg = 0, since = 1;
  return {
    items: all, reset, numbers: () => kept.vals, set: (id, v) => { const it = all.find((x) => x.id === id); if (it) { it.set(v); kept.vals[id] = v; keep(); shown.get(id)?.(); } },
    tick(dt) {
      if (dt <= 0) return;
      avg = avg === 0 ? dt : avg + (dt - avg) * 0.05;
      if ((since += dt) < 0.5 || !root.open) return;
      since = 0;
      for (const f of notes) f();
      const t = o.sea.ocean.times;
      fps.textContent = `${(1 / avg).toFixed(0)} fps${t ? ` · ${t.total.toFixed(2)} ms` : ''}`;
      if (!t || !cost.open) { if (!t) note.textContent = 'This browser does not tell how long the card takes.'; return; }
      while (bars.children.length < t.names.length) { const d = el('div', bars); el('span', d); el('i', d); el('b', d); }
      for (let k = 0; k < bars.children.length; k++) {
        const d = bars.children[k] as HTMLElement, on = k < t.names.length;
        d.hidden = !on; if (!on) continue;
        d.children[0].textContent = t.names[k]; (d.children[1] as HTMLElement).style.width = `${Math.min(100, (100 * t.ms[k]) / Math.max(t.total, 1e-3))}%`; d.children[2].textContent = `${t.ms[k].toFixed(2)} ms`;
      }
      note.textContent = `The sea's own passes. At 120 pictures a second there are 8.3 ms for everything.`;
    },
  };
}
