// The waypoint: where the player is going, one at a time (local m: x east, y north). Game logic sets it with
// `waypoint.set(x, y, name)` and listens with `waypoint.subscribe`; the player sets it with K on the view (the point
// under the mouse, the screen's centre in the game), with Route to in the search, and with a click on the full-screen
// map (M). The minimap finds the road route to it, draws it in yellow-green, follows the player along it, finds it
// again when they leave it, and says when they arrive (src/ui/minimap.ts); the waypoint is then cleared.
// `__accra.waypoint` is this, for scripts.

export interface Waypoint { x: number; y: number; name?: string }
/** the route to the waypoint as the minimap last found it: whether there is one, its length and what is left (m) */
export interface WaypointRoute { ok: boolean; length: number; left: number }
/** why listeners are told: a waypoint set, cleared, arrived at, or its route found or shortened */
export type WaypointEvent = 'set' | 'cleared' | 'arrived' | 'route';
type Listener = (w: Waypoint | null, why: WaypointEvent) => void;

class WaypointStore {
  private w: Waypoint | null = null;
  private r: WaypointRoute | null = null;
  private readonly fns = new Set<Listener>();

  get(): Waypoint | null { return this.w; }
  /** the route to it (null: not found yet, or no minimap to find it) */
  get route(): WaypointRoute | null { return this.r; }

  set(x: number, y: number, name?: string): void {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    this.w = name ? { x, y, name } : { x, y };
    this.r = null;
    this.emit('set');
  }

  clear(why: 'cleared' | 'arrived' = 'cleared'): void {
    if (!this.w) return;
    this.w = null;
    this.r = null;
    this.emit(why);
  }

  /** told whenever it changes; returns the call that stops it */
  subscribe(fn: Listener): () => void {
    this.fns.add(fn);
    return () => this.fns.delete(fn);
  }

  /** (the minimap's) the route found, or what is left of it */
  routed(r: WaypointRoute): void {
    if (!this.w) return;
    this.r = r;
    this.emit('route');
  }

  private emit(why: WaypointEvent): void {
    for (const f of this.fns) f(this.w, why);
  }
}

export const waypoint = new WaypointStore();
