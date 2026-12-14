// The accra-human worker from the page's side: one worker, requests by id, replies in order (protocol.ts).
// `latest(lane, …)` is for streams where only the newest request matters (a slider's live sets, a drag's re-bakes):
// while one request of a lane is in flight, a newer one waits in its place, and any it replaces resolve to null.
import type { HumanReply, HumanRequest } from './protocol';
import { WorkerLink, type PoolSeat } from './pool';
// (the page's `?lazykeys` answered to the body workers: lazyKeys.ts)
import './lazyKeys';

/** a request without its id (Omit over each member of the union) */
export type Ask = HumanRequest extends infer R ? (R extends unknown ? Omit<R, 'id'> : never) : never;

export class HumanClient {
  readonly worker: Worker;
  private readonly link: WorkerLink<HumanReply>;
  /** its slot in a pooled worker (Adam's pool, pool.ts); 0: a worker of its own, as the window's */
  readonly slot: number;
  private readonly seat: PoolSeat<HumanReply> | null;
  private readonly lanes = new Map<string, { busy: boolean; queued: { m: Ask; ok: (r: HumanReply | null) => void } | null }>();

  /** a worker of its own (`worker`, or one made here), or a seat in a pool's worker */
  constructor(worker?: Worker | PoolSeat<HumanReply>) {
    if (worker && "link" in worker) {
      this.seat = worker;
      this.link = worker.link;
      this.slot = worker.slot;
    } else {
      this.seat = null;
      this.link = new WorkerLink<HumanReply>(worker ?? new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }));
      this.slot = 0;
    }
    this.worker = this.link.worker;
  }

  ask(m: Ask, transfer: Transferable[] = []): Promise<HumanReply> {
    return this.link.ask(m, this.slot, transfer);
  }

  /** the newest request of `lane` only: a request replaced while it waited resolves to null */
  latest(lane: string, m: Ask): Promise<HumanReply | null> {
    let l = this.lanes.get(lane);
    if (!l) this.lanes.set(lane, (l = { busy: false, queued: null }));
    const q = l;
    return new Promise((ok) => {
      if (q.busy) {
        q.queued?.ok(null);
        q.queued = { m, ok };
        return;
      }
      const run = (job: { m: Ask; ok: (r: HumanReply | null) => void }) => {
        q.busy = true;
        void this.ask(job.m).then((r) => {
          job.ok(r);
          const nextJob = q.queued;
          q.queued = null;
          if (nextJob) run(nextJob);
          else q.busy = false;
        });
      };
      run({ m, ok });
    });
  }

  /** its worker ended; a pooled person's slot freed instead (the worker stays for the others) */
  terminate(): void {
    if (!this.seat) { this.worker.terminate(); return; }
    void this.link.ask({ type: 'drop' }, this.slot);
    this.seat.leave();
  }
}

/** the reply, or an error for an 'error' or an unexpected type */
export function expect<T extends HumanReply['type']>(r: HumanReply, type: T): Extract<HumanReply, { type: T }> {
  if (r.type === type) return r as Extract<HumanReply, { type: T }>;
  throw new Error(r.type === 'error' ? r.message : r.type === 'refused' ? `refused: ${r.report.refused}` : `${type}: got ${r.type}`);
}
