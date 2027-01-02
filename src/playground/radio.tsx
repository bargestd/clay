// The car's radio on a page of its own (playground/radio.html, dev only): the dial and the player's own songs (src/sound/radio), every made dashboard with its radio card, its
// tank, its engine's heat and its warning lamps live over its painted picture, and the meter as it is with the camera behind (src/ui/instruments.ts, src/workers/instruments.ts).
// The game's own modules, given a game that is only its snapshot: a vehicle with a speed, a tank, an engine and a door, set here. The dashboards and the meter are drawn by the
// page in place of the map's worker, at the preset's rates and only when it would.
//   ?q=<preset>   &tones=1  stations made of test tones (radioTones.ts: the game has no songs yet)   &design=H1   &ui=0  the pictures alone   &night=1
// window.__radio: { radio, library, state, set(o), tick(s), design(id), show(panel), level(), pass(kind), map }
import '../game/screens';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowLeft, ChevronLeft, ChevronRight, Music, Power, Radio as RadioIcon, Volume1, Volume2 } from 'lucide-react';
import * as THREE from 'three';
import '../editor/ui/carsLibrary.css';
import './playground.css';
import '@sculptor/styles.css';
import '../editor/editor.css';
import '../ui/screens.css';
import './radio.css';
import { getQuality } from '../core/quality';
import { setFrozen } from '../core/freeze';
import { Panel } from '../editor/ui/panel/Panel';
import { button, buttons, group, note, row, select, slider, tab, tabs, toggle, type Items } from '../editor/ui/panel/items';
import { HEALTH_OFF, HEALTH_REC, HL, LIDS_OFF, ROLE_BOAT, S, SNAP_LEN, V, VEH_OFF } from '../game/shared';
import { BTN } from '../game/shared';
import type { GameMode } from '../game/game';
import type { GameKit } from '../game/kit';
import { onSetting, setSetting, setting } from '../game/kit/settings';
import { screenOf, themeNow } from '../game/kit/screens';
import { DESIGNS } from '../npc/cabin';
import { loadKtx2 } from '../render/ktx2';
import { setSoundOn, soundOn } from '../sound/master';
import { face } from '../sound/radio/face';
import { library } from '../sound/radio/library';
import { Radio } from '../sound/radio/radio';
import { Instruments } from '../ui/instruments';
import type { Minimap } from '../ui/minimap';
import { MM, MM_LEN, type Glass, type MinimapRequest } from '../ui/minimapWire';
import { drawScreen, type Drawn } from '../ui/screens';
import { Meter, drawGlass, instrumentFont, setRadio } from '../workers/instruments';
import { tone, tones } from './radioTones';

const params = new URLSearchParams(location.search), q = getQuality(params);
const KINDS = { car: 'Car', moto: 'Motorbike', quad: 'Quad', bicycle: 'Bicycle', boat: 'Fishing boat', jet: 'Jet ski' } as const;
type Kind = keyof typeof KINDS;
const ROLE: Record<Kind, number> = { car: 0, moto: 7, quad: 9, bicycle: 8, boat: ROLE_BOAT, jet: ROLE_BOAT };
const state = {
  kind: 'car' as Kind, view: 'eyes' as 'eyes' | 'behind' | 'beside', away: 3, speed: 46, fuel: 0.62, engine: 1, body: 1, door: 0, bonnet: 0, tyre: 0, burnt: false, horn: false, lamps: false, electric: false, toGo: 0,
  design: params.get('design') ?? 'H1', night: params.get('night') === '1', paused: false, tones: params.get('tones') !== '0',
};

const hear = new Set<() => void>();
let version = 0;
const told = (): void => { version++; for (const f of hear) f(); };

