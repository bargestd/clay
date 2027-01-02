// The game's sounds, written from the game worker into the sound bus (src/sound/bus.ts) for the audio thread
// (wasm/accra-audio): its vehicles' engines from the physics (the player's revs, gear and throttle; the others' from
// their speed), and one-shots for what happens: hits (metal, a wall, a person, something loose), glass and lamps
// breaking, street furniture knocked down, trees struck, people falling and getting up, doors, starters, horns, and the
// street's fights as the graphs play them (src/game/graphs/road.rage.graph.json: shoves, staggers, shouts, arguments);
// the fishing rod (its reel wound, its drag giving line, the line off the spool in a cast, a swing, a snap, the catch flapping) and
// whatever goes into the water with a splash (wasm/accra-phys touch.rs EV_SPLASH: a float, a swimmer's strokes, a car, a hull).
//
// Cost (perf-gate): per tick (120 Hz) a pass over the snapshot's vehicles (16 at most) and four records written; per
// event a record. Nothing allocated per tick; nothing at all while sound is off (no bus).
import { BusWriter, E, EF, ENG_CAP, ENG_GAME, ENG_STREET, ENG_REC, K, R as RN, RUN, RUN_REC, SH, type SoundMsg } from '../sound/bus';
import { Spare } from '../sound/page';
import { BT, CHR_OFF, CHR_REC, HANDS_EV, HEALTH_OFF, HEALTH_REC, HELD, HL, IN, R, ROADSIGN, ROD, ROD_OFF, ROLE_BOAT, S, STAND, V, VEH_OFF, VEH_REC, TREE } from './shared';

/** street furniture's types (src/render/props.ts PROP, kept here so the worker does not load three.js for them) */
const PROP = {
  streetlight: 0, streetlightDouble: 1, streetlightSolar: 2, utilityPole: 3, utilityPoleLamp: 4, trafficLight: 5, busShelter: 11,
  billboardLarge: 12, billboardMedium: 13, kioskContainer: 14, kioskSmall: 15, umbrellaStall: 16, speedBump: 17, palm: 18, speedHump: 33,
} as const;

/** what the sounds need of the game (wasm/accra-phys Game): where a person or a vehicle is, into the scratch */
export interface SoundGame {
  char_pos(slot: number): boolean;
  vehicle_pos(slot: number): boolean;
  scratch(i: number): number;
}

/** a vehicle's kind by its record: an okada's for what is ridden astride, for a jet ski and an outboard (a small engine in the open, as theirs
 *  is), a lorry's diesel for the fishing boat; none (-1) for a bicycle and a canoe that is paddled, which have no engine. (A craft's place for the
 *  gear says which engine it has: wasm/accra-phys craft_ride.rs craft_write) */
const kindOfRec = (s: Float32Array, o: number): number => (s[o + V.role] === ROLE_BOAT ? (s[o + V.gear] === 2 ? K.truck : s[o + V.gear] > 0 ? K.moto : -1) : s[o + V.role] === 8 ? -1
  : s[o + V.wheels] === 2 || s[o + V.role] === 9 ? K.moto : s[o + V.role]);

/** a horn's voice by kind (src/npc/horn.ts VOICE): car, lorry or bus, okada, trotro */
const hornOf = (kind: number): number => (kind === K.moto ? 2 : kind === K.truck || kind === K.bus ? 1 : kind === K.trotro ? 3 : 0);

/** who splashes at the end of the player's line (wasm/accra-phys rod.rs: the `who` of its EV_SPLASH) */
const LINE = 90;

export class GameSound {
  private bus: BusWriter | null = null;
  private snap: Float32Array | null = null;
  private input: Float32Array | null = null;
  /** per vehicle slot: its engine's id on the bus, off (the player left it), on again at (s, the worker's clock) */
  private readonly id = new Float32Array(16);
  private readonly off = new Uint8Array(16);
  private readonly catchAt = new Float64Array(16);
  private readonly hitAt = new Float64Array(16);
  private readonly v0 = new Float32Array(16);
  private readonly acc = new Float32Array(16);
  private readonly glassN = new Int32Array(16);
  private readonly pick = new Int32Array(ENG_GAME);
  private ids = 0;
  private seed = 1;
  private t = 0;
  private cx = 0;
  private cy = 0;
  private cz = 0;
  private cvx = 0;
  private cvy = 0;
  private cvz = 0;
  private crashAt = -1;
  private crashX = 0;
  private crashZ = 0;
  /** the men among the street's people variants (the game worker's `look.riders`): the rest have women's voices */
  private men: Set<number> | null = null;

