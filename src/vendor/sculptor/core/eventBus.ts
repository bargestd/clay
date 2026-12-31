/** Tiny typed pub/sub used for cross-module signals (decoupled from React). */
export type EditorEvents = {
  'terrain:changed': { reason: string };
  /**
   * The world's span or terrain grid changed — `store.resizeWorld` and nothing
   * else.
   *
   * Separate from `terrain:changed`, which every brush stroke fires. Work that
   * is too expensive to redo per stroke but must redo on a resize — the ocean
   * re-fits its grid and re-bakes its coast, and that bake is ~1 s and
   * synchronous — subscribes here instead of diffing `settings.worldSize`.
   */
  'world:resized': { size: number; resolution: number };
  'scene:loaded': { name: string };
  'entity:added': { id: string };
  'entity:removed': { id: string };
  'tool:changed': { tool: string };
};

type Handler<T> = (payload: T) => void;

class EventBus {
  private handlers = new Map<keyof EditorEvents, Set<Handler<any>>>();

  on<K extends keyof EditorEvents>(event: K, fn: Handler<EditorEvents[K]>): () => void {
    let set = this.handlers.get(event);
    if (!set) {
      set = new Set();
      this.handlers.set(event, set);
    }
    set.add(fn);
    return () => set!.delete(fn);
  }

  emit<K extends keyof EditorEvents>(event: K, payload: EditorEvents[K]): void {
    this.handlers.get(event)?.forEach((fn) => fn(payload));
  }
}

export const bus = new EventBus();
