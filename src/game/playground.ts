// The page's end of the playground (src/game/pgProtocol.ts): what the editor's Playground window
// (src/editor/ui/Playground.tsx) calls on the running game, posted to the game worker (src/workers/playground.ts), and
// what comes back, handed to whoever listens. The clock's slow motion and pause are kept here too: the page draws the
// snapshots on a clock run at the same share of real time (src/game/game.ts clock).
//
// Cost: nothing unless the window is open; its status ten times a second, a small object each.
import type { PgRequest, PgResponse, PgStatus, SceneArgs, SceneName, TuneDef } from './pgProtocol';
import type { GameRequest, Service } from './shared';

export interface PgInfo { defs: TuneDef[]; values: number[]; gestures: string[] }
export interface PgScene { name: SceneName; ok: boolean; note: string; at?: [number, number, number]; way?: [number, number]; mesh?: Float32Array }

export class GamePlayground {
  /** slow motion (a share of real time) and pause, as the worker's clock and the page's both run them */
  scale = 1;
  paused = false;
  info: PgInfo | null = null;
  status: PgStatus | null = null;
  last: PgScene | null = null;
  private readonly fns = new Set<() => void>();
  /** (src/game/kit) one of the physics' numbers set by hand: its key, what it was, what it is */
  onSet: ((key: string, was: number, now: number) => void) | null = null;

  constructor(private readonly send: (m: PgRequest | Extract<GameRequest, { type: 'service' }>) => void) {}

  /** told of anything new (the tunables, a status, a scene set up); returns the way to stop */
  on(f: () => void): () => void {
    this.fns.add(f);
    return () => this.fns.delete(f);
  }

  /** from the worker */
  hear(m: PgResponse): void {
    if (m.type === 'pgInfo') this.info = { defs: m.defs, values: m.values, gestures: m.gestures };
    else if (m.type === 'pgStatus') this.status = m.s;
    else this.last = { name: m.name, ok: m.ok, note: m.note, at: m.at, way: m.way, mesh: m.mesh };
    for (const f of this.fns) f();
  }

  /** the tunables and their values asked for (pgInfo comes back) */
  ask(): void {
    this.asked = true;
    this.send({ type: 'pg', op: 'info' });
  }
  private asked = false;
  /** tunable `k` to `v` */
  set(k: number, v: number): void {
    if (this.info) this.onSet?.(this.info.defs[k].key, this.info.values[k], v);
    if (this.info) this.info.values[k] = v;
    this.send({ type: 'pg', op: 'set', k, v });
    for (const f of this.fns) f();
  }
  /** every tunable back to what the game plays with */
  reset(): void { this.send({ type: 'pg', op: 'reset' }); }
  time(scale: number, paused: boolean): void {
    this.scale = scale;
    this.paused = paused;
    this.send({ type: 'pg', op: 'time', scale, paused });
    for (const f of this.fns) f();
  }
  /** `n` steps of 1/120 s while held */
  step(n = 1): void { this.send({ type: 'pg', op: 'step', n }); }
  scene(name: SceneName, args: SceneArgs = {}): void { this.send({ type: 'pg', op: 'scene', name, args }); }
  /** something done to a vehicle (src/game/shared.ts SERVICE), and a row of its kind stood beside it */
  service(slot: number, what: Service, value?: number, value2?: number): void { this.send({ type: 'service', slot, what, value, value2 }); }
  row(slot: number, n: number, gap: number): void { this.send({ type: 'pg', op: 'row', slot, n, gap }); }
  /** the status ten times a second while on */
  watch(on: boolean): void {
    this.watching = on;
    this.send({ type: 'pg', op: 'watch', on });
  }
  private watching = false;
  /** the worker is running (what was asked before it was is asked again: it had nobody to hear it) */
  ready(): void {
    if (this.watching) this.send({ type: 'pg', op: 'watch', on: true });
    if (this.asked && !this.info) this.ask();
    if (this.scale !== 1 || this.paused) this.send({ type: 'pg', op: 'time', scale: this.scale, paused: this.paused });
  }
}
