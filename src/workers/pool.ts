// Generation worker pool: priority queue per worker, pack affinity (a pack is decompressed once, by one worker),
// a cap on in-flight jobs so priorities stay fresh, and cancellation of jobs the camera no longer needs.
import type { GenBridges, GenChunk, GenDrawnRoadsResult, GenBarriers, GenEdits, GenInit, GenModelResult, GenResponse, GenSculpt, GenZones, GenRamps, GenRoadLooks, LayerKind, GenFlush, GenRoadLive, GenYardShare } from './protocol';
import type { LandmarkMesh } from '../gen/landmark';
import type { EntityBase } from '@sculptor/core/types';

export interface Job { id: number; ci: number; cj: number; file: string; kind: LayerKind; affinity: number; priority: number; stands?: Float32Array }

interface Slot { worker: Worker; queue: Job[]; inFlight: Map<number, Job> }

export class GenPool {
  private slots: Slot[] = [];
  private nextId = 1;
  onResult: (r: GenResponse, job: Job) => void = () => {};
  readonly maxInFlight = 2;

  constructor(readonly size: number) {
    for (let i = 0; i < size; i++) {
      const worker = new Worker(new URL('./gen.worker.ts', import.meta.url), { type: 'module', name: `gen-${i}` });
      const slot: Slot = { worker, queue: [], inFlight: new Map() };
      worker.onmessage = (e: MessageEvent) => {
        const r = e.data as GenResponse | GenDrawnRoadsResult | GenModelResult;
        if (r.type === 'drawnRoads') { this.roadsWaiting.get(r.id)?.(r); this.roadsWaiting.delete(r.id); return; }
        if (r.type === 'model') { this.modelsWaiting.get(r.id)?.(r); this.modelsWaiting.delete(r.id); return; }
        const job = slot.inFlight.get(r.id);
        slot.inFlight.delete(r.id);
        if (job) this.onResult(r, job);
        this.pump(slot);
      };
      worker.onerror = (e) => console.error('gen worker error', e.message);
      this.slots.push(slot);
    }
  }

  init(msg: Omit<GenInit, 'workerIndex'>): void {
    this.slots.forEach((s, i) => s.worker.postMessage({ ...msg, workerIndex: i } satisfies GenInit));
  }

  /** structure zones to every worker (before the road chunks they affect are generated) */
  setZones(msg: GenZones): void {
    for (const s of this.slots) s.worker.postMessage(msg);
  }

  /** the speed ramps' looks to every worker (before the chunks they are in are made again) */
  setRamps(msg: GenRamps): void {
    for (const s of this.slots) s.worker.postMessage(msg);
  }

  /** the looks set on the city's roads to every worker (before the chunks they are in are made again) */
  setRoadLooks(msg: GenRoadLooks): void {
    for (const s of this.slots) s.worker.postMessage(msg);
  }

  private readonly roadsWaiting = new Map<number, (r: GenDrawnRoadsResult) => void>();
  /** the roads drawn in the editor, meshed by the first worker (it loads the road system for it the first time); `look`:
   *  in the city's materials, with road wear */
  drawnRoads(entities: EntityBase[], look?: { city: boolean; wear: boolean }): Promise<GenDrawnRoadsResult> {
    const id = this.nextId++;
    return new Promise((resolve) => {
      this.roadsWaiting.set(id, resolve);
      this.slots[0].worker.postMessage({ type: 'drawnRoads', id, entities, look });
    });
  }

  private readonly modelsWaiting = new Map<number, (r: GenModelResult) => void>();
  /** a model (a GLB in the landmarks' form, under the data root) read into a landmark's parts in its own axes by the
   *  last worker, for the main thread to place (the trains) */
  model(file: string): Promise<LandmarkMesh> {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.modelsWaiting.set(id, (r) => (r.model ? resolve(r.model) : reject(new Error(r.message ?? file))));
      this.slots[this.slots.length - 1].worker.postMessage({ type: 'model', id, file });
    });
  }

  /** the bridges to every worker (before the road chunks they cross are generated, and again after an edit) */
  setBridges(msg: GenBridges): void {
    for (const s of this.slots) s.worker.postMessage(msg);
  }

  /** the editor's live road preview to every worker (before the chunks it changes are generated again) */
  setRoadLive(msg: GenRoadLive): void {
    for (const s of this.slots) s.worker.postMessage(msg);
  }

  /** the editor's sculpting to every worker (before the chunks it touches are generated again) */
  setSculpt(msg: GenSculpt): void {
    for (const s of this.slots) s.worker.postMessage(msg);
  }

  /** the editor's block edits to every worker (before the chunks they touch are generated again) */
  /** every worker forgets the packs it holds (the editor's Reload: they are fetched again as chunks are made) */
  flush(): void {
    for (const s of this.slots) s.worker.postMessage({ type: 'flush' } satisfies GenFlush);
  }

  setEdits(msg: GenEdits): void {
    for (const s of this.slots) s.worker.postMessage(msg);
  }

  /** the barriers the game's crashes bent or knocked out, to every worker (before their wall chunks are made again) */
  setBarriers(msg: GenBarriers): void {
    for (const s of this.slots) s.worker.postMessage(msg);
  }

  /** the yards' plants off or back in every worker (protocol GenYardShare) */
  setYardShare(on: boolean): void {
    for (const s of this.slots) s.worker.postMessage({ type: 'yardShare', on } satisfies GenYardShare);
  }

  submit(job: Omit<Job, 'id'>): Job {
    const j: Job = { ...job, id: this.nextId++ };
    const slot = this.slots[j.affinity % this.slots.length];
    slot.queue.push(j);
    this.pump(slot);
    return j;
  }

  /** Drop a queued job or tell the worker to discard an in-flight one. */
  cancel(job: Job): void {
    const slot = this.slots[job.affinity % this.slots.length];
    const qi = slot.queue.indexOf(job);
    if (qi >= 0) slot.queue.splice(qi, 1);
    else if (slot.inFlight.has(job.id)) slot.worker.postMessage({ type: 'cancel', id: job.id });
  }

  /** Re-sort queues after priorities changed (called by the streaming manager). */
  reprioritize(): void {
    for (const s of this.slots) {
      s.queue.sort((a, b) => a.priority - b.priority);
      this.pump(s);
    }
  }

  get queued(): number { return this.slots.reduce((n, s) => n + s.queue.length, 0); }
  get inFlight(): number { return this.slots.reduce((n, s) => n + s.inFlight.size, 0); }

  private pump(slot: Slot): void {
    while (slot.inFlight.size < this.maxInFlight && slot.queue.length) {
      // a landmark job waits on a download of its own (several MB, a second or more on a slow line): one a worker at
      // most, so its other place stays with the chunk jobs and a run of models cannot hold the city up
      let model = false;
      for (const j of slot.inFlight.values()) if (j.kind === 'landmark' || j.kind === 'nearkit') model = true;
      let best = -1;
      for (let k = 0; k < slot.queue.length; k++) {
        if (model && (slot.queue[k].kind === 'landmark' || slot.queue[k].kind === 'nearkit')) continue;
        if (best < 0 || slot.queue[k].priority < slot.queue[best].priority) best = k;
      }
      if (best < 0) break;
      const job = slot.queue.splice(best, 1)[0];
      slot.inFlight.set(job.id, job);
      const msg: GenChunk = { type: 'chunk', id: job.id, ci: job.ci, cj: job.cj, file: job.file, kind: job.kind, ...(job.stands && { stands: job.stands }) };
      slot.worker.postMessage(msg);
    }
  }
}
