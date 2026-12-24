// The marks on the ground on their way to the shore's worker (Quality.shorePrints; docs/research/sea-shore/CONTRACT.md):
// the game's, the street's and the animals' workers each write what their feet, hooves, paws and tyres touch into a list in
// their own wasm memory (wasm/accra-touch), and hand the list over a port of its own to src/workers/shore.worker.ts,
// never through the page. A list goes only when it has something in it, its buffer comes back and is used again.
//
// (TypeScript: messages, ports and one copy between two wasm memories, which wasm cannot do itself.)

/** what a writer's worker is told: its port, once; and the window it writes for (three's x, z, world m; r 0: nothing) with
 *  the most marks a list */
export interface TouchAsk { type: 'touch'; port?: MessagePort; x: number; z: number; r: number; cap: number; /** the sea's level (m over its mean): the game writes down what falls through it */ sea: number }
/** the writer's side in wasm: accra-phys Game, accra-sim Sim, accra-animals' own exports */
export interface TouchKernel { touch_window(x: number, z: number, r: number, cap: number): void; touch_sea?(level: number): void; touch_n(): number; touch_sheet(): number; touch_clear(): void }

/** bytes a mark, and the list's header (wasm/accra-touch lib.rs) */
export const TOUCH_BYTES = 32;

/** the writer's end */
export class TouchOut {
  private port: MessagePort | null = null;
  private ask: TouchAsk | null = null;
  private readonly spare: ArrayBuffer[] = [];
  private view: Uint8Array | null = null;
  /** told by the page; kept for a kernel that is not made yet (`on`) */
  set(m: TouchAsk, k: TouchKernel | null): void {
    if (m.port) {
      this.port?.close();
      this.port = m.port;
      m.port.onmessage = (e: MessageEvent<ArrayBuffer>) => { if (this.spare.length < 4) this.spare.push(e.data); };
    }
    this.ask = m;
    if (k) this.on(k);
  }
  on(k: TouchKernel): void { if (!this.ask) return; k.touch_window(this.ask.x, this.ask.z, this.ask.r, this.ask.cap); k.touch_sea?.(this.ask.sea); }
  /** what waits, sent (after the worker's own work has gone out) */
  send(k: TouchKernel, m: WebAssembly.Memory): void {
    if (!this.port) return;
    const n = k.touch_n();
    if (!n) return;
    const at = k.touch_sheet(), len = (n + 1) * TOUCH_BYTES;
    if (!this.view || this.view.buffer !== m.buffer) this.view = new Uint8Array(m.buffer);
    let b = this.spare.pop();
    if (!b || b.byteLength < len) b = new ArrayBuffer((this.ask!.cap + 1) * TOUCH_BYTES);
    new Uint8Array(b).set(this.view.subarray(at, at + len));
    k.touch_clear();
    this.port.postMessage(b, [b]);
  }
}

/** the page's part: each writer given its port and told where the camera is, when it has moved on. `cap` is
 *  Quality.shorePrints: with 8 (Low) the player's own marks alone are taken, over it the street's and the animals' too,
 *  from 10 m round the camera at 24 to 30 m at 128 */
export class Touchers {
  private readonly who = new Map<string, (m: TouchAsk, t: Transferable[]) => void>();
  private x = NaN;
  private z = NaN;
  private sand = true;
  private sea = 0;
  constructor(private readonly cap: number, private readonly take: (port: MessagePort) => void) {}
  private ask(name: string, port?: MessagePort): TouchAsk {
    const near = this.cap <= 8 || !this.sand ? 0 : 10 + (20 * (this.cap - 24)) / 104;
    // (the player is wherever the camera follows, and far from it only in the editor's view)
    return { type: 'touch', ...(port ? { port } : {}), x: this.x || 0, z: this.z || 0, r: name === 'game' && this.sand ? 60 : near, cap: this.cap, sea: this.sea };
  }
  /** a writer whose worker is up (again: one made anew takes its old one's place) */
  add(name: 'game' | 'street' | 'animals', post: (m: TouchAsk, t: Transferable[]) => void): void {
    const c = new MessageChannel();
    this.who.set(name, post);
    this.take(c.port1);
    post(this.ask(name, c.port2), [c.port2]);
  }
  /** a frame: told again only once the camera is 5 m from where they were last told, or the tide has moved 10 cm; with no sand near,
   *  nothing is (r 0) */
  update(x: number, z: number, sand = true, sea = 0): void {
    if (sand === this.sand && (!sand || ((x - this.x) ** 2 + (z - this.z) ** 2 < 25 && Math.abs(sea - this.sea) < 0.1))) return;
    this.x = x; this.z = z; this.sand = sand; this.sea = sea;
    for (const [name, post] of this.who) post(this.ask(name), []);
  }
}