  /** the splashes there is room for (Quality.splashSounds) */
  private readonly spare = new Spare(0);
  /** the rod as it was: what was done with it, its crank's turn, its line out, when its fish last flapped */
  private rodDid = 0;
  private crank = 0;
  private line = 0;
  private flapAt = 0;

  /** what stands between the ear and a place (src/workers/kit.ts, rays in the collision), and the room the ear is in (Quality.hearing 0: nothing ever) */
  behind: ((x: number, y: number, z: number) => number) | null = null;
  room = { shut: 0, size: 24 };
  private turn = 0;
  private readonly kept = new Float32Array(16);

  get on(): boolean { return this.bus !== null; }

  set(m: SoundMsg): void {
    if (!m.sab && this.bus) {
      this.bus.begin();
      this.bus.eng.fill(0);
      this.bus.runs.fill(0);
      this.bus.end();
    }
    this.bus = m.sab ? new BusWriter(m.sab, true) : null;
    this.spare.most = m.splashes;
  }

  setMen(riders: Uint8Array | undefined): void {
    if (riders) this.men = new Set(riders);
  }

  /** a tick (`dt` s): the engines of the player's vehicle and of the game's others nearest the camera */
  tick(snap: Float32Array, input: Float32Array, dt: number): void {
    this.snap = snap;
    this.input = input;
    const bus = this.bus;
    if (!bus) return;
    this.t += dt;
    // the listener: the camera, and how fast it moves
    const x = input[IN.camX], y = input[IN.camY], z = input[IN.camZ];
    // (a camera nowhere for one step: its speed, smoothed, would be no number from then on, and the mixer dumb)
    if (!Number.isFinite(x + y + z)) return;
    if (dt > 0) {
      const k = Math.min(1, dt / 0.1);
      this.cvx += ((x - this.cx) / dt - this.cvx) * k;
      this.cvy += ((y - this.cy) / dt - this.cvy) * k;
      this.cvz += ((z - this.cz) / dt - this.cvz) * k;
    }
    this.cx = x; this.cy = y; this.cz = z;
    const n = Math.min(16, snap[S.nVeh]);
    // the player's first, then the nearest
    const pick = this.pick;
    pick.fill(-1);
    let best = 0;
    for (let i = 0; i < n; i++) {
      const o = VEH_OFF + i * VEH_REC;
      if ((snap[o + V.flags] & 4) !== 0 && kindOfRec(snap, o) >= 0) { pick[0] = i; best = 1; break; }
    }
    for (let k = best; k < ENG_GAME; k++) {
      let near = -1, nd = 1e9;
      for (let i = 0; i < n; i++) {
        let taken = false;
        for (let j = 0; j < k; j++) if (pick[j] === i) taken = true;
        // (a bicycle has no engine: wasm/accra-phys vehicle.rs ROLE_BIKE)
        if (taken || kindOfRec(snap, VEH_OFF + i * VEH_REC) < 0) continue;
        const o = VEH_OFF + i * VEH_REC;
        const dx = snap[o] + snap[S.ox] - x, dz = snap[o + 2] - snap[S.oy] - z;
        const d = dx * dx + dz * dz;
        if (d < nd && d < 200 * 200) { nd = d; near = i; }
      }
      pick[k] = near;
    }
    const fl = input[IN.camDx], fz = input[IN.camDz], fn = Math.hypot(fl, fz) || 1;
    const rx = -fz / fn, rz = fl / fn;
    bus.begin();
    const e = bus.eng;
    for (let k = 0; k < ENG_GAME; k++) {
      const r = k * ENG_REC, i = pick[k];
      if (i < 0) { e[r + E.id] = 0; continue; }
      const o = VEH_OFF + i * VEH_REC, slot = snap[o + V.slot] & 15;
      const px = snap[o] + snap[S.ox] - x, py = snap[o + 1] - y, pz = snap[o + 2] - snap[S.oy] - z;
      const d = Math.max(0.1, Math.hypot(px, py, pz));
      const speed = snap[o + V.speed];
      // its way: the body's x axis turned by its quaternion
      const qx = snap[o + 3], qy = snap[o + 4], qz = snap[o + 5], qw = snap[o + 6];
      const ax = 1 - 2 * (qy * qy + qz * qz), ay = 2 * (qx * qy + qw * qz), az = 2 * (qx * qz - qw * qy);
      const vx = ax * speed - this.cvx, vy = ay * speed - this.cvy, vz = az * speed - this.cvz;
      const player = (snap[o + V.flags] & 4) !== 0;
      const ridden = (snap[o + V.flags] & 16) !== 0;
      if (this.id[slot] === 0) { this.ids = (this.ids + 1) & 0xffffff; this.id[slot] = this.ids || 1; }
      const a = dt > 0 ? (speed - this.v0[slot]) / dt : 0;
      this.v0[slot] = speed;
      this.acc[slot] += (a - this.acc[slot]) * 0.05;
      // running: the player's (once it has caught), an okada ridden, a car whose driver is at it or left it running
      // (wasm/accra-phys lib.rs flags 32), or anything still driven along
      const running = player ? this.t >= this.catchAt[slot] : ridden || (snap[o + V.flags] & 32) !== 0 || (!this.off[slot] && Math.abs(speed) > 0.5);
      const kind = kindOfRec(snap, o), boat = snap[o + V.role] === ROLE_BOAT;
      e[r + E.id] = this.id[slot];
      e[r + E.kind] = kind;
      e[r + E.seed] = ((snap[o + V.model] + 1) * 7919 + slot * 104729) & 0xffffff;
      // (no tyres on the water)
      e[r + E.speed] = boat ? 0 : speed;
      e[r + E.acc] = boat ? snap[o + BT.engine] : player ? (snap[o + V.gear] < 0 ? input[IN.brake] : input[IN.throttle]) : Math.min(1, Math.max(0, 0.2 + this.acc[slot] * 0.4));
      e[r + E.rpm] = snap[o + V.rpm];
      e[r + E.gear] = boat ? 1 : Math.abs(snap[o + V.gear]);
      e[r + E.dist] = d;
      e[r + E.pan] = (px * rx + pz * rz) / d;
      e[r + E.radial] = (px * vx + py * vy + pz * vz) / d;
      e[r + E.flags] = EF.rpm | (player ? EF.own : 0) | (running ? 0 : EF.off) | ((snap[o + V.flags] & 1) !== 0 ? EF.brake : 0);
      // (a craft's engine is loud by its throttle: 8 dB under itself where it idles; the recordings were all evened out to one loudness)
      e[r + E.fade] = Math.min(1, Math.max(0, (200 - d) / 50)) * (boat ? 0.4 + 0.6 * Math.min(1, Math.abs(snap[o + BT.engine])) : 1);
    }
    this.rod(snap, dt);
    this.alarms(snap, dt);
    bus.end();
    this.hear(snap, pick);
    // (every hull slaps, one that is paddled too)
    for (let i = 0; i < n; i++) {
      const o = VEH_OFF + i * VEH_REC;
      if (snap[o + V.role] === ROLE_BOAT) this.slam(snap[o + V.slot] & 15, snap[o + BT.slam], snap[o] + snap[S.ox], snap[o + 1], snap[o + 2] - snap[S.oy]);
    }
  }

