// The fishing rod in the player's hands as the page has it (Y takes it out and puts it away; the left mouse button winds up, throws, strikes and reels):
// the rod and its line (src/render/rod.ts), a float at the line's end, the fish on the hook (src/render/seaLife/heroFish.ts), a small bar for how far
// the cast is wound and how hard the line is pulled, and a line of words when something happens. What is done, where all of it is and what the fish does
// is the physics' (wasm/accra-phys rod.rs), one record a snapshot (shared.ts ROD_OFF). What comes for the bait is what swims there: rod.rs asks, the sea
// life's own rules say which shoal is nearest the float (wasm/accra-sea life.rs `nearest`, the same on every preset, drawn or not), and it is told.
//
// Cost: put away, one compare a frame. Out: rod and line 2 draws (src/render/rod.ts), the float 1 (250 triangles), a fish on the hook 1 (its near level,
// some 850 triangles); one call into Rust. The models are fetched the first time it is taken out. (TypeScript: glue between three.js, the DOM and two workers.)
import * as THREE from 'three';
import { place } from '../render/placeWorker';
import { Rod, ROD_HELD, type RodModel } from '../render/rod';
import type { SharedUniforms } from '../render/materials';
import { HeroFish } from '../render/seaLife/heroFish';
import { FISH } from '../render/seaLife/species';
import type { NearAns } from '../gen/place/seaLife';
import { BTN, R, ROD, ROD_OFF, S, type GameRequest, type GameResponse } from './shared';

export interface AnglingOptions {
  scene: THREE.Scene; renderer: THREE.WebGLRenderer; camera: THREE.PerspectiveCamera; shared: SharedUniforms;
  /** a library model (PlacedAssets.template) */
  template: (id: string) => Promise<RodModel | null>;
  /** the fish's pictures' side (Quality.fishPictures); 0: no fish is drawn on the hook */
  pictures: number;
  /** the web of light on what is under the water (terrain.u.uCaust) */
  caust: () => { value: THREE.Vector2 } | null;
  /** how high the drawn water stands at x, z (three.js) */
  level: (x: number, z: number) => number;
  /** the water is the plain sheet, drawn in this order (Low, Medium); null: it is not */
  plain: () => number | null;
}
type Said = Extract<GameResponse, { type: 'rod' }>;

