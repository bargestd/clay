// The game worker's playground (Kobina, 26 Oct 2026: "let's build playgrounds for testing the human to human rage and
// crash impacts. with toggle values setters and slider to control every physics variable that matters"): the scenes
// the editor's Playground window (src/editor/ui/Playground.tsx) sets up, through the physics (wasm/accra-phys
// playground.rs, tune.rs) and the graphs' context (src/game/graph/runtime.ts), and what it reads back.
//
// A scene stands where the camera looks (on the ground, at least 5 m from the player; else 8 m ahead of the player),
// laid along the camera's way: what comes, comes from the left of the view and crosses it, so the default view sees it
// side on. (The pages that stage scenes park the player far off, out of the way and out of view: subjects.ts.)
//   crowd       people of the street's looks in an arc in front of the player, facing them
//   gesture     someone of the game's (or all) plays a gesture, at the player or not
//   bump        someone bumped as if the player had walked into them (the graphs answer: road.rage)
//   nearMiss    a car passing someone at a speed, a gap off its side
//   playerRage  the player's own rage (Q)
//   stroll      someone walking (a way, a pace)
//   crashPerson a car (model, speed, from the front, side or back, off-centre) into someone standing, walking at it
//               or across its way
//   crashOkada  a car into an okada crossing with its rider on it
//   crashCar    a car into another, standing or crossing, at an angle (90 a T-bone, 180 head on, 0 from behind)
//   crashWall   a car into a wall
//   shove       someone pushed at the chest (N s)
//   drop        someone dropped from a height, limp
//   player      the player on foot at a point, facing a way (a page's start: src/playground/subjects.ts)
//   drive       a car of a model at a point (or where the player stands), the player at its wheel; the one they
//               drove before taken away
//   leave       the player out of what they drive
//   style       how someone walks: the moves kit's old people (src/game/moves.ts)
//   moves       someone made to crouch, stand, squat, jump or go over what is ahead, dive
//   show        a clip of the moves kit shown where someone stands (the page's browser of them)
//   old         old people walking across, one of each way of walking
//   ladder      a ladder to climb, where the page says (its test ground's)
//   stamina     the player's energy, deep tiredness, sweat and their top's wetness set (the tiring page's buttons)
//   clear       everything of the game's gone but the player
// A test's car is launched at its speed and held to it and its way by an autopilot until its first hard contact,
// then brakes (or, asked, rolls on).
//
// While watched, what the player drives is timed after every tick (its speed and where it is: two calls): its top speed,
// 0 to 100 km/h from a standstill, and each run down to a stop (from what speed, in how far and how long), for the
// driving page's read-out.
//
// Cost: nothing unless the window asks; its status (ten times a second while watched) reads each person and vehicle
// once (24 calls) and posts a small object.
import { get_tune, tune_info, type Game } from '../wasm/phys/accra_phys.js';
import { V3, type Ctx } from '../game/graph/runtime';
import { GESTURES } from '../game/graph/nodes';
import type { PgDoing, PgDrive, PgEvent, PgPerson, PgResponse, PgStamina, PgStatus, PgVehicle, SceneArgs, SceneName, TuneDef } from '../game/pgProtocol';

const CHR_CAP = 8, VEH_CAP = 16;
/** the skeletons of children and teenagers (people.json; wasm/accra-phys hands.rs `young`): not staged in a test */
const YOUNG = new Set([3, 4, 8, 9]);

/** the log of what happened, kept to its last this many */
const LOG = 24;
const KMH = 1 / 3.6;

export class Playground {
  private readonly log: PgEvent[] = [];
  private readonly a = new V3();
  private readonly b = new V3();
  private readonly n = new V3();
  watching = false;
  /** slow motion (a share of real time) and pause, as the worker's clock runs them */
  scale = 1;
  paused = false;