  /** what walls keep back: one of the game's engines a tick looked at, in turn; the street's, whose places only its own worker
   *  has, as shut out as the ear is shut in */
  private hear(snap: Float32Array, pick: Int32Array): void {
    const behind = this.behind, room = this.room, h = this.bus!.v.hear;
    if (!behind) return;
    const k = this.turn = (this.turn + 1) % ENG_GAME, i = pick[k];
    if (i >= 0) {
      const o = VEH_OFF + i * VEH_REC;
      // (the player's own is round them)
      this.kept[snap[o + V.slot] & 15] = (snap[o + V.flags] & 4) !== 0 ? 0 : behind(snap[o] + snap[S.ox], snap[o + 1] + 0.8, snap[o + 2] - snap[S.oy]);
    }
    for (let j = 0; j < ENG_STREET; j++) h[j] = room.shut * 0.8;
    for (let j = 0; j < ENG_GAME; j++) h[ENG_STREET + j] = pick[j] >= 0 ? this.kept[snap[VEH_OFF + pick[j] * VEH_REC + V.slot] & 15] : 0;
    h[ENG_CAP] = room.shut; h[ENG_CAP + 1] = room.size;
  }

  /** a hull that comes down on the water: once a blow, by how hard it is (BT_SLAM, g: two a slap, ten a jet ski off a breaker) and not while a harder one rings */
  private readonly slams = new Float32Array(16);
  private slam(slot: number, s: number, x: number, y: number, z: number): void {
    if (s > 1.6 && s > this.slams[slot] + 0.6 && this.t - this.hitAt[slot] > 0.25) {
      this.hitAt[slot] = this.t;
      this.shot(SH.fall, Math.min(1, 0.05 + s * 0.09), x, y, z);
      // (and the water it throws up)
      this.splash(Math.min(1, 0.3 + s * 0.07), 2 + Math.min(0.99, s / 10), x, y, z);
    }
    this.slams[slot] = s;
  }