/** what may take the bait: every kind that is weighed (species.ts `heavy`) */
const BITES = FISH.reduce((m, k, i) => (k.heavy === null ? m : m | (1 << i)), 0);
/** how far a shoal comes for it (m) */
const COMES = 60;
/** the rod's tip as it lies unbent (m from the hand; craft_table.rs ROD_TIP) */
const TIP = [2.2495, -0.0049];
/** the float: its height over and under the water (m), and the least it is drawn (px) */
const FLOAT = { over: 0.15, under: 0.07, r: 0.024, px: 14 };
export const nameOf = (kind: number): string => (FISH[kind]?.name ?? 'A fish').replace(/ \(.*/, '');
export const weighs = (kg: number): string => (kg < 1 ? `${Math.max(10, Math.round(kg * 100) * 10)} g` : `${kg.toFixed(1)} kg`);

/** a waggler: a red tip on a white body, brown under the water */
function floatGeometry(): THREE.BufferGeometry {
  const { over, under, r } = FLOAT, at: [number, number, number][] = [[0.0001, over, 0xe0301c], [0.0045, over - 0.002, 0xe0301c], [0.005, over * 0.62, 0xe0301c], [0.005, over * 0.615, 0xf2efe6], [0.0055, 0.045, 0xf2efe6], [r * 0.7, 0.03, 0xf2efe6],
    [r, 0.008, 0xf2efe6], [r, 0.004, 0x7a4a2a], [r * 0.92, -0.012, 0x7a4a2a], [r * 0.55, -0.035, 0x7a4a2a], [0.004, -0.05, 0x7a4a2a], [0.0035, -under, 0x2a2420], [0.0001, -under - 0.001, 0x2a2420]];
  const g = new THREE.LatheGeometry(at.map(([x, y]) => new THREE.Vector2(x, y)).reverse(), 10), n = g.getAttribute('position').count, c = new Float32Array(n * 3), k = new THREE.Color();
  for (let i = 0; i < n; i++) k.setHex(at[at.length - 1 - (i % at.length)][2]).toArray(c, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.deleteAttribute('uv');
  return g;
}

export class Angling {
  /** the way back to the game's worker and a line on the screen (src/game/game.ts) */
  send: (m: GameRequest) => void = () => {};
  tell: (text: string, seconds: number) => void = () => {};
  /** the last thing that happened, for the test pages */
  last: Said | null = null;
  private rod: Rod | null = null;
  private fish: HeroFish | null = null;
  private float: THREE.Mesh | null = null;
  private making: Promise<void> | null = null;
  private shown = false;
  /** the rod's model is here; its button was pressed before it was */
  private here = false;
  private due = false;
  private none = 0;
  private bar: { box: HTMLDivElement; fill: HTMLDivElement; text: HTMLDivElement } | null = null;
  private barSaid = '';
  private readonly at = new THREE.Matrix4();
  private readonly p0 = new THREE.Vector3();
  private readonly p1 = new THREE.Vector3();
  private readonly end = new THREE.Vector3();
  private readonly mouth = new THREE.Vector3();
  private readonly q0 = new THREE.Quaternion();
  private readonly q1 = new THREE.Quaternion();
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly way = new THREE.Vector3();
  private readonly one = new THREE.Vector3(1, 1, 1);

  constructor(private readonly o: AnglingOptions) {}

  private make(): Promise<void> {
    return (this.making ??= (async () => {
      const o = this.o, plain = o.plain(), hook = o.pictures > 0 ? HeroFish.make(o.renderer, o.scene, o.camera, o.pictures, o.caust() ?? { value: new THREE.Vector2() }, plain).catch((e: unknown) => { console.warn('the hook\'s fish', e); return null; }) : null;
      const t = await o.template(ROD_HELD);
      const f = new THREE.Mesh(floatGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45 }));
      Object.assign(f, { frustumCulled: false, matrixAutoUpdate: false, visible: false, name: 'float' });
      if (plain !== null) f.renderOrder = plain;
      o.scene.add(f);
      await o.renderer.compileAsync(f, o.camera, o.scene);
      this.float = f;
      if (t) this.rod = new Rod(t, o.shared, o.scene, plain === null);
      this.here = true;
      this.fish = await hook;
    })().catch((e: unknown) => { this.here = true; console.error('the rod', e); }));
  }
  /** its model is wanted soon */
  warm(): void { void this.make(); }
  /** the buttons pressed, on their way to the physics: the first time, the rod's is kept back until its model is here (nobody stands with their hands
   *  round nothing) */
  presses(bits: number): number {
    if (this.here) { if (this.due) { this.due = false; return bits | BTN.rod; } return bits; }
    if (bits & BTN.rod) { this.due = true; void this.make(); }
    return bits & ~BTN.rod;
  }

  /** what the physics says happened to it */
  said(m: Said): void {
    this.last = m;
    switch (m.what) {
      case 1: void this.make(); this.none = 0; this.tell('Hold the left mouse button and let go to cast. {key:rod} puts the rod away', 5); break;
      case 4: void this.asked(m.x, m.y, m.z); break;
      case 5: this.tell('Something is at the bait: wait for it', 1.4); break;
      case 6: this.tell('It has taken it: strike!', 1.6); break;
      case 7: this.tell(`${nameOf(m.a)} on the line. Hold to reel, ease off when the bar turns red`, 5); break;
      case 8: this.tell(m.a === 1 ? 'Too early: it had only touched the bait' : m.a === 2 ? 'Too late: it has gone' : 'It shook the hook out: keep the line tight', 3.5); break;
      case 9: this.tell(`The line broke, and the ${nameOf(m.a).toLowerCase()} is gone`, 4); break;
      case 10: this.tell(`${nameOf(m.a)}, ${Math.round(m.b * 100)} cm, ${weighs(m.c)}`, 6); break;
      case 12: this.tell('It fell on dry ground', 2.5); break;
      default:
    }
  }

  /** what swims nearest the float: now one kind, now another, as they come */
  private async asked(x: number, y: number, z: number): Promise<void> {
    const ask = (fish: number): Promise<NearAns | null> => place<NearAns | null>({ type: 'sealifeNearest', cam: [x, y, z], plants: 0, fish, hunts: false, shoals: true, amb: 1, chases: 1, fishCap: 700 }).catch(() => null);
    const off = (a: NearAns | null): number => (a ? Math.max(0, Math.hypot(a.at[0] - x, a.at[2] - z) - a.size * 0.5) : Infinity);
    let some = 0;
    for (let k = 0; k < FISH.length; k++) if (Math.random() < 0.55) some |= 1 << k;
    let a = await ask(BITES & some || BITES);
    if (off(a) > COMES) a = await ask(BITES);
    const d = off(a);
    if (!a || d > COMES) {
      if (++this.none === 3) this.tell('Nothing bites here: try another place, or further out', 4);
      this.send({ type: 'rodFish', kind: -1, long: 0, kg: 0, wait: 0 });
      return;
    }
    this.none = 0;
    const long = a.inst[7] * (0.92 + 0.16 * Math.random());
    this.send({ type: 'rodFish', kind: a.fish, long, kg: (FISH[a.fish].heavy ?? 10) * long ** 3, wait: 2.5 + d * 0.25 + Math.random() * 6 });
  }

  /** a frame: the two snapshots and how far between them the page's clock is */
  frame(p: Float32Array, c: Float32Array, f: number): void {
    const o = ROD_OFF, does = c[o + R.does];
    if (does === ROD.away) { if (this.shown) this.hide(); return; }
    this.shown = true;
    void this.make();
    // (just come: there is no last one to go from)
    const k = p[o + R.does] === ROD.away ? 1 : f, sx = c[S.ox], sz = -c[S.oy], px = p[S.ox], pz = -p[S.oy];
    const at = (i: number, out: THREE.Vector3): THREE.Vector3 => out.set(p[o + i] + px, p[o + i + 1], p[o + i + 2] + pz).lerp(this.p1.set(c[o + i] + sx, c[o + i + 1], c[o + i + 2] + sz), k);
    const turn = (i: number): THREE.Quaternion => this.q0.set(p[o + i], p[o + i + 1], p[o + i + 2], p[o + i + 3]).slerp(this.q1.set(c[o + i], c[o + i + 1], c[o + i + 2], c[o + i + 3]), k);
    const mix = (i: number): number => p[o + i] + (c[o + i] - p[o + i]) * k;
    const cam = this.o.camera, pixel = (2 * Math.tan((cam.fov * Math.PI) / 360)) / Math.max(1, this.o.renderer.domElement.height);
    at(R.at, this.p0);
    this.at.compose(this.p0, turn(R.turn), this.one);
    at(R.end, this.end);
    const on = c[o + R.kind] >= 0, was = on && p[o + R.kind] === c[o + R.kind];
    if (on) { if (was) at(R.mouth, this.mouth); else this.mouth.set(c[o + R.mouth] + sx, c[o + R.mouth + 1], c[o + R.mouth + 2] + sz); this.end.copy(this.mouth); }
    this.rod?.set(this.at, mix(R.bend), mix(R.bend + 1), mix(R.crank), this.end, mix(R.slack), cam.position, pixel);
    if (this.float) {
      const m = this.float;
      m.visible = !on;
      if (!on) {
        // (as a float hangs under a tip, and lies on the water; never drawn under so many pixels, as an angler's eye finds it)
        const wet = does >= ROD.wait && does <= ROD.take, big = Math.min(5, Math.max(1, (this.end.distanceTo(cam.position) * pixel * FLOAT.px) / FLOAT.over));
        this.way.copy(this.up).lerp(this.p1.set(TIP[0], TIP[1] + mix(R.bend), mix(R.bend + 1)).applyMatrix4(this.at).sub(this.end).normalize(), wet ? 0.12 : 0.9).normalize();
        m.matrix.compose(this.end, this.q0.setFromUnitVectors(this.up, this.way), this.p1.setScalar(big));
        m.matrixWorldNeedsUpdate = true;
      }
    }
    if (this.fish) {
      if (!on) this.fish.hide();
      else {
        const w = this.o.level(this.mouth.x, this.mouth.z);
        this.fish.set(c[o + R.kind], c[o + R.long], this.mouth, was ? turn(R.swims) : this.q0.set(c[o + R.swims], c[o + R.swims + 1], c[o + R.swims + 2], c[o + R.swims + 3]), c, o + R.beat, performance.now() / 1000, Number.isFinite(w) ? w : 0, cam.position.y > w);
      }
    }
    this.gauge(does, does === ROD.wind ? c[o + R.power] : on ? mix(R.pull) : 0, c[o + R.out]);
  }

  /** the bar: how far it is wound up, how hard the line is pulled */
  private gauge(does: number, v: number, out: number): void {
    const winds = does === ROD.wind, plays = does === ROD.play, wide = winds || plays ? Math.round(Math.min(1, v) * 100) : -1;
    const words = does >= ROD.wait && does <= ROD.play ? `${Math.round(out)} m of line` : '', say = `${wide}|${words}`;
    if (say === this.barSaid) return;
    this.barSaid = say;
    if (!this.bar) {
      const box = document.createElement('div'), back = document.createElement('div'), fill = document.createElement('div'), text = document.createElement('div');
      box.style.cssText = 'position:fixed;left:50%;bottom:92px;width:200px;margin-left:-100px;pointer-events:none;z-index:20;text-align:center';
      back.style.cssText = 'height:7px;border-radius:4px;background:rgba(10,12,16,.55);overflow:hidden';
      fill.style.cssText = 'height:100%;border-radius:4px';
      text.style.cssText = 'margin-top:6px;color:#fff;font:600 13px/1.2 system-ui,sans-serif;text-shadow:0 1px 3px rgba(0,0,0,.7)';
      back.appendChild(fill); box.append(back, text); document.body.appendChild(box);
      this.bar = { box, fill, text };
    }
    const b = this.bar;
    b.box.style.display = wide < 0 && !words ? 'none' : 'block';
    (b.fill.parentElement as HTMLElement).style.visibility = wide < 0 ? 'hidden' : 'visible';
    b.fill.style.width = `${Math.max(0, wide)}%`;
    b.fill.style.background = winds ? '#f2efe6' : wide > 88 ? '#e5402a' : wide > 58 ? '#efb02e' : '#5fc46a';
    b.text.textContent = words;
  }

  /** none of it drawn (put away, or the game stopped) */
  hide(): void {
    this.shown = false;
    this.rod?.show(false);
    this.fish?.hide();
    if (this.float) this.float.visible = false;
    if (this.bar) this.bar.box.style.display = 'none';
    this.barSaid = '';
  }
  dispose(): void {
    this.hide();
    this.rod?.dispose(); this.fish?.dispose();
    if (this.float) { this.o.scene.remove(this.float); this.float.geometry.dispose(); (this.float.material as THREE.Material).dispose(); }
    this.bar?.box.remove();
    this.rod = this.fish = this.float = this.bar = this.making = null;
    this.here = this.due = false;
  }
}
