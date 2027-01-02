// The game worker's kit: what a saved game holds and putting it back, starting at a place, the physics' shapes to look
// at, the areas that notice who comes in, what stands between the ear and a sound, a graph watched as it runs. The page's
// half is src/game/kit/index.ts, what they say to each other src/game/kit/protocol.ts.
//
// Cost (perf-gate): a tick with nothing of it on is a handful of comparisons. Areas: a look ten times a second (Rust,
// areas.rs), none without areas. Shapes: only while shown (the editor, the command line), 15 times a second. Hearing:
// `rays` rays a tick (Quality.hearing), none at 0. A graph watched: only in the editor's build. No allocation a step.
import { Areas, Hearing, get_tune, tune_info, type Game } from '../wasm/phys/accra_phys.js';
import { CHR_CAP, CHR_OFF, CHR_REC, H, HELD_OFF, IN, S, V, VEH_CAP, VEH_OFF, VEH_REC, type GameResponse } from '../game/shared';
import { setTables } from '../game/kit/tables';
import type { KitRequest, Place, SavedVehicle, SaveState, WatchWord } from '../game/kit/protocol';
import { V3, type Ctx, type Graphs } from '../game/graph/runtime';
import type { Value } from '../game/graph/types';

/** an answer of the areas' look (wasm/accra-phys areas.rs SAY) */
const SAY = 5;
/** what the audio thread is told of the hearing: how shut in the ear is, how big the room (m) */
export interface Room { shut: number; size: number }

const short = (v: unknown): string => (v instanceof V3 ? `${v.x.toFixed(1)}, ${v.y.toFixed(1)}, ${v.z.toFixed(1)}`
  : typeof v === 'number' ? (Number.isInteger(v) ? String(v) : v.toFixed(Math.abs(v) < 10 ? 3 : 1)) : Array.isArray(v) ? v.map((x) => (x as number).toFixed(1)).join(', ') : String(v));

/** the player on the way somewhere (the full-screen map's "Take me there"): what they drive (-1: on foot), and where it or they stood: x, y, z, heading. `back`: there again, as
 *  there was nowhere to stand where they wanted to go */
interface Trip { id: number; named: boolean; slot: number; was: [number, number, number, number]; back?: boolean }

export class Kit {
  private readonly areas = new Areas();
  private areaNames: string[] = [];
  private areaT = 0;
  private shapes: { reach: number; kinds: number; cap: number } | null = null;
  private shapeT = 0;
  readonly hearing = new Hearing();
  readonly room: Room = { shut: 0, size: 24 };
  rays = 0;
  private toldShut = 0;
  /** a place or a saved game going in: the player held there until its ground is */
  private going: { at: Place; state: SaveState | null; t: number; put: number; trip?: Trip } | null = null;
  /** and then in at the wheel, once they are on their feet */
  private enter: { slot: number; tries: number } | null = null;
  private readonly p = new V3();

  constructor(private readonly g: Game, private readonly ctx: Ctx, private readonly graphs: Graphs, private readonly models: readonly string[],
    private readonly post: (m: GameResponse, t?: Transferable[]) => void, private readonly ready: () => boolean,
    /** the graphs' start has run: it puts the player somewhere, so a place asked for comes after it */
    private readonly started: () => boolean,
    /** nothing solid is wanted round the player: they are off the city's ground, out at sea or past its edge */
    private readonly bare: () => boolean) {}

  /** what the page's scripts wait for; null: nothing, and nothing is told */
  private scripts: { events: Set<string>; areas: boolean } | null = null;
  happened(name: string, c: Float32Array, o: number): void { if (this.scripts?.events.has(name)) this.post({ type: 'kit', op: 'happened', event: name, a: Array.from(c.subarray(o + 1, o + 8)) }); }