  /** the fishing rod (shared.ts ROD_OFF), inside the bus's block: its reel by how fast its handle goes round, line given by how fast it runs */
  private rod(snap: Float32Array, dt: number): void {
    const o = ROD_OFF, does = this.spare.most > 0 ? snap[o + R.does] : 0, runs = this.bus!.runs, crank = snap[o + R.crank], line = snap[o + R.out];
    const x = snap[o + R.at] + snap[S.ox], y = snap[o + R.at + 1], z = snap[o + R.at + 2] - snap[S.oy];
    runs.fill(0);
    // (just taken out: what it was last says nothing)
    if (does && this.rodDid && dt > 0) {
      const w = this.at(x, y, z), turns = Math.abs(crank - this.crank) / (6.2832 * dt), goes = (line - this.line) / dt;
      const say = (k: number, what: number, rate: number, level: number): void => {
        const r = k * RUN_REC;
        runs[r + RN.what] = what; runs[r + RN.rate] = rate; runs[r + RN.level] = level; runs[r + RN.dist] = w.d; runs[r + RN.pan] = w.pan;
      };
      // (recorded at 2.4 turns a second: slower is lower too, but not by as much. Its count goes back to nothing after 64 turns)
      if (turns > 0.05 && turns < 20) say(0, RUN.reel, (turns / 2.375) ** 0.6, 0.5 * Math.min(1, turns / 0.5));
      if (does === ROD.fly && goes > 0.5) say(1, RUN.cast, 0.5 + goes / 16, 0.5 * Math.min(1, goes / 8));
      else if (does === ROD.play && goes > 0.02) say(1, RUN.runs, 0.65 + 0.4 * goes, 0.7 * Math.min(1, 0.3 + goes));
      if (does === ROD.cast && this.rodDid !== ROD.cast) this.shot(SH.cast, 0.45 + 0.55 * snap[o + R.power], x, y + 1, z);
      // (a fish on the line in the air, flapping, less and less)
      if ((does === ROD.land || does === ROD.show) && snap[o + R.kind] >= 0 && snap[o + R.beat + 3] > 0.35 && this.t > this.flapAt) {
        this.flapAt = this.t + 0.22 + 0.25 * Math.random();
        this.shot(SH.flop, snap[o + R.beat + 3] * Math.min(0.55, 0.12 + 0.6 * snap[o + R.long]), snap[o + R.mouth] + snap[S.ox], snap[o + R.mouth + 1], snap[o + R.mouth + 2] - snap[S.oy]);
      }
    }
    this.rodDid = does; this.crank = crank; this.line = line;
  }

  /** into the water: `s` how loud (0 .. 1), `big` how big (wasm/accra-sea heard.rs: to 1 a float, to 2 a hand or a fish, to 3 a body). `line`: at the end of the
   *  player's own line, where they listen: as if at a third of the way or so, or a bite 30 m out would go unheard */
  /** The alarms that ring: the horn, on and off as the lamps flash (src/game/draw.ts: the same beat of what is left of it), the street's without lamps of ours to keep to */
  private alarms(snap: Float32Array, dt: number): void {
    for (let i = 0; i < snap[S.nVeh]; i++) {
      const o = VEH_OFF + i * VEH_REC, slot = snap[o + V.slot], left = snap[HEALTH_OFF + slot * HEALTH_REC + HL.alarm], on = left > 0 && (left * 1.7) % 1 > 0.5;
      if (on && !this.beat[slot & 15]) this.shot(SH.horn, 0.75, snap[o] + snap[S.ox], snap[o + 1] + 0.5, snap[o + 2] - snap[S.oy], 0, hornOf(kindOfRec(snap, o)), 0.28);
      this.beat[slot & 15] = on ? 1 : 0;
    }
    const a = this.ringing;
    for (let k = 0; k < a.length; k += 5) {
      if (a[k + 3] <= 0) continue;
      a[k + 3] -= dt; const on = (a[k + 3] * 1.9) % 1 > 0.5;
      if (on && !a[k + 4]) this.shot(SH.horn, 0.7, a[k], a[k + 1] + 0.5, a[k + 2], 0, 0, 0.26);
      a[k + 4] = on ? 1 : 0;
    }
  }
  private readonly beat = new Uint8Array(16);
  /** the street's alarms that ring: a place, the seconds left, the horn on */
  private readonly ringing = new Float32Array(6 * 5);
  private ring1 = 0;