// ------------------------------------------------------------------ a game that is only its snapshot
const snap = new Float32Array(SNAP_LEN), held = { held: 0 };
const game = { running: true, view: 'game', snapshot: snap, get eyes() { return state.view === 'eyes'; }, get screens() { return state.view === 'eyes' && state.kind === 'car' ? state.design : null; }, input: held } as unknown as GameMode;
const eye = new THREE.PerspectiveCamera();
function put(): void {
  const o = VEH_OFF, v = state.speed / 3.6, inside = state.view !== 'beside', h = HEALTH_OFF, boat = state.kind === 'boat' || state.kind === 'jet';
  snap[S.mode] = inside ? 2 : 1; snap[S.eyes] = state.view === 'eyes' && inside ? 1 : 0; snap[S.nVeh] = 1;
  snap.fill(0, o, o + 32);
  snap[o] = inside ? 0 : state.away; snap[o + 6] = 1;
  snap[o + V.flags] = (inside ? 4 : 0) | (state.lamps ? 8 : 0); snap[o + V.role] = ROLE[state.kind]; snap[o + V.door] = state.door;
  snap[o + V.gear] = state.kind === 'boat' ? 2 : state.kind === 'jet' ? 1 : 0;
  snap[S.speed] = v; snap[S.focusVx] = v;
  const gear = v < 0.3 ? 1 : Math.min(6, 1 + Math.floor(v / 7)), plain = state.kind === 'bicycle';
  snap[S.redline] = plain ? 0 : 6500; snap[S.rpm] = plain ? 0 : v < 0.3 ? 800 : 1500 + (v / 7 - (gear - 1)) * 3800; snap[S.gear] = gear; snap[S.helm] = 0.06;
  snap[h + HL.body] = state.body; snap[h + HL.engine] = state.engine; snap[h + HL.fuel] = state.fuel; snap[h + HL.tank] = plain ? 0 : state.kind === 'moto' ? 12 : 50; snap[h + HL.burnt] = state.burnt ? 1 : 0; snap[h + HL.wheels] = state.tyre;
  snap[LIDS_OFF] = state.bonnet;
  held.held = state.horn ? BTN.horn : 0;
  setFrozen(state.paused);
}

// ------------------------------------------------------------------ the map's worker's part, done here: the meter and the screens
const glassEl = document.createElement('canvas'), paintEl = document.createElement('canvas');
const near = { meters: 0, meterMs: 0, glasses: 0, glassMs: 0, asks: 0 };
class Near {
  readonly pose = new Float32Array(MM_LEN);
  toGo = 0; onGlass: (b: ImageBitmap) => void = () => {};
  private meter = new Meter(); private ctx: OffscreenCanvasRenderingContext2D | null = null; private mAt = 0; private mHz = 30; private mDirty = true;
  glass: Glass | null = null; private scale = 1; private gHz = 10; private gAt = 0; private gDirty = true; private was = '';
  ask(m: MinimapRequest): void {
    near.asks++;
    if (m.type === 'meterCanvas') { this.ctx = m.canvas.getContext('2d') as OffscreenCanvasRenderingContext2D; void instrumentFont(m.font).then(() => { this.mDirty = this.gDirty = true; }); }
    else if (m.type === 'meter') { this.mHz = m.hz; if (this.ctx && m.w > 0) { this.ctx.canvas.width = m.w; this.ctx.canvas.height = m.h; } this.mDirty = true; }
    else if (m.type === 'glass') { this.glass = m.glass; this.scale = Math.max(m.scale, 2); this.gHz = m.hz; this.gDirty = true; this.gAt = 0; if (m.glass) { const w = Math.round(m.glass.w * this.scale), h = Math.round(m.glass.h * this.scale); if (glassEl.width !== w || glassEl.height !== h) { glassEl.width = w; glassEl.height = h; } } }
    else if (m.type === 'radio') setRadio(m.card);
  }
  frame(t: number): void {
    const p = this.pose;
    if (this.ctx && p[MM.kind] > 0 && !this.glass && t - this.mAt >= 1000 / (this.mHz || 60) - 2) { const t0 = performance.now(); if (this.meter.draw(this.ctx, this.ctx.canvas.width, this.ctx.canvas.height, p, this.mDirty)) { near.meters++; near.meterMs += (performance.now() - t0 - near.meterMs) * 0.1; } this.mAt = t; this.mDirty = false; }
    if (this.glass && t - this.gAt >= 1000 / this.gHz - 2) {
      this.gAt = t;
      const now = [Math.round(Math.abs(p[MM.along]) * 3.6), Math.round(p[MM.revs] * 120), p[MM.gear], Math.floor(p[MM.hour] * 60), Math.round(p[MM.toGo] / 10)].join();
      if (now === this.was && !this.gDirty) return;
      const t0 = performance.now();
      this.was = now; this.gDirty = false;
      drawGlass(glassEl.getContext('2d')!, this.glass, this.scale, p, () => {});
      near.glasses++; near.glassMs += (performance.now() - t0 - near.glassMs) * 0.1;
    }
  }
}
const map = new Near(), instruments = new Instruments(q, map as unknown as Minimap, () => (state.electric ? 'tesla-cybertruck' : null));

