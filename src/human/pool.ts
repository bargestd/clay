// Adam's pool (13 Dec 2026, Kobina: "trying to get as many characters running as possible ... we're not using
// multithreading and multiprocessing at all or enough"): a person's work goes to a few workers shared by the whole
// crowd, not to workers of its own. Until now each person made a body worker, a clothes worker and a hair worker, and
// each body and clothes worker fetched and read the 40 MB pack into a wasm instance of its own (the clothes worker
// twice): 19 people made 104 to 119 workers and 0.7 to 0.9 GB of heap, the machine's 11 cores shared among them all,
// and a person took 7 to 10 s to make (docs/perf/2026-12-13-street19-adam-before.json).
//
// Now a pool holds at most `size` workers of a kind, made as people come (one person, one worker), each worker holding
// many people as slots: the pack read once a worker, every slot's Human a fork of it (wasm Human::fork, the targets
// shared). A person is given the worker with the fewest people, and keeps it for life (its body's state lives there).
// Its requests go as before, each tagged with its slot, and the worker answers them in order, one at a time; the
// replies come back through the worker's one link, which hands each to whichever person asked.
//
// Kinds: the body (src/human/worker.ts) and the clothes (wardrobe/runtime/worker.ts). The window's one person keeps a
// worker of its own (a client made without a pool: slot 0), exactly as before.

/** what a worker answers: every reply carries the id it was asked with */
interface Reply { id: number }

/** one worker's replies, routed to whichever asker the id belongs to */
export class WorkerLink<R extends Reply> {
  private next = 1;
  private readonly wait = new Map<number, (r: R) => void>();
  /** the people (slots) living in this worker */
  people = 0;
  constructor(readonly worker: Worker) {
    worker.onmessage = (ev: MessageEvent<R>) => {
      const f = this.wait.get(ev.data.id);
      if (!f) return;
      this.wait.delete(ev.data.id);
      f(ev.data);
    };
  }
  /** a request, tagged with its slot (0, the worker's only person, untagged as before) */
  ask(m: object, slot: number, transfer: Transferable[] = []): Promise<R> {
    const id = this.next++;
    return new Promise((ok) => {
      this.wait.set(id, ok);
      this.worker.postMessage(slot ? { ...m, id, slot } : { ...m, id }, transfer);
    });
  }
  /** requests asked and not yet answered */
  get inFlight(): number { return this.wait.size; }
}

/** a person's place in a pool: its worker's link and its slot there */
export interface PoolSeat<R extends Reply> { link: WorkerLink<R>; slot: number; leave: () => void }

/** the workers of one kind shared by a crowd */
export class WorkerPool<R extends Reply> {
  private readonly links: WorkerLink<R>[] = [];
  private nextSlot = 1;
  constructor(private readonly make: () => Worker, readonly size: number) {}

  /** a seat for one more person: a new worker while the pool has room, else the one with the fewest people */
  seat(): PoolSeat<R> {
    let link: WorkerLink<R> | null = null;
    if (this.links.length < this.size && (this.links.length === 0 || this.links.every((l) => l.people > 0))) {
      link = new WorkerLink<R>(this.make());
      this.links.push(link);
    } else {
      for (const l of this.links) if (!link || l.people < link.people) link = l;
    }
    const L = link!;
    L.people++;
    const slot = this.nextSlot++;
    let gone = false;
    return { link: L, slot, leave: () => { if (!gone) { gone = true; L.people--; } } };
  }

  /** every worker made now and each sent `load` (then `drop`) on a slot of its own, all at once: the pack is read in
   *  all of them in parallel while the page loads, not one by one as the first people come, each read then a spawn's
   *  wait (13 Dec: 2 s a worker). Resolves when every worker holds its pack */
  async warm(load: object, drop: object = { type: 'drop' }): Promise<void> {
    while (this.links.length < this.size) this.links.push(new WorkerLink<R>(this.make()));
    await Promise.all(this.links.map(async (l) => {
      const slot = this.nextSlot++;
      const r = await l.ask(load, slot) as unknown as { type?: string; message?: string };
      if (r.type === 'error') throw new Error(`a pooled worker could not load: ${r.message}`);
      await l.ask(drop, slot);
    }));
  }

  /** how many workers, and how many people each holds */
  get load(): number[] { return this.links.map((l) => l.people); }

  dispose(): void {
    for (const l of this.links) l.worker.terminate();
    this.links.length = 0;
  }
}

/** how many workers a kind's pool may make: a third of the cores each for the body and the clothes (4 and 4 on an 11
 *  core M3 Pro), leaving the main thread, the GPU process, the hair's and the browser theirs. `?pool=<n>` sets it */
export function poolSize(): number {
  const q = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('pool') : null;
  if (q && Number(q) > 0) return Math.round(Number(q));
  const cores = (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 8;
  return Math.max(2, Math.min(6, Math.round(cores / 3)));
}

/** a pooled person's way to its worker where the replies carry no id of the asker's (the hair's grow worker): every
 *  request goes tagged with its slot, every reply comes back with it, and is handed to the slot's own handler */
export interface RoutedSeat { postMessage(m: object, transfer?: Transferable[]): void; terminate(): void }

/** workers of one kind shared by a crowd whose replies are routed by slot (RoutedSeat) */
export class RoutedPool<R extends { slot?: number }> {
  private readonly links: { worker: Worker; people: number; to: Map<number, (r: R) => void> }[] = [];
  private nextSlot = 1;
  constructor(private readonly make: () => Worker, readonly size: number) {}

  /** a seat for one more person (a new worker while the pool has room and every worker holds someone, else the one
   *  with the fewest), its replies to `onReply` */
  seat(onReply: (r: R) => void): RoutedSeat {
    let L = this.links.length < this.size && this.links.every((l) => l.people > 0) ? null : this.links.reduce((a, b) => (b.people < a.people ? b : a));
    if (!L) {
      const worker = this.make(), to = new Map<number, (r: R) => void>();
      worker.onmessage = (e: MessageEvent<R>) => to.get(e.data.slot ?? 0)?.(e.data);
      L = { worker, people: 0, to };
      this.links.push(L);
    }
    const link = L, slot = this.nextSlot++;
    link.people++;
    link.to.set(slot, onReply);
    let gone = false;
    return {
      postMessage: (m, transfer = []) => { if (!gone) link.worker.postMessage({ ...m, slot }, transfer); },
      terminate: () => { if (gone) return; gone = true; link.worker.postMessage({ type: 'drop', slot }); link.to.delete(slot); link.people--; },
    };
  }

  get load(): number[] { return this.links.map((l) => l.people); }

  dispose(): void {
    for (const l of this.links) l.worker.terminate();
    this.links.length = 0;
  }
}