  take(m: KitRequest, out: Float32Array | null): void {
    const g = this.g;
    switch (m.op) {
      case 'save': this.post({ type: 'kit', op: 'saved', id: m.id, state: this.save(out) }); break;
      case 'load': {
        this.calledOff();
        const p = m.state.player;
        // (its own vehicles in place of what is here)
        g.exit_vehicle(true);
        for (let s = 0; s < VEH_CAP; s++) if (g.vehicle_valid(s)) g.vehicle_remove(s);
        this.going = { at: p ?? { x: out?.[S.focusX] ?? 0, y: null, z: out?.[S.focusZ] ?? 0, heading: 0 }, state: m.state, t: 0, put: -1 };
        break;
      }
      case 'place': this.calledOff(); this.going = { at: m.at, state: null, t: 0, put: -1 }; break;
      case 'trip': {
        this.calledOff();
        const slot = g.possessed(), was: Trip['was'] = [0, 0, 0, 0];
        if (g.vehicle_pos(slot)) { was[0] = g.scratch(0); was[1] = g.scratch(1); was[2] = g.scratch(2); g.vehicle_motion(slot); was[3] = Math.PI / 2 - g.scratch(4); }
        else { this.ctx.playerPosition(this.p); was[0] = this.p.x; was[1] = this.p.y; was[2] = this.p.z; was[3] = m.at.heading; }
        this.going = { at: { ...m.at, y: null }, state: null, t: 0, put: -1, trip: { id: m.id, named: m.named, slot, was } };
        break;
      }
      case 'shapes': this.shapes = m.on ? { reach: m.reach, kinds: m.kinds, cap: m.cap } : null; this.shapeT = 1; break;
      case 'areas': this.areaNames = m.names; this.areas.set(m.data); break;
      case 'cameras': g.camera_areas(m.areas, m.views); break;
      case 'tables': setTables(m.tables); break;
      case 'animal': this.graphs.fire(m.inside ? 'areaEntered' : 'areaLeft', m.name, -1, -1, 0, m.animal); if (__EDITOR__ || this.scripts?.areas) this.post({ type: 'kit', op: 'area', name: m.name, inside: m.inside, player: false, person: -1, vehicle: -1, animal: m.animal, kind: m.kind }); break;
      case 'listen': this.scripts = m.events.length || m.areas ? { events: new Set(m.events), areas: m.areas } : null; break;
      case 'button': this.graphs.fire('button', `${m.screen}:${m.button}`); break;
      case 'says': this.ctx.heard(m.text, m.row); this.graphs.fire('panelSays', `${m.screen}:${m.message}`, m.number); break;
      case 'asks': this.ctx.heard(m.text, m.row); if (this.graphs.has('panelAsks', `${m.screen}:${m.message}`)) this.graphs.fire('panelAsks', `${m.screen}:${m.message}`, m.number, m.id); else this.post({ type: 'kit', op: 'answer', id: m.id, yes: false, words: '' }); break;
      case 'vars': this.post({ type: 'kit', op: 'vars', id: m.id, vars: this.vars(false) }); break;
      case 'setVar': this.set(m.graph, m.name, m.value); break;
      case 'tunes': {
        const values: Record<string, number> = {};
        (JSON.parse(tune_info()) as { key: string }[]).forEach((d, k) => { values[d.key] = get_tune(k); });
        this.post({ type: 'kit', op: 'tunes', id: m.id, values });
        break;
      }
      case 'watch': this.watch(m.graph, m.stops, m.gate); break;
      case 'spawn': {
        const k = this.models.indexOf(m.model), y = m.at.y ?? g.ground(m.at.x, m.at.z);
        this.post({ type: 'kit', op: 'spawned', id: m.id, ok: k >= 0 && Number.isFinite(y) && g.vehicle_spawn(k, m.at.x, y, m.at.z, m.at.heading) >= 0 });
        break;
      }
      case 'hear': this.rays = m.rays; if (!m.rays) this.room.shut = 0; break;
    }
  }