/** a design's screens as they are painted on its sheet: read off the card once, as the game's own picture of them */
let card: THREE.WebGLRenderer | null = null;
const painted = new Map<string, HTMLCanvasElement>();
async function paint(id: string): Promise<void> {
  let p = painted.get(id);
  if (!p) {
    const d = DESIGNS[id], [x, y, w, h] = d.sheet.screens, live = d.live!;
    card ??= new THREE.WebGLRenderer({ preserveDrawingBuffer: true });
    const { textures: [t] } = await loadKtx2(card, [`${import.meta.env.BASE_URL}data/v1/npc/cabin-${id}-c.ktx2`], { color: [false], array: true });
    card.setSize(live.w * 2, live.h * 2, false);
    const scene = new THREE.Scene(), mat = new THREE.ShaderMaterial({
      uniforms: { s: { value: t }, a: { value: new THREE.Vector4(x / 2048, y / 2048, w / 2048, h / 2048) } }, glslVersion: THREE.GLSL3, depthTest: false,
      vertexShader: 'out vec2 u; void main() { u = vec2(uv.x, 1.0 - uv.y); gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'precision highp sampler2DArray; uniform sampler2DArray s; uniform vec4 a; in vec2 u; out vec4 o; void main() { o = vec4(textureLod(s, vec3(a.xy + u * a.zw, 0.0), 0.0).rgb, 1.0); }',
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); m.frustumCulled = false; // core: one rectangle over the whole picture, on a page of its own
    scene.add(m); card.render(scene, eye);
    p = document.createElement('canvas'); p.width = live.w * 2; p.height = live.h * 2; p.getContext('2d')!.drawImage(card.domElement, 0, 0);
    painted.set(id, p); t.dispose(); mat.dispose(); m.geometry.dispose();
  }
  if (state.design !== id) return;
  paintEl.width = p.width; paintEl.height = p.height; paintEl.getContext('2d')!.drawImage(p, 0, 0);
}

// ------------------------------------------------------------------ the game's panels, as its kit shows them
let drawn: Drawn | null = null, panel: string | null = null;
const shownTo = new Set<(id: string) => void>();
const kit = {
  onShown: (f: (id: string) => void) => { shownTo.add(f); return () => shownTo.delete(f); }, showing: (id: string) => panel === id,
  show(id: string | null): void {
    drawn?.el.remove(); drawn = null; panel = id;
    const s = id && screenOf(id);
    if (s) { drawn = drawScreen(s, themeNow(), { value: () => undefined, saves: () => [], press: (_, a) => kit.show(a.startsWith('open:') ? a.slice(5) : panel === 'music' ? 'settings' : null) }); document.getElementById('rd-stage')!.append(drawn.el); }
    for (const f of shownTo) f(id ?? '');
  },
};
for (const k of ['volume.music', 'volume.radio', 'radio.on', 'radio.order', 'volume.all']) onSetting(k, () => { drawn?.refresh(); told(); });
const radio = new Radio({ camera: eye, passing: 22, kit: kit as unknown as GameKit, table: state.tones ? tones() : undefined });

// ------------------------------------------------------------------ the page
const set = (o: Partial<typeof state>): void => { Object.assign(state, o); if (o.design) void paint(o.design); document.body.classList.toggle('rd-day', !state.night); put(); told(); };
const use = (): void => { useSyncExternalStore((f) => { hear.add(f); return () => hear.delete(f); }, () => version); };
let passer = 0;
/** a trotro or a taxi going by, 7 m off, at 30 km/h */
const pass = (kind: 'trotro' | 'taxi'): void => { clearInterval(passer); const t0 = performance.now(); passer = window.setInterval(() => { const x = -45 + (performance.now() - t0) / 1000 * 8.3; if (x > 45) { clearInterval(passer); return; } radio.outside(x, 0, -7, kind, 77); }, 200); };

const pct = (v: number): string => `${Math.round(v * 100)} %`;
const items = (): Items => [
  tabs('radio-page', [
    tab('drive', 'Vehicle', [
      group('What it is', [
        select('Vehicle', state.kind, Object.entries(KINDS).map(([value, label]) => ({ value, label })), (v) => set({ kind: v as Kind })),
        select('Dashboard', state.design, Object.values(DESIGNS).filter((d) => d.live).map((d) => ({ value: d.id, label: `${d.id} ${d.name}` })), (v) => set({ design: v })),
        toggle('Runs on a battery', state.electric, (v) => set({ electric: v }), { hint: 'The designs H5, M3 and P2 always do.' }),
      ]),
      group('From where', [
        select('View', state.view, [{ value: 'eyes', label: "Driver's eyes" }, { value: 'behind', label: 'Camera behind' }, { value: 'beside', label: 'Standing beside it' }], (v) => set({ view: v as typeof state.view })),
        slider('How far off (m)', state.away, [1, 30, 0.5], (v) => set({ away: v })),
        slider('A door open', state.door, [0, 1, 0.05], (v) => set({ door: v })),
      ]),
      group('How it goes', [
        slider('Speed (km/h)', state.speed, [0, 160, 1], (v) => set({ speed: v })),
        slider('Fuel or charge', state.fuel, [0, 1, 0.01], (v) => set({ fuel: v })),
        slider('Engine', state.engine, [0, 1, 0.01], (v) => set({ engine: v }), { hint: 'Under 0.6 its lamp is amber, under 0.25 red; at 0 the battery is dead and the radio with it.' }),
        slider('Bonnet open', state.bonnet, [0, 1, 0.05], (v) => set({ bonnet: v })),
        toggle('A flat tyre', state.tyre > 0, (v) => set({ tyre: v ? 1 : 0 })),
        toggle('Burnt out', state.burnt, (v) => set({ burnt: v })),
        toggle('Horn held', state.horn, (v) => set({ horn: v })),
        toggle('Lamps on', state.lamps, (v) => set({ lamps: v })),
      ]),
    ]),
    tab('sound', 'Sound', [
      group('The radio', [
        toggle('Sound', soundOn(), (v) => { setSoundOn(v); told(); }),
        slider('Music', setting('volume.music'), [0, 1, 0.05], (v) => { setSetting('volume.music', v); told(); }),
        slider('Radio', setting('volume.radio'), [0, 1, 0.05], (v) => { setSetting('volume.radio', v); told(); }),
        toggle('Test tones for stations', state.tones, (v) => { const p = new URLSearchParams(location.search); p.set('tones', v ? '1' : '0'); location.search = p.toString(); }, { hint: 'The game has no songs yet. Off, the page is as the game is today.' }),
        buttons(button('Settings', () => kit.show('settings')), button('My music', () => kit.show('music'))),
      ]),
      group('Others', [note('Heard when you stand beside a road, or in your own car with the radio off.', { inline: true }), buttons(button('A trotro passes', () => pass('trotro')), button('A taxi passes', () => pass('taxi')))]),
      group('The game', [toggle('Paused', state.paused, (v) => set({ paused: v })), toggle('Night', state.night, (v) => set({ night: v }))]),
      group('Now', [row('Songs streaming', String(radio.streams)), row('Sound graph', radio.context?.state ?? 'not made'), row('Meter', `${near.meters} drawn, ${near.meterMs.toFixed(2)} ms`), row('Dashboard', `${near.glasses} drawn, ${near.glassMs.toFixed(2)} ms`)]),
    ]),
  ]),
];
const mhz = (f: string): number => Number(f) || 0, LOW = 87, HIGH = 108;
function Dial(): ReactNode {
  use();
  const d = radio.dial, at = radio.station, now = radio.now, on = radio.on && !!at;
  const time = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  return <section className="rd-dial" aria-label="Radio">
    <div className="rd-band">
      {Array.from({ length: 22 }, (_, i) => <i key={i} className={i % 5 === 1 ? 'big' : ''} style={{ left: `${(i / (HIGH - LOW)) * 100}%` }}>{i % 5 === 1 && <b>{LOW + i}</b>}</i>)}
      {d.filter((s) => !s.mine).map((s) => <button key={s.id} type="button" className={`rd-pin ${s === at && on ? 'on' : ''}`} style={{ left: `${((mhz(s.row.freq) - LOW) / (HIGH - LOW)) * 100}%`, '--c': s.row.colour } as React.CSSProperties} onClick={() => { setSetting('radio.on', 1); radio.pick(s.id); told(); }}>{s.row.name}</button>)}
    </div>
    <div className="rd-keys">
      <button type="button" className="btn" title="The station before" onClick={() => { radio.tune(-1); told(); }}><ChevronLeft size={16} /></button>
      <button type="button" className="btn" title="The next station" onClick={() => { radio.tune(1); told(); }}><ChevronRight size={16} /></button>
      <button type="button" className="btn" aria-pressed={radio.on} title={radio.on ? 'Off' : 'On'} onClick={() => { radio.toggle(); told(); }}><Power size={15} /></button>
      <button type="button" className="btn" title="Softer" onClick={() => { radio.volume(-0.1); told(); }}><Volume1 size={16} /></button>
      <button type="button" className="btn" title="Louder" onClick={() => { radio.volume(0.1); told(); }}><Volume2 size={16} /></button>
      <div className="rd-now"><strong>{face.card.name}</strong><span>{[face.card.freq, face.card.song, face.card.artist].filter(Boolean).join(' · ')}{now ? ` · ${time(now.from)}` : ''}</span></div>
      <button type="button" className={`btn rd-mine ${at?.mine && on ? 'on' : ''}`} onClick={() => (d.some((s) => s.mine) ? (setSetting('radio.on', 1), radio.pick('mine'), told()) : kit.show('music'))}><Music size={15} /> My music</button>
    </div>
  </section>;
}
function Stage(): ReactNode {
  use();
  const dash = useRef<HTMLDivElement>(null), road = useRef<HTMLDivElement>(null), g = DESIGNS[state.design]?.live, eyes = state.view === 'eyes' && state.kind === 'car';
  useEffect(() => { dash.current!.append(paintEl, glassEl); road.current!.append(instruments.el); }, []);
  return <main id="rd-stage" className={state.night ? 'night' : ''}>
    <Dial />
    <div className="rd-dash" ref={dash} style={{ aspectRatio: g ? `${g.w} / ${g.h}` : '5 / 1', display: eyes ? '' : 'none' }} aria-label="The dashboard's screens" />
    <div className="rd-road" ref={road} style={{ display: eyes ? 'none' : '' }} />
  </main>;
}
function Side(): ReactNode {
  use();
  return <aside className="clay pg-panel veh-float" aria-label="Car radio">
    <div className="veh-float-head pg-head"><a className="pg-home" href="/playground.html"><ArrowLeft size={13} /> All pages</a><span className="pg-title"><RadioIcon size={14} /> Car radio</span></div>
    <div className="veh-float-body"><Panel body items={items()} /></div>
  </aside>;
}
function Page(): ReactNode { const [ui] = useState(params.get('ui') !== '0'); return <><Stage />{ui && <Side />}</>; }

let last = performance.now(), slow = 0;
const cost = { radio: 0, instruments: 0, n: 0 };
function step(dt: number): void {
  put();
  map.pose[MM.heading] = Math.PI / 2; map.toGo = state.view === 'eyes' ? state.toGo : 0;
  const a = performance.now(); radio.update(game); const b = performance.now(); instruments.update(game, dt, () => (state.night ? 20.4 : 14.33)); const c = performance.now();
  cost.radio += b - a; cost.instruments += c - b; cost.n++;
  map.frame(c);
}
function frame(t: number): void {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (t - last) / 1000); last = t;
  step(dt);
  if (t - slow > 250) { slow = t; told(); }
}
document.body.classList.toggle('rd-day', !state.night);
put();
createRoot(document.getElementById('radio')!).render(<Page />);
void paint(state.design);
requestAnimationFrame(frame);

let ear: AnalyserNode | null = null;
/** how loud what comes out is (rms), and its loudest pitch (Hz): for the check */
function level(): { rms: number; hz: number } {
  const c = radio.context; if (!c) return { rms: 0, hz: 0 };
  if (!ear) { ear = c.createAnalyser(); ear.fftSize = 8192; (radio as unknown as { pan: AudioNode }).pan.connect(ear); }
  const t = new Float32Array(ear.fftSize), f = new Float32Array(ear.frequencyBinCount); ear.getFloatTimeDomainData(t); ear.getFloatFrequencyData(f);
  let s = 0, m = 0; for (const v of t) s += v * v; for (let i = 1; i < f.length; i++) if (f[i] > f[m]) m = i;
  return { rms: Math.sqrt(s / t.length), hz: (m * c.sampleRate) / ear.fftSize };
}
Object.assign(window, { __radio: { radio, library, state, set, kit, face, near, cost, map, instruments, pass, level, tone, ready: () => painted.has(state.design), setSetting, setting } });
