// A shader program's first draw never stops the picture.
//
// Most of what the game shows arrives after the loading screen has gone (the street's people and cars, trees, grass, the stalls, masts, sea life), each with
// programs of its own. three makes a program on the frame that first draws it and waits there for the link: 0.1 to 0.6 s a frame, for about a hundred programs in
// the first five seconds (High, 25 Dec 2026; tools/look/loadgame.mjs lists them). And on a machine that has never run these shaders the driver has each one's
// pipeline still to make, at its first draw: 0.05 to 2 s each, 9 s (Low) to 24 s (Ultra) of a picture that stands still. So:
//
// - Of the main view and the sun's shadows, a draw whose program is not linked yet is left out of that frame, and asked again in the next. What is new comes some
//   frames later; the frame does not wait. Then programs are drawn for the first time one every other frame, not all at once.
// - An object that has been in the picture before and needs another program now (another material, a light more, a setting in the editor) waits as three does:
//   left out, it would blink.
// - Everything else that draws (bakes, the reflection picture, the picker, full-screen passes) waits as before: many of those draw once and would miss it.
// - A program made ahead and not drawn yet (an explosion's, a bonnet's first opening, tyre marks) is asked for its uniforms in a frame with nothing else new, one
//   every few frames, soon after it is linked: that question waits for the driver too, and on the frame it was wanted it held the picture 0.06 to 0.09 s (Ultra,
//   1 Jan 2027). Whatever is compiled ahead has it, unasked.
// - Where first draws are slow (`slow`), src/main.ts keeps the loading screen up until all that follows it has been drawn, and here they go through many at a time.
//
// An object's `onAfterRender` (`onAfterShadow`) after a draw that was left out: run where the object has its `onBeforeRender` (`onBeforeShadow`) too, which it then
// closes (a query, a count put back); not run where it stands alone: those count draws or draw more with the program that is bound. One that has both and must
// not run asks `missed.object`.
//
// Cost (perf-gate): a few assignments and comparisons a draw call; for a program not drawn yet a question to the driver that does not wait. Nothing else a frame, 256 KB
// of memory. The same on every preset, so no `Quality` field: it is how things arrive.
import * as THREE from 'three';

/** three's WebGLProgram, as far as this needs it */
interface Program { isReady(): boolean; getUniforms(): unknown }
type Draw = THREE.WebGLRenderer['renderBufferDirect'];

/** the object whose draw was just left out, for its `onAfterRender` */
export const missed: { object: THREE.Object3D | null } = { object: null };

const NOT_YET = { message: 'left out of this frame (src/render/firstDraws.ts)' };

export class FirstDraws {
  /** programs drawn a first time, and the ms the page waited for them: what `slow` goes by */
  drawn = 0;
  waited = 0;
  /** the waits of 30 ms and more alone: how many, and their ms */
  long = 0;
  longWaited = 0;
  /** when a draw was last left out, or a program last made (performance.now()) */
  lastNew = 0;
  /** draws left out of the last frame */
  leftOut = 0;
  /** off: every draw waits, as three does (while the city loads, behind the loading screen; and to compare) */
  on = false;
  /** how many programs may be drawn a first time in a frame: 0 for one every other frame */
  many = 0;

  /** made, and not asked for their uniforms yet: the ones made ahead of what they are for */
  private readonly ahead: Program[] = [];
  private left = 0;
  private free = 0;
  private turn = 0;
  /** this draw may be left out */
  private may = false;
  /** the objects that have been in the main view, by the low bits of their numbers */
  private readonly seen = new Uint32Array(1 << 16);

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, view: THREE.Camera) {
    const programs = renderer.info.programs as unknown as Program[] | null;
    if (!programs) return;
    // (the list three keeps its programs in: each new one passes here as it is made)
    programs.push = (...made: Program[]) => { for (const p of made) this.watch(p); return Array.prototype.push.apply(programs, made); };
    const draw: Draw = renderer.renderBufferDirect.bind(renderer);
    renderer.renderBufferDirect = (camera, into, geometry, material, object, group) => {
      // (three draws the shadows' casters with no scene)
      const main = into === scene && camera === view, id = object.id, at = id & 0xffff;
      this.may = this.on && (into === null || (main && this.seen[at] !== id));
      missed.object = null;
      try { draw(camera, into, geometry, material, object, group); if (main) this.seen[at] = id; } catch (e) {
        if (e !== NOT_YET) throw e;
        this.left++;
        missed.object = object;
        if (into === null) this.hush(object, 'onBeforeShadow', 'onAfterShadow'); else this.hush(object, 'onBeforeRender', 'onAfterRender');
      } finally { this.may = false; }
    };
  }

  /** the first draws are slow here: this machine has not made these shaders before (some ms each where it has, 50 and more where not) */
  get slow(): boolean { return this.waited > 1200 && this.waited / Math.max(1, this.drawn) > 20; }

  /** before each frame is drawn */
  frame(): void {
    this.leftOut = this.left;
    this.left = 0;
    this.free = this.many || (this.turn++ & 1);
    if (this.leftOut) this.lastNew = performance.now();
    else if (this.on && this.ahead.length && (this.turn & 7) === 0) { const p = this.ahead.find((a) => a.isReady()); if (p) p.getUniforms(); }
  }

  private watch(p: Program): void {
    this.lastNew = performance.now(); this.ahead.push(p);
    const uniforms = p.getUniforms;
    // (three asks a program for its uniforms before each draw, and the first time asks the driver: the wait)
    p.getUniforms = () => {
      if (this.may) {
        if (this.free <= 0 || !p.isReady()) throw NOT_YET;
        this.free--;
      }
      p.getUniforms = uniforms;
      const i = this.ahead.indexOf(p); if (i >= 0) this.ahead.splice(i, 1);
      const t = performance.now(), u = uniforms.call(p);
      const ms = performance.now() - t;
      this.waited += ms;
      if (ms >= 30) { this.long++; this.longWaited += ms; }
      this.drawn++;
      return u;
    };
  }

  /** what an object does after a draw is not done where the draw was not, unless it ends what it began before it */
  private hush(o: THREE.Object3D, before: 'onBeforeRender' | 'onBeforeShadow', k: 'onAfterRender' | 'onAfterShadow'): void {
    const after = o[k] as unknown as { hushed?: boolean }, none = THREE.Object3D.prototype;
    if (after === (none[k] as unknown) || after.hushed || o[before] !== none[before]) return;
    o[k] = Object.assign(() => { o[k] = after as never; }, { hushed: true }) as never;
  }
}