  // ---- the graphs' variables
  private vars(saved: boolean): Record<string, Record<string, Value>> {
    const o: Record<string, Record<string, Value>> = {};
    for (const m of this.graphs.modules) {
      if (!m.vars) continue;
      const v: Record<string, Value> = {};
      for (const [name, a] of Object.entries(m.vars)) if (!saved || a.save) v[name] = a.get();
      if (Object.keys(v).length) o[m.id] = v;
    }
    return o;
  }
  private set(graph: string, name: string, value: Value): boolean {
    const v = this.graphs.modules.find((m) => m.id === graph)?.vars?.[name];
    // (one that is of another type now is left as the graph starts it)
    if (!v || typeof v.get() !== typeof value || Array.isArray(v.get()) !== Array.isArray(value)) return false;
    v.set(value);
    return true;
  }

  // ---- saved games
  private save(out: Float32Array | null): SaveState {
    const g = this.g, vehicles: SavedVehicle[] = [], me = g.player_char(), mine = g.possessed();
    let inside = -1;
    for (let i = 0; out && i < out[S.nVeh]; i++) {
      const o = VEH_OFF + i * VEH_REC, slot = out[o + V.slot], model = this.models[out[o + V.model]];
      if (!model || !g.vehicle_pos(slot)) continue;
      const x = g.scratch(0), y = g.scratch(1), z = g.scratch(2);
      g.vehicle_motion(slot);
      if (slot === mine) inside = vehicles.length;
      vehicles.push({ model, x, y, z, heading: Math.PI / 2 - g.scratch(4), lights: g.vehicle_lights(slot), cond: Array.from(g.vehicle_condition(slot), (x) => +x.toFixed(4)) });
    }
    let player: SaveState['player'] = null;
    if (me >= 0) {
      this.ctx.playerPosition(this.p);
      const at = inside >= 0 ? vehicles[inside] : null, { x, y, z } = at ?? this.p;
      let heading = at?.heading ?? 0;
      // (their record's turn is about up from south: three.js's)
      if (!at && out) for (let i = 0; i < out[S.nChr]; i++) { const o = CHR_OFF + i * CHR_REC; if (out[o + 8] === out[S.player]) heading = Math.PI - out[o + 3]; }
      g.stamina();
      player = { x, y, z, heading, in: inside, held: out ? [out[HELD_OFF + H.item], out[HELD_OFF + H.mode], out[HELD_OFF + H.which]] : [0, 0, 0], body: [g.scratch(0), g.scratch(1), g.scratch(2), g.scratch(3)] };
    }
    return { time: this.ctx.time, player, vehicles, vars: this.vars(true) };
  }

  /** the player held at the place until its ground is in, then what the saved game has put round them */
  private go(dt: number): void {
    const go = this.going!, g = this.g, at = go.at;
    go.t += dt;
    // (the ground there is asked for a quarter of a second after they are; ready() until then speaks of the place before)
    const there = go.t > 0.6 && (this.ready() || this.bare()), h = g.ground(at.x, at.z);
    if (!there && go.t < 60) {
      if (go.t - go.put > 0.2 || go.put < 0) {
        go.put = go.t; const y = at.y ?? (Number.isFinite(h) ? h : 30);
        // (at the wheel: it and they in it. What floats stays where it is)
        if (!go.trip || !g.vehicle_put(go.trip.slot, at.x, y, at.z, at.heading)) { if (go.trip) go.trip.slot = -1; g.player_spawn(at.x, y, at.z, at.heading); }
      }
      return;
    }
    this.going = null;
    if (go.trip) { this.arrive(go.trip, at); return; }
    // (a floor higher than the ground is kept; under the ground, or none given: on it)
    // (a floor under a roof, where one is asked for: the ground there is the roof. As far down as a storey for a game saved in a lift; else within a metre: a
    // click on a building's wall is not a place inside it)
    const f = at.y !== null && Number.isFinite(h) && at.y < h ? g.floor_under(at.x, at.y, at.z, go.state ? 7 : 1) : NaN;
    const y = Number.isFinite(f) ? f : at.y === null || (Number.isFinite(h) && at.y < h) ? (Number.isFinite(h) ? h : 2) : at.y;
    g.player_spawn(at.x, y + 0.02, at.z, at.heading);
    const s = go.state, missing: string[] = [];
    if (s) {
      const slots = s.vehicles.map((v) => {
        const k = this.models.indexOf(v.model), slot = k < 0 ? -1 : g.vehicle_spawn(k, v.x, v.y, v.z, v.heading);
        if (slot < 0) missing.push(`a ${v.model}`); else { if (v.lights) g.set_vehicle_lights(slot, true); if (v.cond) g.set_vehicle_condition(slot, Float32Array.from(v.cond)); }
        return slot;
      });
      const p = s.player;
      if (p) {
        g.stamina_set(...p.body);
        if (p.held[0]) g.hands_take(...p.held);
        if (p.in >= 0 && slots[p.in] >= 0) this.enter = { slot: slots[p.in], tries: 600 };
      }
      for (const [graph, vs] of Object.entries(s.vars)) for (const [name, v] of Object.entries(vs)) if (!this.set(graph, name, v)) missing.push(`${graph}'s "${name}"`);
      this.graphs.fire('loaded');
    }
    this.post({ type: 'kit', op: 'loaded', missing });
  }