  constructor(private readonly g: Game, private readonly ctx: Ctx, private readonly post: (m: PgResponse) => void,
    private readonly clips: ReadonlyMap<string, number>, private readonly skels: () => Uint8Array | undefined, private readonly kit = false,
    private readonly men: () => Uint8Array | undefined = () => undefined) {}

  info(): void {
    const defs = JSON.parse(tune_info()) as TuneDef[];
    this.post({ type: 'pgInfo', defs, values: defs.map((_, k) => get_tune(k)), gestures: [...GESTURES] });
  }

  /** an event from the physics, for the log (worker events(): the graphs get it too) */
  event(name: string, c: Float32Array, o: number): void {
    if (!this.watching || !name) return;
    this.log.push({ t: this.ctx.time, name, a: Array.from(c.subarray(o + 1, o + 8), (v) => Math.round(v * 100) / 100) });
    if (this.log.length > LOG) this.log.shift();
  }

  status(): void {
    const g = this.g, me = g.player_char(), mine = g.possessed();
    const people: PgPerson[] = [], vehicles: PgVehicle[] = [];
    for (let k = 0; k < CHR_CAP; k++) {
      const mode = g.char_info(k);
      if (mode < 0) continue;
      const clip = g.scratch(6);
      let gesture = '';
      if (clip >= 0) for (const [name, i] of this.clips) if (i === clip) { gesture = name; break; }
      // (the moves kit's, where the page has it: two calls more)
      let doing: PgDoing | undefined;
      const at = { x: g.scratch(0), y: g.scratch(1), z: g.scratch(2), hips: g.scratch(3), speed: g.scratch(4), secs: g.scratch(5), by: g.scratch(7) };
      if (this.kit) {
        const state = g.char_doing(k), n = (i: number) => g.scratch(i);
        doing = { state, clip: n(0), frame: n(1), style: n(2), found: [3, 4, 5, 6].map(n), wrists: [7, 8, 9, 10, 11, 12].map(n) };
      }
      people.push({ slot: k, player: k === me, mode, ...at, gesture, doing });
    }
    for (let s = 0; s < VEH_CAP; s++) {
      if (!g.vehicle_valid(s) || !g.vehicle_pos(s)) continue;
      const x = g.scratch(0), y = g.scratch(1), z = g.scratch(2);
      vehicles.push({ slot: s, player: s === mine, bike: g.vehicle_is_bike(s), speed: g.vehicle_speed(s), x, y, z, upset: g.vehicle_upset(s) });
    }
    const d = this.drive;
    const drive: PgDrive | undefined = mine >= 0 && d.slot === mine ? { slot: mine, speed: d.speed, top: d.top, zeroTo100: d.zeroTo100, stop: d.stop } : undefined;
    // (the player's energy and sweat: one call, read last so the scratch is its own)
    let stamina: PgStamina | undefined;
    if (me >= 0) {
      g.stamina();
      stamina = { energy: g.scratch(0), tired: g.scratch(1), sweat: g.scratch(2), wet: g.scratch(3), can: g.scratch(4), pace: g.scratch(5), jogged: g.scratch(6), ran: g.scratch(7) };
    }
    const s: PgStatus = { time: this.ctx.time, scale: this.scale, paused: this.paused, people, vehicles, log: this.log.slice(), drive, stamina };
    this.post({ type: 'pgStatus', s });
  }

  // ---- the scene's place
  /** where the scene stands (`a`) and its way along the ground (`b`, unit): where the camera looks, along its view */
  private place(): boolean {
    const c = this.ctx, a = this.a, b = this.b;
    c.cameraForward(b);
    b.set(b.x, 0, b.z);
    const l = Math.hypot(b.x, b.z);
    if (l < 1e-3) b.set(0, 0, -1); else b.set(b.x / l, 0, b.z / l);
    c.playerPosition(this.n);
    const me = this.n;
    // (the game's camera looks at the player: a scene there would run into them; it stands 8 m on instead)
    const traced = c.cameraTrace(a, new V3());
    const d = Math.hypot(a.x - me.x, a.z - me.z);
    if (traced && d > 5) return true;
    if (me.x === 0 && me.z === 0) return traced;
    a.set(me.x + b.x * 8, me.y, me.z + b.z * 8);
    return true;
  }
  /** the ground's height under (x, z), else `y` */
  private ground(x: number, z: number, y: number): number {
    const h = this.g.ground(x, z);
    return Number.isFinite(h) ? h : y;
  }
  /** radians clockwise from north of a way along the ground */
  private static heading(x: number, z: number): number { return Math.atan2(x, -z); }