  private splash(s: number, big: number, x: number, y: number, z: number, line = false): void {
    const far = this.at(x, y, z).d;
    // (one too far to be heard takes nobody's place)
    if (far > 40 + 160 * s || !this.spare.one(this.t)) return;
    this.shot(big < 1 ? SH.plop : SH.splash, s, x, y, z, 0, big < 1 ? big : big - 1, 0, line ? Math.min(1, 0.25 + 4 / far) : 1);
  }

  /** where a point (three.js) is heard from: distance and side; into `this.where` */
  private readonly where = { d: 0, pan: 0 };
  private at(x: number, y: number, z: number): { d: number; pan: number } {
    const inp = this.input, w = this.where;
    if (!inp) { w.d = 10; w.pan = 0; return w; }
    const dx = x - inp[IN.camX], dy = y - inp[IN.camY], dz = z - inp[IN.camZ];
    const fl = inp[IN.camDx], fz = inp[IN.camDz], fn = Math.hypot(fl, fz) || 1;
    w.d = Math.max(0.5, Math.hypot(dx, dy, dz));
    w.pan = (dx * (-fz / fn) + dz * (fl / fn)) / w.d;
    return w;
  }

  /** `near`: heard from so much of the way */
  private shot(kind: number, s: number, x: number, y: number, z: number, delay = 0, param = 0, secs = 0, near = 1): void {
    const w = this.at(x, y, z);
    // (beyond 250 m nothing of a one-shot is heard)
    if (!(w.d <= 250)) return;
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    this.bus!.shot(kind, s, w.d * near, w.pan, this.seed >>> 8, delay, param, secs, near < 1 || !this.behind ? 0 : this.behind(x, y, z));
  }

  /** a person's voice: a man's or a woman's pitch, the same for the same person (Hz) */
  private pitch(p: number): number {
    const snap = this.snap;
    const variant = snap && p >= 0 && p < 8 ? snap[CHR_OFF + p * CHR_REC + 4] : p;
    const h = (((variant + 3) * 2654435761 + p * 40503) >>> 0) / 4294967296;
    const man = this.men ? this.men.has(variant) : h < 0.6;
    return man ? 95 + 45 * h : 185 + 50 * h;
  }

  /** which craft is in `slot` by her engine (0 none, 1 an outboard, 2 a diesel, 3 a jet ski's: wasm/accra-phys craft_ride.rs craft_write); -1: no craft */
  private hullOf(slot: number): number {
    const snap = this.snap;
    if (!snap) return -1;
    for (let i = 0; i < snap[S.nVeh]; i++) { const o = VEH_OFF + i * VEH_REC; if (snap[o + V.slot] === slot) return snap[o + V.role] === ROLE_BOAT ? snap[o + V.gear] : -1; }
    return -1;
  }

  /** the kind of the game's vehicle in `slot`, to the ear */
  private kindOf(slot: number): number {
    const snap = this.snap;
    if (!snap) return K.sedan;
    for (let i = 0; i < snap[S.nVeh]; i++) {
      const o = VEH_OFF + i * VEH_REC;
      if (snap[o + V.slot] === slot) return kindOfRec(snap, o);
    }
    return K.sedan;
  }

