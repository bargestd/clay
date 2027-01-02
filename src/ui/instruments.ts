// What the player drives, on the screen: the meter at the bottom right for whatever it is (a car, a lorry, a motorbike, a bicycle, a quad, a boat, a canoe, a jet ski), and, from
// the driver's own eyes, the vehicle's own screens with what they show live in place of both (Kobina, 1 Jan 2027). All of it is drawn by the minimap's worker
// (src/workers/instruments.ts); this side writes a frame's numbers into the shared pose and takes the screens' pictures to the card.
// On both: the fuel or the battery, the engine's heat and the warning lamps (the game's record of the vehicle) and what the radio plays (src/sound/radio/face.ts).
// Cost (perf-gate): on foot nothing but one comparison a frame. Driving: a few numbers a frame here; the meter in the worker, at most Quality.instruments[0] a second and only
// when a figure on it changes. From the driver's eyes: the screens in the worker, at most [1] a second, a picture of about 1500 x 300 each to the card.
import * as THREE from 'three';
import type { Quality } from '../core/quality';
import type { GameMode } from '../game/game';
import { BT, HEALTH_OFF, HEALTH_REC, HL, LIDS_OFF, LIDS_REC, ROLE_BOAT, S, V, VEH_OFF, VEH_REC } from '../game/shared';
import { DESIGNS } from '../npc/cabin';
import { LIVE } from '../npc/cabinShader';
import { memory } from '../stream/memory';
import { Meter, METER_H, METER_W, instrumentFont, setRadio } from '../workers/instruments';
import { isElectric, withCards } from '../sound/radio/cards';
import { face } from '../sound/radio/face';
import { KIND, LOW_FUEL, MM, MM_LEN, WARN, type Glass, type MinimapRequest } from './minimapWire';
import type { Minimap } from './minimap';

const FONT = '/fonts/Instruments.woff2';
/** roles (wasm/accra-phys vehicle.rs) */
const MOTO = 7, BIKE = 8, QUAD = 9;
/** an engine's heat (degrees C): cold, as the air is; warmed through; what a hard pull and a damaged one add; how soon it is warm and how soon cold again (s) */
const AIR = 31, WARM = 90, PULLS = 13, HURT = 38, WARMS = 40, COOLS = 600;
/** a wheel's bits in HL.wheels: flat, bent, gone (three a wheel, eight of them) */
const ANY_WHEEL = 0o77777777;
/** vehicles whose heat is remembered */
const HEATS = 32;

export class Instruments {
  readonly el: HTMLCanvasElement;
  private readonly pose: Float32Array;
  /** with no map (a browser that shares no memory with a worker) the meter is drawn by the page itself, twenty times a second */
  private readonly own: { meter: Meter; ctx: CanvasRenderingContext2D; at: number; dirty: boolean } | null;
  private kind = 0;
  private slot = -1;
  private trip = 0;
  private design: string | null = null;
  private texture: THREE.Texture | null = null;
  private bytes = 0;
  private hourAt = -1e9;
  private shownAs = false;

  /** each vehicle's heat when it was last driven, by its slot, and when that was (s) */
  private readonly heat = new Float32Array(HEATS * 2);
  private temp = AIR;
  /** the radio's card the worker has; what the screens were last drawn from that is not of the road, and when */
  private told = -1;
  private glassWas = -1;
  private glassAt = 0;

  /** `named`: a model's name by its number (life.kit.veh.names), to know which run on a battery from outside them */
  constructor(private readonly q: Quality, private readonly map: Minimap | null, private readonly named: (model: number) => string | null = () => null) {
    const el = document.createElement('canvas');
    el.id = 'meter';
    el.className = 'none';
    el.setAttribute('aria-hidden', 'true');
    document.body.appendChild(el);
    this.el = el;
    this.pose = map?.pose ?? new Float32Array(MM_LEN);
    this.own = map ? null : { meter: new Meter(), ctx: el.getContext('2d')!, at: 0, dirty: true };
    if (!map) void instrumentFont(FONT).then(() => { this.own!.dirty = true; });
    if (map) map.onGlass = (b) => this.picture(b);
    new ResizeObserver(([e]) => {
      const ratio = Math.min(devicePixelRatio || 1, this.q.minimap || 1), w = Math.round(e.contentRect.width * ratio), h = Math.round((w * METER_H) / METER_W);
      if (this.own) { if (w > 0) { el.width = w; el.height = h; this.own.dirty = true; } } else this.send({ type: 'meter', w, h, hz: this.q.instruments[0] });
    }).observe(el);
  }

  private sent = false;
  private still = 0;
  private send(m: MinimapRequest, t: Transferable[] = []): void {
    if (!this.map) return;
    if (!this.sent) { this.sent = true; const canvas = this.el.transferControlToOffscreen(); this.map.ask({ type: 'meterCanvas', canvas, font: new URL(FONT, location.href).href }, [canvas]); }
    this.map.ask(m, t);
  }

