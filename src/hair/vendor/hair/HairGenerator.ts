import type { HairAsset } from './generate';
import type { GroomOp, GuideLines } from './groom';
import { resolveStyle, type StyleSettings } from './settings';
import { styleById } from './styles';
import type { ScalpConfig } from '../head/scalp';
import type { SdfGrid } from '../head/sdfGrid';
import type { GenerateResponse, WorkerRequest } from './worker';

/** A generated (and groomed) hairstyle plus its guide polylines, for picking and editing. */
export interface GeneratedHair extends HairAsset {
  lines: GuideLines;
}

interface Job {
  styleId: string;
  scalp: ScalpConfig;
  edits: GroomOp[];
  settings: StyleSettings;
  key: string;
  resolve: (a: GeneratedHair | null) => void;
  reject: (e: Error) => void;
}

const jobKey = (styleId: string, scalp: ScalpConfig, edits: readonly GroomOp[], settings: StyleSettings) =>
  `${styleId}|${JSON.stringify(scalp)}|${JSON.stringify(settings)}|${edits.length}|${edits[0]?.id ?? 0}|${edits[edits.length - 1]?.id ?? 0}`;

/**
 * Generates hairstyles in a Web Worker. One request is in flight at a time; while it
 * runs, newer requests replace each other (a brush stroke only needs its latest state),
 * and superseded requests resolve to null. Recent results are cached.
 */
export class HairGenerator {
  private worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  private cache = new Map<string, GeneratedHair>();
  private running: Job | null = null;
  private queued: Job | null = null;
  private nextId = 1;

  /** positions: the head mesh (roots are sampled on its vertices). field: its distance field, for collision. */
  constructor(positions: Float32Array, field: SdfGrid) {
    const init: WorkerRequest = {
      type: 'init',
      positions,
      field: { min: [field.min[0], field.min[1], field.min[2]], cell: field.cell, dims: [field.nx, field.ny, field.nz], values: field.values },
    };
    this.worker.postMessage(init);
    this.worker.onmessage = (e: MessageEvent<GenerateResponse>) => this.finish(e.data);
  }

  generate(styleId: string, scalp: ScalpConfig, edits: readonly GroomOp[] = [], settings: StyleSettings = {}): Promise<GeneratedHair | null> {
    const key = jobKey(styleId, scalp, edits, settings);
    const hit = this.cache.get(key);
    if (hit) {
      // A cached result still supersedes any queued request.
      this.queued?.resolve(null);
      this.queued = null;
      return Promise.resolve(hit);
    }
    return new Promise((resolve, reject) => {
      const job: Job = { styleId, scalp, edits: edits.slice(), settings: JSON.parse(JSON.stringify(settings)) as StyleSettings, key, resolve, reject };
      if (this.running) {
        this.queued?.resolve(null);
        this.queued = job;
      } else this.start(job);
    });
  }

  /** True while the worker is busy or has work queued. */
  get busy(): boolean {
    return this.running !== null;
  }

  private start(job: Job) {
    this.running = job;
    const req: WorkerRequest = { type: 'generate', id: this.nextId++, styleId: job.styleId, scalp: job.scalp, edits: job.edits, settings: job.settings };
    this.worker.postMessage(req);
  }

  private finish(r: GenerateResponse) {
    const job = this.running;
    this.running = null;
    const next = this.queued;
    this.queued = null;
    if (next) this.start(next);
    if (!job) return;
    const style = styleById(r.styleId);
    if (r.error || !r.lods || !r.lines || !style) {
      job.reject(new Error(r.error ?? 'generation failed'));
      return;
    }
    // The same resolved style the worker grew, for the renderer's scalp layer and shells.
    const asset: GeneratedHair = { style: resolveStyle(style, job.settings), lods: r.lods, lines: r.lines, guides: r.guides ?? 0, millis: r.millis ?? 0 };
    this.cache.set(job.key, asset);
    while (this.cache.size > 8) this.cache.delete(this.cache.keys().next().value!);
    job.resolve(asset);
  }
}
