// The look of a surface, in three tabs (Kobina, 24 Oct 2026: "a three tab section for setting the color/material/texture
// of a section ... generic enough so we can reuse it later for other models/assets that are not vehicles", after a
// configurator's: Color, Material, Textures; swatches as spheres with their names, the chosen one outlined). It edits a
// material (src/render/surfaceMaterial.ts MaterialSpec) and knows nothing of what it is on: the host gives the look as it
// is, writes what comes back, and opens an undo step when asked (`begin`, before a drag's first change; a click's
// change carries its own label). Colour is a tint over the material, as in Jig and the like: choosing a material
// afterwards puts its own colour back. Advanced settings under each tab: the finish's numbers, the texture's size, turn,
// relief and contrast. Glass is a material like the others (its colour the tint, its opacity, reflections and
// smoothness under Advanced settings): the host makes a surface given one a window, and one given a solid material solid.
// The Material tab has the thing's own materials first where the host gives them (a model's as it came: Kobina, 25 Oct
// 2026, "the model's materials show up in the material panel for selection and application"), then the library's and
// the glasses, each section folded or opened by its heading ("they should be collapsible"), as last left.
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { Slider } from '../../../vendor/sculptor/ui/controls';
import { GLASSES, MATERIALS, PALETTE, PATTERNS, PATTERN_SCALE, fromLibrary, isGlass, type LibraryMaterial, type MaterialSpec } from '../../../render/surfaceMaterial';
import { swatch } from './preview';
import { AgeTab, type AgeProps } from './AgeTab';
import './look.css';

export interface LookPanelProps {
  /** the look now (null: nothing to set it on, or only its age: `hint` says why) */
  spec: MaterialSpec | null;
  /** how it has aged (./AgeTab.tsx): the Age tab, on what has concrete, paint or metal (a bridge's Properties has only
   *  this: no colour, material or texture of its own to set) */
  age?: AgeProps | null;
  /** a choice before the palette of a colour that is not one (a car's own paint in the traffic): shown on, and picked */
  body?: { on: boolean; colour: string; label: string; title: string; pick: () => void } | null;
  /** the new look: `label` the undo list's name for a click's change; null for a drag's steps (`begin` opened its step) */
  onChange: (next: MaterialSpec, label: string | null) => void;
  /** an undo step for the drag that is starting */
  begin: (label: string) => void;
  /** back to what it was before any look was given (the button shows where this is set) */
  onReset?: (() => void) | null;
  resetLabel?: string;
  /** the undo labels' stem (the surface's owner) */
  history: string;
  hint?: string;
  /** the thing's own materials, the Material tab's first section (its heading `label`): each a look the host applies its
   *  own way when picked */
  own?: { label: string; items: OwnLook[] } | null;
  /** more sections of the host's own after `own` (the model editor: the model's other materials) */
  more?: { key: string; label: string; items: OwnLook[] }[];
  /** the host's own finishes in place of the Textures tab's patterns (the model editor: a hand-built model's finishes,
   *  which are its materials' names, not these textures), under the tab name `label` */
  finishes?: { label: string; items: OwnLook[] } | null;
  /** only what the host's materials can hold: no clear coat, extra reflections or glow under Advanced settings */
  simple?: boolean;
  /** no Metalness: a thatch's says which of its parts it is (fringe, cut edge, underside), not how metallic */
  noMetal?: boolean;
  /** the host's own rows under the tabs' body (the model editor: wear, rooms, a mural's tile) */
  extra?: ReactNode;
}

/** one of the thing's own materials: its swatch's look, its name, whether it is the one on, what it is (a tip) */
export interface OwnLook { key: string; name: string; spec: MaterialSpec; on: boolean; hint?: string; pick: () => void }

type Tab = 'color' | 'material' | 'texture' | 'age';
const TAB_KEY = 'accra.look.tab', ADV_KEY = 'accra.look.advanced', RECENT_KEY = 'accra.look.recent', FOLD_KEY = 'accra.look.folded';
const load = <T,>(k: string, d: T): T => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) as T : d; } catch { return d; } };
const save = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* (private window) */ } };