  /** once a frame: `hour` of the day (asked once a second) */
  update(game: GameMode | null, dt: number, hour: () => number): void {
    const c = game && game.running && game.view === 'game' ? game.snapshot : null, mode = c ? c[S.mode] : 0;
    if (!c || (mode !== 2 && mode !== 3 && mode !== 5)) { if (this.kind) this.out(); return; }
    let o = -1;
    for (let v = 0, n = c[S.nVeh]; v < n; v++) if (c[VEH_OFF + v * VEH_REC + V.flags] & 4) { o = VEH_OFF + v * VEH_REC; break; }
    if (o < 0) return;
    const p = this.pose, role = c[o + V.role], afloat = role === ROLE_BOAT;
    if (c[o + V.slot] !== this.slot) { this.keepHeat(); this.slot = c[o + V.slot]; this.trip = 0; this.warmth(); }
    // (a craft with no engine is paddled: wasm/accra-phys boat.rs; the jet ski is steered by bars)
    this.kind = afloat ? (c[o + V.gear] === 0 ? KIND.canoe : KIND.boat) : role === MOTO ? KIND.moto : role === BIKE ? KIND.bicycle : role === QUAD ? KIND.quad : KIND.car;
    // how it stands: forward is its +x, right its +z
    const x = c[o + 3], y = c[o + 4], z = c[o + 5], w = c[o + 6], vx = c[S.focusVx], vz = c[S.focusVz], head = Math.atan2(1 - 2 * (y * y + z * z), -2 * (x * z - w * y)), fast = Math.hypot(vx, vz);
    const along = afloat ? vx * Math.sin(head) - vz * Math.cos(head) : c[S.speed];
    this.trip += Math.abs(along) * Math.min(dt, 0.1);
    p[MM.along] = along;
    p[MM.redline] = c[S.redline];
    p[MM.revs] = c[S.redline] > 1 ? c[S.rpm] / c[S.redline] : 0;
    // (standing with nothing pressed reads N, whichever way it last went)
    this.still = Math.abs(along) < 0.3 && p[MM.revs] < 0.34 ? this.still + dt : 0;
    p[MM.gear] = this.still > 0.4 ? 0 : c[S.gear];
    p[MM.steer] = c[S.helm];
    p[MM.lean] = Math.asin(Math.max(-1, Math.min(1, 2 * (w * x - y * z))));
    p[MM.pitch] = Math.asin(Math.max(-1, Math.min(1, 2 * (x * y + w * z))));
    p[MM.course] = fast > 0.4 ? Math.atan2(vx, -vz) + (along < 0 ? Math.PI : 0) : head;
    p[MM.throttle] = afloat ? c[o + BT.engine] : 0;
    p[MM.water] = afloat ? c[o + BT.water] : 0;
    p[MM.flags] = c[o + V.flags] & 8 ? 1 : 0;
    p[MM.trip] = this.trip;
    p[MM.toGo] = this.map?.toGo ?? 0;
    if (!this.map) p[MM.heading] = head;
    this.condition(c, o, dt, afloat || role === BIKE);
    const now = performance.now();
    if (now - this.hourAt > 1000) { this.hourAt = now; p[MM.hour] = hour(); }
    p[MM.kind] = this.kind;
    // the vehicle's own screens from its driver's eyes, once its inside is here; the meter for everything else
    const design = game!.eyes && this.map ? game!.screens : null, live = design ? DESIGNS[design]?.live ?? null : null, glass = live && withCards(design!, live);
    if (glass ? this.design !== design : this.design) {
      this.design = glass ? design : null;
      LIVE.at.value.set(0, 0, 0, 0);
      this.glass(glass, now);
    } else if (glass) this.stale(glass, now);
    if (face.version !== this.told) { this.told = face.version; if (this.own) { setRadio(face.card); } else this.send({ type: 'radio', card: face.card }); }
    this.show(!this.design);
    const own = this.own;
    if (own && this.shownAs && now - own.at > 50 && this.el.width > 0) { own.at = now; own.meter.draw(own.ctx, this.el.width, this.el.height, p, own.dirty); own.dirty = false; }
  }

  private glass(glass: Glass | null, now: number): void {
    this.glassAt = now; this.glassWas = this.state();
    this.send({ type: 'glass', glass, scale: this.q.instruments[2], hz: this.q.instruments[1] });
  }

  /** what is on the screens that no figure of the road moves (the worker draws them again when one of those does): the tank, the heat, the lamps, the radio's card */
  private state(): number { const p = this.pose; return face.version * 4096 + Math.round(p[MM.fuel] * 50) + Math.round(p[MM.temp] / 3) * 61 + p[MM.warn] * 1301; }
  /** drawn again when one of them changed, and once a second while a song goes on, for how far through it is */
  private stale(glass: Glass, now: number): void {
    const k = face.card, t = Date.now(), up = k.until > t - 300;
    if (this.state() !== this.glassWas || (now - this.glassAt > 1000 && ((k.is === 'on' && k.long > 0) || up))) {
      // (the card before the screens, or they are drawn with the one before)
      if (face.version !== this.told) { this.told = face.version; this.send({ type: 'radio', card: k }); }
      this.glass(glass, now);
    }
  }