  /** an event from the physics (the game worker's events(): wasm/accra-phys lib.rs EV_*) */
  event(c: Float32Array, o: number, g: SoundGame): void {
    if (!this.bus) return;
    const kind = c[o];
    if (kind === 1) {
      // a hit: vehicle, force, what (0 the world, 1 a vehicle, 2 a person, 3 loose), where, the velocity's change
      const slot = c[o + 1] & 15, what = c[o + 3], dv = c[o + 7];
      if (dv < 0.8 || this.t - this.hitAt[slot] < 0.12) return;
      this.hitAt[slot] = this.t;
      const s = Math.min(1, dv / 12), x = c[o + 4], y = c[o + 5], z = c[o + 6];
      if (what === 2) { this.shot(SH.body, Math.min(1, dv / 8), x, y, z, 0, this.pitch(-1)); return; }
      // (a craft on the sand, a rock or another hull: timber knocks, a jet ski's shell thuds; no car's steel)
      const hull = this.hullOf(slot);
      if (hull >= 0) { this.shot(hull === 3 ? SH.fall : SH.wood, s, x, y, z); return; }
      // (one crash for a pile-up of contacts: the graphs' own crash too)
      if (this.t - this.crashAt < 0.15 && Math.hypot(x - this.crashX, z - this.crashZ) < 4) return;
      this.crashAt = this.t; this.crashX = x; this.crashZ = z;
      this.shot(SH.crash, what === 3 ? s * 0.5 : s, x, y, z, 0, what === 0 ? 0 : 1);
    } else if (kind === 15) {
      // a guard rail bent (wasm/accra-phys lib.rs rail_hit): steel giving, over the crash's own sound
      this.shot(SH.crash, Math.min(1, 0.35 + c[o + 6] / 0.9), c[o + 1], c[o + 2], c[o + 3], 0, 1);
    } else if (kind === 2) {
      // someone down (knocked by a vehicle: its hit has played; else they go down by themselves, with a cry)
      const p = c[o + 1];
      if (!g.char_pos(p)) return;
      const x = g.scratch(0), y = g.scratch(1), z = g.scratch(2);
      this.shot(SH.fall, 0.8, x, y, z, c[o + 2] >= 0 ? 0.45 : 0.3);
      if (c[o + 2] < 0) this.shot(SH.grunt, 0.8, x, y, z, 0, this.pitch(p));
    } else if (kind === 3) {
      const p = c[o + 1];
      if (!g.char_pos(p)) return;
      const x = g.scratch(0), y = g.scratch(1), z = g.scratch(2);
      this.shot(SH.scuffle, 0.5, x, y, z);
      this.shot(SH.grunt, 0.4, x, y, z, 0.3, this.pitch(p));
    } else if (kind === 4 || kind === 5) {
      // into a vehicle (its door shut behind them: kind 11), the starter, and the engine catches after it; out: off. A
      // car taken from its driver was left running (Kobina, 31 Oct 2026: "the engine sound should be running not sound
      // like I am the one who started the car"): no starter, it runs on
      const slot = c[o + 1] & 15;
      if (!g.vehicle_pos(slot) || this.kindOf(slot) < 0) return;
      const x = g.scratch(0), y = g.scratch(1), z = g.scratch(2), vk = this.kindOf(slot);
      if (kind === 4 && c[o + 2] > 0.5) {
        this.off[slot] = 0;
        this.catchAt[slot] = this.t;
      } else if (kind === 4) {
        this.off[slot] = 0;
        const moto = vk === K.moto;
        const len = moto ? 0.4 : vk === K.truck || vk === K.bus || vk === K.trotro ? 1.0 : 0.75;
        this.shot(SH.starter, 1, x, y, z, moto ? 0.2 : 0.35, vk);
        this.catchAt[slot] = this.t + (moto ? 0.2 : 0.35) + len;
      } else {
        this.off[slot] = 1;
        this.catchAt[slot] = 1e9;
      }
    } else if (kind === 11) {
      // a driver's door (wasm/accra-phys board.rs): its latch as it opens (the bank's second set), its slam as it shuts
      this.shot(SH.door, c[o + 2] > 0.5 ? 0.8 : 1, c[o + 3], c[o + 4], c[o + 5], 0, c[o + 2] > 0.5 ? 1 : 0);
    } else if (kind === 6) {
      // street furniture knocked loose: type, variant, base (three.js), the vehicle's speed
      const ty = c[o + 1], x = c[o + 3], y = c[o + 4], z = c[o + 5], s = Math.min(1, Math.max(0.35, c[o + 6] / 14));
      if (ty === TREE || ty === PROP.palm) {
        this.shot(SH.leaves, s, x, y + 3, z);
        this.shot(SH.wood, s * 0.8, x, y, z, 0.05);
      } else if ((ty === PROP.utilityPole && (c[o + 2] & 1)) || ty === PROP.kioskSmall || ty === PROP.umbrellaStall || ty === STAND) {
        // (a timber pole: its variant's low bit; a concrete one lands heavy, below)
        this.shot(SH.wood, s, x, y, z);
      } else if (ty === PROP.speedBump || ty === PROP.speedHump) {
        return;
      } else {
        const heavy = ty === PROP.trafficLight || ty === PROP.busShelter || ty === PROP.utilityPole || ty === PROP.utilityPoleLamp || ty === PROP.billboardLarge || ty === PROP.billboardMedium || ty === PROP.kioskContainer
          || (ty === ROADSIGN && (c[o + 2] & 7) === 7);
        this.shot(SH.clang, s, x, y, z, 0, heavy ? 1 : 0);
        const lamp = ty === PROP.streetlight || ty === PROP.streetlightDouble || ty === PROP.streetlightSolar || ty === PROP.utilityPoleLamp || ty === PROP.trafficLight;
        if (lamp) this.shot(SH.glass, 0.4, x, y + 5, z, 0.7);
      }
    } else if (kind === 26) {
      // an outside mirror broken off (wasm/accra-phys lids.rs): its housing, and its glass
      this.shot(SH.clang, 0.35, c[o + 3], c[o + 4], c[o + 5], 0.6);
      this.shot(SH.glass, 0.5, c[o + 3], c[o + 4], c[o + 5], 0.5);
    } else if (kind === 27) {
      // a vehicle blown up (wasm/accra-phys health.rs): heard three times as far as a crash; then what it threw coming down
      // (a recording of a real one is still to come: docs/research/car-radio/candidates.md)
      const x = c[o + 2], y = c[o + 3], z = c[o + 4];
      this.shot(SH.crash, 1, x, y, z, 0, 0, 0, 0.3); this.shot(SH.crash, 1, x, y, z, 0.06, 1, 0, 0.3); this.shot(SH.glass, 1, x, y, z, 0.1);
      this.shot(SH.clang, 0.9, x + 4, y, z, 0.9, 1); this.shot(SH.clang, 0.7, x - 3, y, z + 3, 1.4, 1); this.shot(SH.clang, 0.5, x, y, z - 5, 1.9, 0.4);
    } else if (kind === 28) {
      // a wheel: its tyre burst, its rim bent, or off
      const what = c[o + 3], x = c[o + 4], y = c[o + 5], z = c[o + 6];
      if (what === 1) { this.shot(SH.air, 1, x, y, z); this.shot(SH.bump, 1, x, y, z); } else { this.shot(SH.clang, what === 3 ? 0.9 : 0.6, x, y, z, 0, 1); if (what === 3) this.shot(SH.fall, 0.6, x, y, z, 0.35, 0.3); }
    } else if (kind === 29) {
      // its bonnet or its boot torn off, and landing
      this.shot(SH.clang, 0.9, c[o + 3], c[o + 4], c[o + 5], 0, 0.3); this.shot(SH.clang, 0.7, c[o + 3], c[o + 4], c[o + 5], 0.8, 1);
    } else if (kind === 30) {
      // an alarm set off: its own vehicle's is heard by its record (`alarms`); one of the street's has none, and rings here for so long
      if (c[o + 1] < 0) { const a = this.ringing, k = (this.ring1 = (this.ring1 + 1) % (a.length / 5)) * 5; a[k] = c[o + 2]; a[k + 1] = c[o + 3]; a[k + 2] = c[o + 4]; a[k + 3] = c[o + 5]; a[k + 4] = 0; }
    } else if (kind === 14) {
      // a utility pole leant over (its foot, the way, how far it leans now): its wood or its footing giving
      this.shot(SH.wood, 0.55, c[o + 1], c[o + 2] + 1, c[o + 3], 0.1);
    } else if (kind === 8) {
      // a tree struck: its place, the push's way, how hard
      this.shot(SH.leaves, Math.min(1, c[o + 6] + 0.2), c[o + 1], c[o + 2] + 3, c[o + 3]);
    } else if (kind === 10) {
      // someone walked into (person, by whom, how fast)
      const p = c[o + 1];
      if (!g.char_pos(p)) return;
      this.shot(SH.bump, Math.min(1, c[o + 3] / 2.5), g.scratch(0), g.scratch(1), g.scratch(2), 0, this.pitch(p));
    } else if (kind === 23) this.hands(c[o + 1], c, o);
    else if (kind === 24) this.splash(c[o + 4], c[o + 5], c[o + 1], c[o + 2], c[o + 3], c[o + 6] === LINE);
    else if (kind === 22 && this.spare.most > 0) {
      // (the rod: a nibble and a bite dip the float; the line breaks)
      const what = c[o + 1], x = c[o + 2], y = c[o + 3], z = c[o + 4];
      if (what === 5 || what === 6) this.splash(what === 5 ? 0.25 : 0.5, what === 5 ? 0.1 : 0.6, x, y, z, true);
      else if (what === 9) { const s = this.snap; this.shot(SH.snap, 0.55, s ? s[ROD_OFF + R.at] + s[S.ox] : x, s ? s[ROD_OFF + R.at + 1] : y, s ? s[ROD_OFF + R.at + 2] - s[S.oy] : z); }
    }
  }