  /** a trip's end, its ground in: the vehicle on the road by the place, or the player on foot where there is room (wasm/accra-phys arrive.rs) */
  private arrive(trip: Trip, at: Place): void {
    const g = this.g, { slot, was } = trip, s = (k: number): number => g.scratch(k); let by: 'foot' | 'vehicle' = 'foot';
    if (trip.back) { if (slot < 0 || !g.vehicle_put(slot, ...was)) g.player_spawn(...was); this.post({ type: 'kit', op: 'arrived', id: trip.id, by: null }); return; }
    if (slot >= 0 && g.vehicle_valid(slot)) {
      if (g.arrive(at.x, at.z, at.heading, trip.named, true)) { by = 'vehicle'; g.vehicle_put(slot, s(0), s(1) + 0.05, s(2), s(3)); }
    }
    if (by === 'foot') {
      // (past the edge of the city's ground: back to where they were)
      if (!g.arrive(at.x, at.z, at.heading, trip.named, false)) { this.going = { at: { x: was[0], y: was[1], z: was[2], heading: was[3] }, state: null, t: 0, put: -1, trip: { ...trip, back: true } }; return; }
      const x = s(0), y = s(1), z = s(2), h = s(3);
      // (no road there for what they drive, the sea or the bush: it is left where it was, and they go on foot)
      if (slot >= 0) g.vehicle_put(slot, ...was);
      g.player_spawn(x, y + 0.02, z, h);
    }
    this.post({ type: 'kit', op: 'arrived', id: trip.id, by });
  }
  /** one taken somewhere else before they were there */
  private calledOff(): void { const t = this.going?.trip; if (t) this.post({ type: 'kit', op: 'arrived', id: t.id, by: null }); }

  // ---- a graph watched as it runs
  private word: WatchWord | null = null;
  private wordT = 0;
  private stops = new Set<string>();
  private gate: Int32Array | null = null;
  private stepping = false;
  private watch(graph: string | null, stops: string[], gate: SharedArrayBuffer | null): void {
    this.gate = gate ? new Int32Array(gate) : null;
    this.stops = new Set(stops);
    this.stepping = false;
    this.word = graph ? { graph, hits: {}, values: {}, vars: {}, stopped: null } : null;
    this.ctx.watcher = graph ? {
      at: (g, node) => {
        const w = this.word;
        if (!w || g !== w.graph) return;
        w.hits[node] = (w.hits[node] ?? 0) + 1;
        if (!this.gate || (!this.stepping && !this.stops.has(node))) return;
        // held at this node until the page lets it on: the whole game's worker stands still, as it must for the values to
        // be those the node is about to use
        w.stopped = node;
        Atomics.store(this.gate, 0, 1);
        this.say();
        Atomics.wait(this.gate, 0, 1);
        this.stepping = Atomics.load(this.gate, 0) === 2;
        w.stopped = null;
      },
      see: (g, pin, v) => { if (this.word && g === this.word.graph) this.word.values[pin] = short(v); },
    } : null;
  }
  private say(): void {
    const w = this.word!;
    for (const [name, a] of Object.entries(this.graphs.modules.find((m) => m.id === w.graph)?.vars ?? {})) w.vars[name] = short(a.get());
    this.post({ type: 'kit', op: 'watch', word: { ...w } });
    w.hits = {};
    w.values = {};
  }