/** a material's swatch: its sphere once drawn, a flat disc of its colour until then */
export function Swatch({ spec, glass = false, size = 56 }: { spec: MaterialSpec; glass?: boolean; size?: number }) {
  const [, redraw] = useState(0);
  const url = swatch(spec, glass, () => redraw((n) => n + 1));
  return url ? <img className="look-ball" src={url} width={size} height={size} alt="" draggable={false} />
    : <span className="look-ball look-ball-wait" style={{ width: size, height: size, background: spec.colour }} />;
}

export function LookPanel(p: LookPanelProps) {
  const [tab, setTabState] = useState<Tab>(() => load<Tab>(TAB_KEY, 'material'));
  const [adv, setAdvState] = useState<boolean>(() => load(ADV_KEY, false));
  const setTab = (t: Tab) => { setTabState(t); save(TAB_KEY, t); };
  const setAdv = (v: boolean) => { setAdvState(v); save(ADV_KEY, v); };
  // (the Material tab's sections folded: own, materials, glass)
  const [folded, setFoldedState] = useState<Record<string, boolean>>(() => load(FOLD_KEY, {}));
  const fold = (k: string) => { const next = { ...folded, [k]: !folded[k] }; setFoldedState(next); save(FOLD_KEY, next); };
  const section = (k: string, label: string, count: number, body: ReactNode) => (
    <div className={`look-sec ${folded[k] ? '' : 'open'}`} key={k}>
      <button type="button" className="look-sec-head" aria-expanded={!folded[k]} onClick={() => fold(k)}>
        <span className={`look-caret ${folded[k] ? '' : 'open'}`}>▸</span> {label} <span className="look-sec-n">{count}</span></button>
      {!folded[k] && body}
    </div>
  );
  const m = p.spec;
  if (!m && p.age) return <div className="look"><div className="look-body"><AgeTab a={p.age} history={p.history} /></div>{p.extra}</div>;
  if (!m) return <div className="look look-empty"><p>{p.hint ?? 'Select something to give it a look.'}</p></div>;
  // (a glass: its tint, opacity, reflections and smoothness; no texture)
  const glass = isGlass(m);
  const ownTiles = (items: OwnLook[]) => (
    <div className="look-grid">{items.map((x) => (
      <button key={x.key} type="button" className={`look-tile ${x.on ? 'on' : ''}`} aria-pressed={x.on} title={x.hint ?? x.name} onClick={x.pick}>
        <Swatch spec={x.spec} glass={isGlass(x.spec)} />
        <span>{x.name}</span>
      </button>
    ))}</div>
  );
  const tabs: Tab[] = p.age ? ['color', 'material', 'texture', 'age'] : ['color', 'material', 'texture'];
  const shown: Tab = glass && tab === 'texture' ? 'material' : tab === 'age' && !p.age ? 'material' : tab;
  const set = (patch: Partial<MaterialSpec>, label: string | null) => p.onChange({ ...m, ...patch }, label);
  const slider = (label: string, value: number, range: [number, number, number], put: (x: number) => Partial<MaterialSpec>) => (
    <Slider key={label} label={label} value={value} min={range[0]} max={range[1]} step={range[2]} onEditStart={() => p.begin(`${p.history}: ${label.replace(/ \(.*\)$/, '').toLowerCase()}`)}
      onChange={(x) => set(put(x), null)} />
  );
  const advanced = (rows: ReactNode[]) => (
    <div className="look-adv">
      <button type="button" className="look-adv-head" aria-expanded={adv} onClick={() => setAdv(!adv)}><span className={`look-caret ${adv ? 'open' : ''}`}>▸</span> Advanced settings</button>
      {adv && <div className="look-adv-body">{rows}</div>}
    </div>
  );
  const tile = (x: LibraryMaterial) => <MaterialTile key={x.id} x={x} on={m.preset === x.id} pick={() => p.onChange(fromLibrary(x), `${p.history}: ${x.name.toLowerCase()}`)} />;
  return (
    <div className="look">
      <div className="look-now">
        <Swatch spec={m} glass={glass} size={40} />
        <div className="look-now-text"><b>{m.name}</b><span>{glass ? `Glass, ${Math.round((1 - m.clear) * 100)}% opaque` : m.pattern ? `${PATTERNS[m.pattern]} texture` : p.finishes?.items.some((x) => x.on) ? 'Finish' : 'No texture'}</span></div>
        {p.onReset && <button type="button" className="look-reset" title={p.resetLabel ?? 'As it was'} onClick={p.onReset}>Reset</button>}
      </div>
      <div className="look-tabs" role="tablist" style={{ gridTemplateColumns: `repeat(${tabs.length}, 1fr)` }}>
        {tabs.map((t) => (
          <button key={t} type="button" role="tab" aria-selected={shown === t} className={shown === t ? 'on' : ''} disabled={t === 'texture' && glass}
            title={t === 'texture' && glass ? 'Glass has no texture' : undefined} onClick={() => setTab(t)}>{t === 'color' ? 'Color' : t === 'material' ? 'Material' : t === 'age' ? 'Age' : p.finishes?.label ?? 'Textures'}</button>
        ))}
      </div>
      <div className="look-body">
        {shown === 'color' && <ColourTab m={m} p={p} set={set} />}
        {shown === 'material' && (
          <>
            {p.own && p.own.items.length > 0 && section('own', p.own.label, p.own.items.length, (
              <div className="look-grid">{p.own.items.map((x) => (
                <button key={x.key} type="button" className={`look-tile ${x.on ? 'on' : ''}`} aria-pressed={x.on} title={x.hint ?? x.name} onClick={x.pick}>
                  <Swatch spec={x.spec} glass={isGlass(x.spec)} />
                  <span>{x.name}</span>
                </button>
              ))}</div>
            ))}
            {(p.more ?? []).filter((x) => x.items.length > 0).map((x) => section(x.key, x.label, x.items.length, ownTiles(x.items)))}
            {section('mats', 'Materials', MATERIALS.length, <div className="look-grid">{MATERIALS.map(tile)}</div>)}
            {section('glass', 'Glass', GLASSES.length, <div className="look-grid">{GLASSES.map(tile)}</div>)}
            {advanced(glass ? [
              slider('Opacity (%)', Math.round((1 - m.clear) * 100), [0, 100, 1], (x) => ({ clear: 1 - x / 100 })),
              slider('Reflections', m.reflect, [0, 2, 0.01], (x) => ({ reflect: x })),
              slider('Smoothness', 1 - m.rough, [0, 1, 0.01], (x) => ({ rough: 1 - x })),
            ] : p.simple ? [
              slider('Roughness', m.rough, [0, 1, 0.01], (x) => ({ rough: x })),
              ...(p.noMetal ? [] : [slider('Metalness', m.metal, [0, 1, 0.01], (x) => ({ metal: x }))]),
            ] : [
              slider('Roughness', m.rough, [0, 1, 0.01], (x) => ({ rough: x })),
              slider('Metalness', m.metal, [0, 1, 0.01], (x) => ({ metal: x })),
              slider('Clear coat', m.coat, [0, 1, 0.01], (x) => ({ coat: x })),
              slider('Reflections', m.reflect, [0, 2, 0.01], (x) => ({ reflect: x })),
              slider('Glow', m.glow, [0, 4, 0.01], (x) => ({ glow: x })),
            ])}
          </>
        )}
        {shown === 'age' && p.age && <AgeTab a={p.age} history={p.history} />}
        {shown === 'texture' && p.finishes && ownTiles(p.finishes.items)}
        {shown === 'texture' && !p.finishes && (
          <>
            <div className="look-grid">
              {PATTERNS.map((name, i) => (
                <TextureTile key={name} m={m} i={i} on={m.pattern === i}
                  pick={() => set({ pattern: i, scale: i ? PATTERN_SCALE[i] : m.scale }, `${p.history}: ${i ? name.toLowerCase() : 'no texture'}`)} />
              ))}
            </div>
            {m.pattern > 0 && advanced([
              slider('Size (cm)', +(m.scale * 100).toFixed(2), [0.1, 15, 0.05], (x) => ({ scale: x / 100 })),
              slider('Turn (°)', m.rotate, [-180, 180, 1], (x) => ({ rotate: x })),
              slider('Relief', m.relief, [0, 3, 0.01], (x) => ({ relief: x })),
              slider('Contrast', m.contrast, [0, 2, 0.01], (x) => ({ contrast: x })),
            ])}
          </>
        )}
      </div>
      {p.extra}
    </div>
  );
}