  /** someone of the game's (a grown person's street look at random) standing at (x, z) on the ground, `lift` metres over it */
  private person(x: number, z: number, y: number, heading: number, lift = 0): number {
    const sk = this.skels(), of = sk ? [...sk.keys()].filter((v) => !YOUNG.has(sk[v])) : [];
    const variant = of.length ? of[Math.floor(Math.random() * of.length)] : 0;
    return this.g.char_spawn(variant, sk?.[variant] ?? 0, x, this.ground(x, z, y) + lift, z, heading);
  }

  /** pushes waiting for their people's first steps (a scene's shove, a drop gone limp) */
  private readonly pending: { slot: number; steps: number; ix: number; iy: number; iz: number; limp?: boolean }[] = [];
  /** what the player drives, timed: its top speed, 0 to 100 km/h, the last run down to a stop (m/s, m, s) */
  private readonly drive = { slot: -1, speed: 0, top: 0, zeroTo100: NaN, from0: NaN, peak: 0, peakT: 0, run: 0, x: 0, z: 0, stop: null as PgDrive['stop'] };
  /** the player put at the wheel of a test's car once they can be (just made, they are not on their feet yet); `kmh`:
   *  then the car set going at that speed and held to it until it hits something (a crash driven by the player's car) */
  private enter: { slot: number; tries: number; walk?: boolean; kmh?: number } | null = null;

  private timeDrive(): void {
    const g = this.g, d = this.drive, s = g.possessed(), t = this.ctx.time;
    if (s < 0 || !g.vehicle_pos(s)) { d.slot = -1; return; }
    const x = g.scratch(0), z = g.scratch(2), v = Math.abs(g.vehicle_speed(s));
    if (s !== d.slot) Object.assign(d, { slot: s, top: 0, zeroTo100: NaN, from0: NaN, peak: 0, peakT: t, run: 0, x, z, stop: null });
    d.run += Math.hypot(x - d.x, z - d.z);
    d.x = x; d.z = z; d.speed = v;
    d.top = Math.max(d.top, v);
    // (0 to 100: timed from the last standstill)
    if (v < 0.3) d.from0 = t;
    else if (v >= 100 * KMH && Number.isFinite(d.from0)) { d.zeroTo100 = t - d.from0; d.from0 = NaN; }
    // (a run down to a stop: from its fastest since it last picked up speed, the way it went from there)
    if (v >= d.peak) { d.peak = v; d.peakT = t; d.run = 0; }
    else if (v < 0.3 && d.peak > 5) { d.stop = { from: d.peak, dist: d.run, secs: t - d.peakT }; d.peak = 0; }
  }

