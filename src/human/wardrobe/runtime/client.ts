// The wardrobe worker from the page's side (protocol.ts): requests by id, replies in order; `latest(lane, …)` keeps only
// the newest request of a lane waiting (an outfit edited quickly, a pose played: the stale ones resolve to null).
import type { WardrobeAsk, WardrobeReply } from './protocol';
import { WorkerLink, type PoolSeat } from '../../pool';

export class WardrobeClient {
  readonly worker: Worker;
  private readonly link: WorkerLink<WardrobeReply>;
  /** its slot in a pooled worker (Adam's pool, src/human/pool.ts); 0: a worker of its own, as the window's */
  readonly slot: number;
  private readonly seat: PoolSeat<WardrobeReply> | null;
  private readonly lanes = new Map<string, { busy: boolean; queued: { m: WardrobeAsk; t: Transferable[]; ok: (r: WardrobeReply | null) => void } | null }>();

  /** a worker of its own (`worker`, or one made here), or a seat in a pool's worker */
  constructor(worker?: Worker | PoolSeat<WardrobeReply>) {
    if (worker && 'link' in worker) {
      this.seat = worker;
      this.link = worker.link;
      this.slot = worker.slot;
    } else {
      this.seat = null;
      this.link = new WorkerLink<WardrobeReply>(worker ?? new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }));
      this.slot = 0;
    }
    this.worker = this.link.worker;
  }

  ask(m: WardrobeAsk, transfer: Transferable[] = []): Promise<WardrobeReply> {
    return this.link.ask(m, this.slot, transfer);
  }

  latest(lane: string, m: WardrobeAsk, transfer: Transferable[] = []): Promise<WardrobeReply | null> {
    let l = this.lanes.get(lane);
    if (!l) this.lanes.set(lane, (l = { busy: false, queued: null }));
    const q = l;
    return new Promise((ok) => {
      if (q.busy) { q.queued?.ok(null); q.queued = { m, t: transfer, ok }; return; }
      const run = (job: { m: WardrobeAsk; t: Transferable[]; ok: (r: WardrobeReply | null) => void }) => {
        q.busy = true;
        void this.ask(job.m, job.t).then((r) => {
          job.ok(r);
          const nextJob = q.queued;
          q.queued = null;
          if (nextJob) run(nextJob); else q.busy = false;
        });
      };
      run({ m, t: transfer, ok });
    });
  }

  /** its worker ended; a pooled person's slot freed instead (the worker stays for the others) */
  terminate(): void {
    if (!this.seat) { this.worker.terminate(); return; }
    void this.link.ask({ type: 'drop' }, this.slot);
    this.seat.leave();
  }
}

/** the reply of `type`, or an error */
export function expectReply<T extends WardrobeReply['type']>(r: WardrobeReply, type: T): Extract<WardrobeReply, { type: T }> {
  if (r.type === type) return r as Extract<WardrobeReply, { type: T }>;
  throw new Error(r.type === 'error' ? r.message : `${type}: got ${r.type}`);
}