  /** after a tick's steps (`dt` s of the game): what was written out, the input */
  tick(dt: number, inp: Float32Array, memory: WebAssembly.Memory): void {
    const g = this.g;
    if (this.going) { if (this.started()) this.go(dt); }
    else if (this.enter && (g.enter_vehicle(this.enter.slot, true) || --this.enter.tries <= 0)) this.enter = null;
    this.areaT += dt;
    if (this.areaNames.length && this.areaT >= 0.1) {
      this.areaT = 0;
      const n = this.areas.look(g);
      if (n) {
        const a = new Float32Array(memory.buffer, this.areas.said_ptr(), n * SAY).slice();
        for (let k = 0; k < n; k++) {
          const o = k * SAY, name = this.areaNames[a[o]], inside = a[o + 1] === 1;
          this.graphs.fire(inside ? 'areaEntered' : 'areaLeft', name, a[o + 3], a[o + 2], a[o + 4], -1);
          if (__EDITOR__ || this.scripts?.areas) this.post({ type: 'kit', op: 'area', name, inside, player: a[o + 4] === 1, person: a[o + 3], vehicle: a[o + 2] });
        }
      }
    }
    if (this.rays) {
      const x = inp[IN.camX], y = inp[IN.camY], z = inp[IN.camZ];
      // (six a second would do for a room; all of them each tick at the most)
      for (let k = 0; k < Math.min(4, this.rays); k++) this.hearing.listen(g, x, y, z);
      const to = this.hearing.shut(), k = Math.min(1, dt * 3);
      this.room.shut += (to - this.room.shut) * k;
      this.room.size += (this.hearing.size() - this.room.size) * k;
      if (Math.abs(this.room.shut - this.toldShut) > 0.06) { this.toldShut = this.room.shut; this.post({ type: 'kit', op: 'room', shut: this.toldShut }); }
    }
    if (this.word) { this.wordT += dt; if (this.wordT > 0.1) { this.wordT = 0; this.say(); } }
    const s = this.shapes;
    if (s) {
      this.shapeT += dt;
      if (this.shapeT >= 1 / 15) { this.shapeT = 0; this.look(s, inp); }
    }
  }
  /** the shapes round the player, or round what the free camera looks at */
  look(s = this.shapes, inp?: Float32Array): void {
    if (!s) return;
    const g = this.g, me = g.player_char(), p = this.p;
    if (me >= 0 && me < CHR_CAP) this.ctx.playerPosition(p);
    if (g.possessed() >= 0 && g.vehicle_pos(g.possessed())) p.set(g.scratch(0), g.scratch(1), g.scratch(2));
    else if (me < 0) { if (g.camera_hit()) p.set(g.scratch(0), g.scratch(1), g.scratch(2)); else if (inp) p.set(inp[IN.camX], inp[IN.camY], inp[IN.camZ]); }
    const t0 = performance.now();
    const v = g.shape_lines(p.x, p.y, p.z, s.reach, s.kinds, s.cap);
    this.post({ type: 'kit', op: 'shapes', at: [p.x, p.y, p.z], v, ms: performance.now() - t0 }, [v.buffer as ArrayBuffer]);
  }
}