function MaterialTile({ x, on, pick }: { x: LibraryMaterial; on: boolean; pick: () => void }) {
  const spec = fromLibrary(x);
  return (
    <button type="button" className={`look-tile ${on ? 'on' : ''}`} aria-pressed={on} title={x.name} onClick={pick}>
      <Swatch spec={spec} glass={isGlass(spec)} />
      <span>{x.name}</span>
    </button>
  );
}

/** a texture in the look's hue, at a middle brightness and a duller finish than it may have, so the texture reads (the
 *  look at the top shows it as it will be) */
function TextureTile({ m, i, on, pick }: { m: MaterialSpec; i: number; on: boolean; pick: () => void }) {
  const shown: MaterialSpec = { ...m, colour: mid(m.colour), rough: Math.max(m.rough, 0.4), coat: 0, reflect: 0, glow: 0,
    pattern: i, scale: PATTERN_SCALE[i], rotate: 0, relief: 1.5, contrast: 1.5 };
  return (
    <button type="button" className={`look-tile ${on ? 'on' : ''}`} aria-pressed={on} title={PATTERNS[i]} onClick={pick}>
      <Swatch spec={shown} />
      <span>{PATTERNS[i]}</span>
    </button>
  );
}

function mid(hex: string): string {
  const [h, s, v] = hsv(hex);
  return hexOf(h, Math.min(s, 0.6), Math.min(0.66, Math.max(0.46, v)));
}