  /** what the hands did (HANDS_EV; its place, then three numbers of its own), from the recordings the bank has. A shot itself
   *  is silent: there is no recording of one yet */
  private hands(what: number, c: Float32Array, o: number): void {
    const x = c[o + 2], y = c[o + 3], z = c[o + 4], a = c[o + 5], item = c[o + 7];
    if (what === HANDS_EV.blow) {
      // (how hard, whether it was blocked, with what)
      this.shot(SH.body, Math.min(1, a * (c[o + 6] ? 0.5 : 1)), x, y, z, 0, this.pitch(-1));
      if (item === HELD.wood || item === HELD.baton) this.shot(SH.wood, 0.35 * Math.min(1, a), x, y, z);
    } else if (what === HANDS_EV.swing) this.shot(SH.scuffle, 0.25, x, y, z);
    else if (what === HANDS_EV.into && a === 1) this.shot(SH.clang, 0.4, x, y, z);
    else if (what === HANDS_EV.loads) this.shot(SH.clang, 0.12, x, y, z, 0.5);
  }

  /** a vehicle's lamps or windows broke (the game worker's dents(): how many of its vertices are broken now) */
  broken(slot: number, n: number, g: SoundGame): void {
    const s = slot & 15, more = n - this.glassN[s];
    this.glassN[s] = n;
    if (!this.bus || more <= 0 || !g.vehicle_pos(slot)) return;
    this.shot(SH.glass, Math.min(1, 0.35 + more / 400), g.scratch(0), g.scratch(1), g.scratch(2));
  }