  /** after each tick's steps */
  tick(steps: number): void {
    if (this.watching) this.timeDrive();
    if (this.enter) {
      const e = this.enter;
      const inside = this.g.enter_vehicle(e.slot, !e.walk);
      if (inside && e.kmh) this.g.pg_launch(e.slot, e.kmh * KMH, true, true);
      if (inside || --e.tries <= 0) this.enter = null;
    }
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const p = this.pending[i];
      p.steps -= steps;
      if (p.steps > 0) continue;
      if (this.g.char_valid(p.slot)) {
        this.g.char_knock(p.slot, p.ix, p.iy, p.iz, 0, 0, 0);
        // (limp: falling from the start, no balance to stand it out)
        if (p.limp) this.g.char_fall(p.slot);
      }
      this.pending.splice(i, 1);
    }
  }

  /** a test's car of `model` at (x, z) facing `heading`, launched at `kmh` (held until its hit) */
  private car(model: string, x: number, z: number, y: number, heading: number, kmh: number, args: SceneArgs): number {
    const s = this.ctx.spawnVehicle(model, new V3(x, this.ground(x, z, y), z), heading);
    if (s < 0) return s;
    if (kmh > 0) this.g.pg_launch(s, kmh * KMH, args.hold !== false, args.brakeAfter !== false);
    return s;
  }

  /** the car the player drives (a test's) taken away, the player on foot where it was */
  private dropCar(): void {
    const s = this.g.possessed();
    if (s < 0) return;
    this.g.exit_vehicle(true);
    this.g.vehicle_remove(s);
  }

  /** a car of `model` at (x, z) facing `heading` (rad), the player at its wheel (and it going at `kmh`, held to it until
   *  it hits something): false when it could not be made */
  private atWheel(model: string, x: number, z: number, heading: number, kmh = 0): boolean {
    this.dropCar();
    const y = this.ground(x, z, 0);
    const s = this.ctx.spawnVehicle(model, new V3(x, y, z), heading);
    if (s < 0) return false;
    // (the player beside its driver's door first, on its left: getting in seats them where they stand)
    const lx = x - Math.cos(heading) * 1.8, lz = z - Math.sin(heading) * 1.8;
    this.g.player_spawn(lx, this.ground(lx, lz, y), lz, heading);
    this.enter = { slot: s, tries: 240, kmh };
    return true;
  }

  private people(): number[] {
    const out: number[] = [], me = this.g.player_char();
    for (let k = 0; k < CHR_CAP; k++) if (k !== me && this.g.char_valid(k)) out.push(k);
    return out;
  }

  /** person `who` (-1 the nearest to the player that is not them, -2 everyone, -3 the player) */
  private who(w: number): number[] {
    if (w === -3) return this.g.player_char() >= 0 ? [this.g.player_char()] : [];
    const all = this.people();
    if (w === -2) return all;
    if (w >= 0) return all.includes(w) ? [w] : [];
    const me = this.g.player_char();
    if (!this.g.char_pos(me)) return all.slice(0, 1);
    const px = this.g.scratch(0), pz = this.g.scratch(2);
    let best = -1, bd = Infinity;
    for (const k of all) {
      if (!this.g.char_pos(k)) continue;
      const d = Math.hypot(this.g.scratch(0) - px, this.g.scratch(2) - pz);
      if (d < bd) { bd = d; best = k; }
    }
    return best >= 0 ? [best] : [];
  }

  scene(name: SceneName, args: SceneArgs): void {
    const num = (k: string, d: number) => (typeof args[k] === 'number' ? (args[k] as number) : d);
    const str = (k: string, d: string) => (typeof args[k] === 'string' ? (args[k] as string) : d);
    const done = (ok: boolean, note: string) => this.post({ type: 'pgScene', name, ok, note, at: [this.a.x, this.a.y, this.a.z], way: [this.b.x, this.b.z] });
    const g = this.g, c = this.ctx;
    if (name === 'clear') { g.pg_clear(true); done(true, 'cleared'); return; }
    if (name === 'stamina') {
      g.stamina_set(num('energy', -1), num('tired', -1), num('sweat', -1), num('wet', -1));
      done(true, str('note', 'set'));
      return;
    }
    if (name === 'ladder') {
      g.pg_ladder(num('x', 0), num('y', 0), num('z', 0), (num('heading', 0) * Math.PI) / 180, (num('lean', 0) * Math.PI) / 180, num('h', 3));
      done(true, 'a ladder');
      return;
    }
    if (name === 'style' || name === 'moves' || name === 'show') {
      const ks = this.who(num('who', -3));
      let n = 0;
      for (const k of ks) {
        if (name === 'style' ? g.char_style(k, num('style', 0)) : name === 'moves' ? g.char_do(k, num('what', 0)) : g.char_show(k, num('id', -1), num('frame', 0), num('rate', 1))) n++;
      }
      done(n > 0, n ? str('note', `${n} of them`) : 'nobody there');
      return;
    }
    if (name === 'leave') { done(g.exit_vehicle(false), 'out: braking, the door, a step out'); return; }
    if (name === 'player' || (name === 'drive' && typeof args.x === 'number')) {
      // (at a point the page names: x, z three.js, heading degrees clockwise from north)
      const x = num('x', 0), z = num('z', 0), h = (num('heading', 0) * Math.PI) / 180;
      this.a.set(x, 0, z);
      this.b.set(Math.sin(h), 0, -Math.cos(h));
      if (name === 'player') {
        this.dropCar();
        // (`y`: on something over the ground, a jetty of the shore page's)
        const p = g.player_spawn(x, num('y', this.ground(x, z, 0)), z, h);
        done(p >= 0, p >= 0 ? 'on foot' : 'no people slot');
        return;
      }
      done(this.atWheel(str('model', 'sedan'), x, z, h, num('kmh', 0)), str('model', 'sedan'));
      return;
    }
    if (name === 'drive') {
      // (where the player stands, the way the camera looks)
      const me = g.player_char();
      if (me < 0 || !g.char_pos(me)) { done(false, 'no player'); return; }
      const x = g.scratch(0), z = g.scratch(2);
      c.cameraForward(this.b);
      const h = Playground.heading(this.b.x, this.b.z);
      this.a.set(x, 0, z);
      done(this.atWheel(str('model', 'sedan'), x, z, h), str('model', 'sedan'));
      return;
    }
    if (name === 'playerRage') { this.press?.(8192); done(true, 'Q'); return; }
    if (!this.place()) { done(false, 'no player and nothing where the camera looks'); return; }
    const a = this.a, b = this.b;
    // (the scene's right: what comes from the left crosses the view)
    const rx = -b.z, rz = b.x;
    // (people among themselves are round the player: the scene is where they stand)
    if ((name === 'gesture' || name === 'bump' || name === 'stroll') && g.char_pos(g.player_char())) a.set(g.scratch(0), g.scratch(1), g.scratch(2));
    switch (name) {
      case 'board': {
        // (a car across the view, its driver's door to the camera, `driver`: someone at its wheel; the player 4 m
        // back from it walks to its door and gets in: wasm/accra-phys board.rs, its jacks)
        this.dropCar();
        const y = this.ground(a.x, a.z, a.y), s = this.car(str('model', 'sedan'), a.x, a.z, y, Playground.heading(rx, rz), 0, args);
        if (s < 0) { done(false, 'no vehicle slot'); return; }
        if (args.driver) g.vehicle_set_driver(s, true);
        const px = a.x - b.x * 4, pz = a.z - b.z * 4;
        g.player_spawn(px, this.ground(px, pz, y), pz, Playground.heading(b.x, b.z));
        this.enter = { slot: s, tries: 240, walk: true };
        done(true, `${str('model', 'sedan')}${args.driver ? ', its driver at the wheel' : ''}`);
        return;
      }
      case 'crowd': {
        const me = g.player_char();
        if (me < 0 || !g.char_pos(me)) { done(false, 'no player'); return; }
        const px = g.scratch(0), py = g.scratch(1), pz = g.scratch(2);
        const n = Math.max(1, Math.min(7, Math.round(num('n', 3)))), r = num('radius', 1.6), arc = (num('arc', 120) * Math.PI) / 180;
        let made = 0;
        for (let i = 0; i < n; i++) {
          const t = n === 1 ? 0 : -arc / 2 + (arc * i) / (n - 1);
          const dx = b.x * Math.cos(t) - b.z * Math.sin(t), dz = b.x * Math.sin(t) + b.z * Math.cos(t);
          const x = px + dx * r, z = pz + dz * r;
          if (this.person(x, z, py, Playground.heading(-dx, -dz)) >= 0) made++;
        }
        a.set(px, py, pz);
        done(made > 0, `${made} people`);
        return;
      }
      case 'spar':
      case 'targets': {
        const me = g.player_char();
        if (me < 0 || !g.char_pos(me)) { done(false, 'no player'); return; }
        const px = g.scratch(0), py = g.scratch(1), pz = g.scratch(2), face = Playground.heading(-b.x, -b.z);
        a.set(px, py, pz);
        if (name === 'spar') {
          const far = num('far', 1.6), s = this.person(px + b.x * far, pz + b.z * far, py, face);
          if (s >= 0 && args.fights !== false) g.hands_rile(s);
          done(s >= 0, s >= 0 ? `person ${s}${args.fights === false ? '' : ', against you'}` : 'no people slot');
          return;
        }
        // (a wall 14 m off, and three people before it at 9 to 12 m)
        const wx = px + b.x * 14, wz = pz + b.z * 14;
        g.pg_wall(wx, this.ground(wx, wz, py) + 1.25, wz, 5, 1.25, 0.15, Playground.heading(rx, rz));
        for (let i = -1; i < 2; i++) this.person(px + b.x * (10.5 + i * 1.5) + rx * i * 2, pz + b.z * (10.5 + i * 1.5) + rz * i * 2, py, face);
        done(true, 'a wall and three people');
        return;
      }
      case 'old': {
        // (one of each way of walking, `gap` metres apart, across the view from its left; `style` just that one, a man
        // and a woman by turns. The stick and the frame are the page's)
        const only = num('style', 0), styles = only > 0 ? [only] : [1, 2, 3, 4], gap = num('gap', 1.6), run = num('run', 3);
        const h = Playground.heading(rx, rz);
        let made = 0;
        const sk = this.skels() ?? new Uint8Array(1), men = [...(this.men() ?? [])].filter((v) => v < sk.length), women = [...sk.keys()].filter((v) => !men.includes(v));
        styles.forEach((s, i) => {
          const o = (i - (styles.length - 1) / 2) * gap;
          const x = a.x + b.x * o - rx * run, z = a.z + b.z * o - rz * run;
          const of = (s % 2 === 1 ? men : women).length ? (s % 2 === 1 ? men : women) : [0], variant = of[(s >> 1) % of.length];
          const p = g.char_spawn(variant, sk[variant], x, this.ground(x, z, a.y), z, h);
          if (p < 0) return;
          g.char_style(p, s);
          if (args.walk !== false) g.char_stroll(p, h, 1.4);
          made++;
        });
        done(made > 0, `${made} old people`);
        return;
      }
      case 'gesture': {
        const ks = this.who(num('who', -2)), me = g.player_char(), at = new V3();
        if (args.atPlayer !== false && me >= 0) c.personPosition(at, me);
        let n = 0;
        for (const k of ks) if (c.gesture(k, str('gesture', 'rageAny'), at, num('secs', 0), args.queue === true)) n++;
        done(n > 0, `${n} playing ${str('gesture', 'rageAny')}`);
        return;
      }
      case 'bump': {
        const ks = this.who(num('who', -1));
        for (const k of ks) g.pg_bump(k, num('speed', 1.5));
        done(ks.length > 0, ks.length ? `bumped ${ks.join(', ')}` : 'nobody to bump');
        return;
      }
      case 'stroll': {
        const ks = this.who(num('who', -2));
        // (along the scene's right, or `heading`: degrees clockwise from north)
        const h = args.heading === undefined ? Playground.heading(rx, rz) : (num('heading', 0) * Math.PI) / 180;
        for (const k of ks) g.char_stroll(k, h, num('speed', 1.4));
        done(ks.length > 0, `${ks.length} walking`);
        return;
      }
      case 'nearMiss': {
        const ks = this.who(num('who', -1));
        if (!ks.length || !g.char_pos(ks[0])) { done(false, 'nobody'); return; }
        const x = g.scratch(0), y = g.scratch(1), z = g.scratch(2);
        // (the car's middle a gap plus half its width off the person, along the scene's right, from 30 m back)
        const side = num('gap', 0.8) + 1.0, run = num('run', 30);
        const cx = x + b.x * side - rx * run, cz = z + b.z * side - rz * run;
        const s = this.car(str('model', 'sedan'), cx, cz, y, Playground.heading(rx, rz), num('kmh', 40), { ...args, brakeAfter: false });
        a.set(x, y, z);
        done(s >= 0, s >= 0 ? `a car at ${num('kmh', 40)} km/h, ${num('gap', 0.8)} m off` : 'no vehicle slot or model');
        return;
      }
      case 'crashPerson': {
        // the person at the scene's place, the car from the left at its speed; `hitFrom` 0 their front, 90 their
        // right side, 180 their back; `offset` the car's middle off them (m, its left +); `walk` their pace (m/s):
        // `crossing` across the car's way into its path, else at it
        const kmh = num('kmh', 30), run = num('run', 25), off = num('offset', 0), walk = num('walk', 0);
        const from = (num('hitFrom', 0) * Math.PI) / 180;
        const carH = Playground.heading(rx, rz);
        // (facing the car is its heading turned round; then turned by where they are struck)
        const faceH = carH + Math.PI + from;
        let x = a.x, z = a.z;
        const crossing = args.crossing === true;
        const t = run / Math.max(1, kmh * KMH);
        if (walk > 0 && crossing) { x -= b.x * walk * t; z -= b.z * walk * t; }
        const p = this.person(x, z, a.y, crossing && walk > 0 ? Playground.heading(b.x, b.z) : faceH);
        if (p >= 0 && walk > 0) g.char_stroll(p, crossing ? Playground.heading(b.x, b.z) : faceH, walk);
        const s = this.car(str('model', 'sedan'), a.x - rx * run + b.x * off, a.z - rz * run + b.z * off, a.y, carH, kmh, args);
        done(p >= 0 && s >= 0, `${str('model', 'sedan')} at ${kmh} km/h into someone ${walk > 0 ? (crossing ? 'crossing' : 'walking at it') : 'standing'}`);
        return;
      }
      case 'crashOkada': {
        // the okada crossing the scene along its way, its rider on it, timed to meet the car from the left
        const kmh = num('kmh', 40), bike = num('bikeKmh', 20), run = num('run', 25);
        const t = run / Math.max(1, kmh * KMH), back = bike * KMH * t;
        const o = this.car('moto', a.x - b.x * back, a.z - b.z * back, a.y, Playground.heading(b.x, b.z), bike, { ...args, brakeAfter: false });
        if (o >= 0) g.vehicle_rider(o, args.rider !== false);
        const s = this.car(str('model', 'sedan'), a.x - rx * run, a.z - rz * run, a.y, Playground.heading(rx, rz), kmh, args);
        done(o >= 0 && s >= 0, `${str('model', 'sedan')} at ${kmh} km/h into an okada at ${bike}`);
        return;
      }
      case 'crashCar': {
        // the target at the scene's place, along its way at its speed (0 standing); the bullet at `angle` to it
        // (90: from its left side, a T-bone; 180: head on; 0: from behind), timed to meet it
        const kmh = num('kmh', 50), other = num('otherKmh', 0), run = num('run', 30);
        const ang = (num('angle', 90) * Math.PI) / 180;
        const t = run / Math.max(1, kmh * KMH), back = other * KMH * t;
        const tH = Playground.heading(b.x, b.z);
        const o = this.car(str('otherModel', 'sedan'), a.x - b.x * back, a.z - b.z * back, a.y, tH, other, { ...args, brakeAfter: true });
        // (the bullet comes along the target's way turned by the angle, from `run` back: 90 from its left)
        const bx = b.x * Math.cos(ang) - b.z * Math.sin(ang), bz = b.x * Math.sin(ang) + b.z * Math.cos(ang);
        const s = this.car(str('model', 'sedan'), a.x - bx * run, a.z - bz * run, a.y, Playground.heading(bx, bz), kmh, args);
        done(o >= 0 && s >= 0, `${str('model', 'sedan')} at ${kmh} km/h into a ${str('otherModel', 'sedan')} at ${other}, ${num('angle', 90)} degrees`);
        return;
      }
      case 'block': {
        g.pg_wall(num('x', a.x), num('y', a.y), num('z', a.z), num('hx', 3), num('hy', 0.5), num('hz', 1), (num('heading', 0) * Math.PI) / 180);
        done(true, 'a block');
        return;
      }
      case 'boulder': {
        const mesh = g.pg_boulder(num('x', a.x), num('y', a.y), num('z', a.z), num('half', 1.6), num('high', 0.6), num('lump', 0.12));
        this.post({ type: 'pgScene', name, ok: true, note: 'a boulder', mesh });
        return;
      }
      case 'someone': {
        const x = num('x', a.x), z = num('z', a.z), y = num('y', a.y), s = this.person(x, z, y, (num('heading', 0) * Math.PI) / 180, Math.max(0, y - this.ground(x, z, y)));
        if (s >= 0 && args.out) g.char_fall(s);
        done(s >= 0, 'someone');
        return;
      }
      case 'crashWall': {
        const kmh = num('kmh', 50), run = num('run', 30);
        const y = this.ground(a.x, a.z, a.y);
        // (the wall across the car's way: its length along the scene's way, 3 m high, 40 cm thick)
        g.pg_wall(a.x, y + 1.5, a.z, 0.2, 1.5, 4, Playground.heading(rx, rz));
        const s = this.car(str('model', 'sedan'), a.x - rx * run, a.z - rz * run, a.y, Playground.heading(rx, rz), kmh, args);
        done(s >= 0, `${str('model', 'sedan')} at ${kmh} km/h into a wall`);
        return;
      }
      case 'shove':
      case 'drop': {
        // (someone new where the scene stands, or `who`; a body made from a pose needs a pose: the push waits for
        // their first steps, tick())
        const h = name === 'drop' ? num('height', 3) : 0;
        let p = args.who === undefined ? -1 : (this.who(num('who', -1))[0] ?? -1);
        if (p < 0) p = this.person(a.x, a.z, a.y + h, Playground.heading(-rx, -rz), h);
        if (p < 0) { done(false, 'no people slot'); return; }
        const imp = name === 'shove' ? num('impulse', 120) : 0;
        if (name === 'shove' || args.limp !== false) this.pending.push({ slot: p, steps: 3, ix: rx * imp, iy: num('up', 0) * imp, iz: rz * imp, limp: name === 'drop' });
        done(true, name === 'drop' ? `dropped from ${h} m${args.limp !== false ? ', limp' : ''}` : `shoved with ${imp} N s`);
        return;
      }
      case 'knockStreet': {
        // (whoever stands in front of the player within `radius`, the street's taken for it, knocked down along the
        // player's way as a car would at `speed`)
        const me = g.player_char(), p = me >= 0 ? g.person_near(me, num('radius', 2.5)) : -1;
        if (p < 0) { done(false, 'nobody in front of the player'); return; }
        const v = num('speed', 6), imp = num('impulse', 80);
        g.char_knock(p, b.x * imp, 0.3 * imp, b.z * imp, b.x * v, 0.4, b.z * v);
        done(true, `knocked ${p} down`);
        return;
      }
    }
    done(false, `no scene ${name}`);
  }

  /** set by the worker: a button pressed as if from the keyboard (the player's Q) */
  press?: (bits: number) => void;
}