// ---- the Color tab: a choice before the palette where the host has one (a car's body colour), the palette, the
// colours used last, and a colour of one's own (saturation and brightness in a square, hue in a strip, its code, and the
// screen's eyedropper where the browser has one)
function ColourTab({ m, p, set }: { m: MaterialSpec; p: LookPanelProps; set: (patch: Partial<MaterialSpec>, label: string | null) => void }) {
  const [recent, setRecent] = useState<string[]>(() => load<string[]>(RECENT_KEY, []));
  const remember = (c: string) => { const r = [c, ...recent.filter((x) => x !== c)].slice(0, 8); setRecent(r); save(RECENT_KEY, r); };
  const pick = (c: string) => { set({ colour: c }, `${p.history}: colour`); remember(c); };
  const on = (c: string) => !p.body?.on && c.toLowerCase() === m.colour.toLowerCase();
  const dot = (c: string) => (
    <button key={c} type="button" className={`look-dot ${on(c) ? 'on' : ''}`} style={{ '--dot': c } as CSSProperties} title={c} aria-label={c} aria-pressed={on(c)} onClick={() => pick(c)} />
  );
  const eye = typeof window !== 'undefined' && 'EyeDropper' in window;
  return (
    <div className="look-colour">
      {p.body && (
        <button type="button" className={`look-body-pick ${p.body.on ? 'on' : ''}`} aria-pressed={p.body.on} title={p.body.title} onClick={p.body.pick}>
          <span className="look-dot look-dot-body" style={{ '--dot': p.body.colour } as CSSProperties} />
          <span>{p.body.label}</span>
        </button>
      )}
      <div className="look-palette">{PALETTE.flat().map(dot)}</div>
      {recent.length > 0 && <><div className="look-sub">Recent</div><div className="look-palette">{recent.map(dot)}</div></>}
      <div className="look-sub">Your own</div>
      <ColourPicker value={p.body?.on ? p.body.colour : m.colour} begin={() => p.begin(`${p.history}: colour`)} live={(c) => set({ colour: c }, null)} commit={pick} remember={remember} />
      {eye && (
        <button type="button" className="look-eye" onClick={async () => {
          try { const r = await new (window as unknown as { EyeDropper: new () => { open(): Promise<{ sRGBHex: string }> } }).EyeDropper().open(); pick(r.sRGBHex.toLowerCase()); } catch { /* (cancelled) */ }
        }}>Pick a colour from the screen</button>
      )}
    </div>
  );
}