  /** a gesture a graph has someone play (src/game/graph/runtime.ts gesture): what they say or do with it */
  gesture(p: number, clip: string, secs: number, g: SoundGame): void {
    if (!this.bus || !g.char_pos(p)) return;
    const x = g.scratch(0), y = g.scratch(1) + 1.5, z = g.scratch(2), f0 = this.pitch(p);
    switch (clip) {
      case 'shove':
        // (the effort, then the hands landing)
        this.shot(SH.grunt, 0.7, x, y, z, 0, f0);
        this.shot(SH.shove, 0.9, x, y, z, 0.12, f0);
        break;
      case 'shoved':
        this.shot(SH.grunt, 0.75, x, y, z, 0.05, f0);
        this.shot(SH.scuffle, 0.6, x, y - 1.4, z, 0.15);
        break;
      case 'startle': this.shot(SH.gasp, 1, x, y, z, 0, f0); break;
      case 'rageYell':
        this.shot(SH.shout, 1, x, y, z, 0.1, f0);
        if (secs > 1.8) this.shot(SH.shout, 1, x, y, z, 1.3, f0);
        break;
      case 'rageArgue': this.shot(SH.argue, 1, x, y, z, 0.1, f0, secs > 0 ? secs : 3); break;
      case 'rageFist': case 'rageArms': case 'ragePoint':
        if (Math.random() < 0.6) this.shot(SH.shout, 0.85, x, y, z, 0.15, f0);
        break;
      // (at the wheel: heard through the car)
      case 'seatRage': this.shot(SH.shout, 1, x, y, z, 0.1, -f0); break;
    }
  }

  /** a sound a graph asked for (nodes.ts SOUNDS: horn, crash, thud, door), at a place (three.js) */
  graph(name: string, x: number, y: number, z: number, volume: number): void {
    if (!this.bus) return;
    if (name === 'horn') {
      // (the horn's voice by the nearest of the game's vehicles: the one sounding it)
      const snap = this.snap;
      let kind: number = K.sedan, nd = 1e9;
      if (snap) {
        for (let i = 0; i < snap[S.nVeh]; i++) {
          const o = VEH_OFF + i * VEH_REC, d = Math.hypot(snap[o] + snap[S.ox] - x, snap[o + 2] - snap[S.oy] - z);
          if (d < nd) { nd = d; kind = kindOfRec(snap, o); }
        }
      }
      this.shot(SH.horn, volume, x, y, z, 0, hornOf(kind));
    } else if (name === 'crash') {
      if (this.t - this.crashAt < 0.15 && Math.hypot(x - this.crashX, z - this.crashZ) < 4) return;
      this.crashAt = this.t; this.crashX = x; this.crashZ = z;
      this.shot(SH.crash, volume, x, y, z, 0, 1);
    } else if (name === 'thud') this.shot(SH.fall, volume, x, y, z);
    else if (name === 'door') this.shot(SH.door, volume, x, y, z);
  }

  /** the game stopped: its engines go quiet */
  stop(): void {
    if (!this.bus) return;
    this.bus.begin();
    this.bus.eng.fill(0);
    this.bus.runs.fill(0);
    this.bus.end();
    this.id.fill(0);
  }
}