  /** its tank, its engine's heat and its warning lamps, from the game's record of it (src/game/shared.ts HL). The heat is made here: the simulation has none, and nothing hangs on it */
  private condition(c: Float32Array, o: number, dt: number, plain: boolean): void {
    const p = this.pose, slot = c[o + V.slot], h = HEALTH_OFF + slot * HEALTH_REC, tank = c[h + HL.tank], engine = c[h + HL.engine];
    const electric = !plain && isElectric(this.named(c[o + V.model]), this.design), burns = !electric && tank > 0;
    if (this.kind === KIND.bicycle || this.kind === KIND.canoe || (!burns && !electric)) { p[MM.fuel] = p[MM.tank] = p[MM.temp] = p[MM.warn] = 0; return; }
    const fuel = Math.max(0, Math.min(1, c[h + HL.fuel])), runs = engine > 0 && fuel > 0, aim = runs ? WARM + PULLS * p[MM.revs] * p[MM.revs] + (1 - engine) * HURT : AIR;
    this.temp += (aim - this.temp) * (1 - Math.exp(-Math.min(dt, 0.25) / (runs && aim > this.temp ? WARMS : runs ? 30 : COOLS)));
    p[MM.fuel] = fuel; p[MM.tank] = electric ? 0 : tank; p[MM.temp] = electric ? 0 : this.temp;
    const l = LIDS_OFF + slot * LIDS_REC, lids = c[l] > 0.05 || c[l + 1] > 0.05 || c[h + HL.off] > 0;
    p[MM.warn] = (fuel < LOW_FUEL ? WARN.fuel : 0) | (engine < 0.25 ? WARN.stop : engine < 0.6 ? WARN.engine : 0) | (c[h + HL.wheels] & ANY_WHEEL ? WARN.tyre : 0) | (lids ? WARN.lid : 0)
      | (electric ? WARN.electric : WARN.burns) | (fuel <= 0 && performance.now() % 1000 > 500 ? WARN.dark : 0);
  }
  private keepHeat(): void { if (this.slot >= 0) { const k = (this.slot % HEATS) * 2; this.heat[k] = this.temp; this.heat[k + 1] = performance.now() / 1000; } }
  /** how warm the one just got into still is */
  private warmth(): void { const k = (this.slot % HEATS) * 2, at = this.heat[k + 1]; this.temp = at > 0 ? AIR + (this.heat[k] - AIR) * Math.exp(-(performance.now() / 1000 - at) / COOLS) : AIR; }

  /** whether the map goes too: the vehicle's own screen has it */
  get onGlass(): boolean { return this.design !== null; }

  private show(on: boolean): void { if (on !== this.shownAs) { this.shownAs = on; this.el.classList.toggle('none', !on); } }

  /** out of it: no meter, no screens */
  private out(): void {
    this.keepHeat(); this.kind = 0; this.slot = -1; this.pose[MM.kind] = 0; this.pose[MM.warn] = 0;
    this.show(false);
    if (this.design) { this.design = null; this.send({ type: 'glass', glass: null, scale: 1, hz: 1 }); }
    LIVE.at.value.set(0, 0, 0, 0);
    if (this.texture) { this.texture.dispose(); (this.texture.image as ImageBitmap).close(); this.texture = null; LIVE.picture.value = null; memory.remove('instruments', this.bytes); }
  }

  /** the screens as they are now: to the card with the next frame, over the painted ones (src/npc/cabinShader.ts) */
  private picture(b: ImageBitmap): void {
    const d = this.design && DESIGNS[this.design];
    if (!d) { b.close(); return; }
    let t = this.texture;
    const had = t ? (t.image as ImageBitmap) : null;
    if (t && had && (had.width !== b.width || had.height !== b.height)) { t.dispose(); (t.image as ImageBitmap).close(); memory.remove('instruments', this.bytes); t = this.texture = null; }
    if (!t) {
      // (kept as it comes, not as sRGB: that is ten times as long to send here; the shader undoes it)
      t = this.texture = new THREE.Texture(b); t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; t.flipY = false; t.premultiplyAlpha = false;
      this.bytes = b.width * b.height * 4; memory.add('instruments', this.bytes);
    } else { had?.close(); t.image = b; }
    t.needsUpdate = true;
    LIVE.picture.value = t;
    const [x, y, w, h] = d.sheet.screens;
    LIVE.at.value.set(x / 2048, y / 2048, w / 2048, h / 2048);
  }
}