/** `live` a drag's steps (`begin` opened its undo step), `remember` its colour at the end; `commit` a code typed in */
function ColourPicker({ value, begin, live, commit, remember }: { value: string; begin: () => void; live: (c: string) => void; commit: (c: string) => void; remember: (c: string) => void }) {
  const [h0, s0, v0] = hsv(value);
  const [hue, setHue] = useState(h0);
  const drag = useRef<'sv' | 'h' | null>(null);
  const [text, setText] = useState(value);
  useEffect(() => { setText(value); const [h, s] = hsv(value); if (s > 0.02) setHue(h); }, [value]);
  const at = (e: ReactPointerEvent<HTMLDivElement>) => { const r = e.currentTarget.getBoundingClientRect(); return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))]; };
  const sv = (e: ReactPointerEvent<HTMLDivElement>) => { const [x, y] = at(e); live(hexOf(hue, x, 1 - y)); };
  const hh = (e: ReactPointerEvent<HTMLDivElement>) => { const [x] = at(e); setHue(x); live(hexOf(x, s0, v0)); };
  const start = (k: 'sv' | 'h') => (e: ReactPointerEvent<HTMLDivElement>) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = k; begin(); (k === 'sv' ? sv : hh)(e); };
  const move = (e: ReactPointerEvent<HTMLDivElement>) => { if (drag.current === 'sv') sv(e); else if (drag.current === 'h') hh(e); };
  const end = () => { if (drag.current) { drag.current = null; remember(value); } };
  return (
    <div className="look-picker">
      <div className="look-sv" style={{ '--hue': hexOf(hue, 1, 1) } as CSSProperties} onPointerDown={start('sv')} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
        <span className="look-knob" style={{ left: `${s0 * 100}%`, top: `${(1 - v0) * 100}%`, background: value }} />
      </div>
      <div className="look-hue" onPointerDown={start('h')} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
        <span className="look-knob" style={{ left: `${hue * 100}%`, top: '50%', background: hexOf(hue, 1, 1) }} />
      </div>
      <label className="look-hex"><span className="look-dot" style={{ '--dot': value } as CSSProperties} />
        <input value={text} spellCheck={false} aria-label="Colour code" onChange={(e) => setText(e.target.value)}
          onBlur={() => { const c = text.trim().toLowerCase(); if (/^#[0-9a-f]{6}$/.test(c) && c !== value) commit(c); else setText(value); }}
          onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
      </label>
    </div>
  );
}

function hsv(hex: string): [number, number, number] {
  const h = /^#?([0-9a-f]{6})$/i.exec(hex)?.[1] ?? '808080';
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  const hue = d === 0 ? 0 : mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [hue / 6, mx === 0 ? 0 : d / mx, mx];
}
function hexOf(h: number, s: number, v: number): string {
  const f = (n: number) => { const k = (n + h * 6) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
  return `#${[f(5), f(3), f(1)].map((x) => Math.round(x * 255).toString(16).padStart(2, '0')).join('')}`;
}
