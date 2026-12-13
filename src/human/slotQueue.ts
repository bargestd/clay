// A pooled worker's queue (Adam, 13 Dec 2026). A worker shared by several people (pool.ts) used to answer their
// requests in the one order they came, so a person being made waited behind every other person's poses: at 19 people
// on 4 clothes workers a fit that takes the worker 28 ms waited 0.9 s for its turn (probe, 13 Dec). Now each person
// (slot) has a lane of its own, answered in the order it asked (its state lives in the worker: a pose asked before a
// change of its level is posed at the old level), and among the lanes whatever is not a pose goes first (a load, a
// bake, a fit: the making of someone), then the poses in the order they were asked, the oldest first, so no lane
// starves. One request at a time, as before.

interface Asked { type: string; slot?: number }

export function slotQueue<M extends Asked>(handle: (m: M) => Promise<void>, failed: (m: M, e: unknown) => void, background: ReadonlySet<string>): (m: M) => void {
  /** per slot: its requests, each with the order it came in */
  const lanes = new Map<number, { m: M; n: number }[]>();
  let order = 0, busy = false;

  const next = (): M | null => {
    let bg: { m: M; n: number }[] | null = null;
    for (const lane of lanes.values()) {
      const head = lane[0];
      if (!head) continue;
      // (the making of someone first, the oldest such)
      if (!background.has(head.m.type)) return lane.shift()!.m;
      if (!bg || head.n < bg[0].n) bg = lane;
    }
    return bg ? bg.shift()!.m : null;
  };

  const run = async (): Promise<void> => {
    busy = true;
    for (let m = next(); m; m = next()) {
      try { await handle(m); } catch (e) { failed(m, e); }
      // (an emptied lane let go, so a crowd that comes and goes leaves no lanes behind)
      const s = m.slot ?? 0, lane = lanes.get(s);
      if (lane && !lane.length) lanes.delete(s);
    }
    busy = false;
  };

  return (m: M) => {
    const s = m.slot ?? 0;
    let lane = lanes.get(s);
    if (!lane) lanes.set(s, (lane = []));
    lane.push({ m, n: order++ });
    if (!busy) void run();
  };
}
