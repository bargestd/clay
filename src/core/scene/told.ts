// What changes of a thing in the scene says so itself: other geometry, another number of copies, corners or matrices written again, whether it casts. three keeps these as plain fields that
// somebody has to look at; the list of everything drawn (./index.ts) looked at every one of them every frame, 0.1 ms at a street and 0.27 in the mall (30 Dec 2026). Here the fields of a
// thing that is in the list are three's prototypes' accessors, and a write to one tells it. A write to what is not in the list costs one comparison, a read nothing.
import * as THREE from 'three';

type Row = { row_?: number };
type Attr = { rows_?: number[]; version: number };
/** the row, and whether it is only that it casts, or does not any more */
let hear: ((row: number, casts: boolean) => void) | null = null;

/** the fields of `P`'s things kept beside themselves, and a write of another value told */
function field(P: object, name: string): void {
  const own = `${name}_`, casts = name === 'castShadow';
  Object.defineProperty(P, name, {
    configurable: true, enumerable: true,
    get(this: Record<string, unknown>) { return this[own]; },
    set(this: Record<string, unknown> & Row, v: unknown) { if (this[own] === v) return; this[own] = v; if (this.row_ !== undefined) hear!(this.row_, casts); },
  });
}
function written(P: object): void {
  const was = Object.getOwnPropertyDescriptor(P, 'needsUpdate')!.set!;
  Object.defineProperty(P, 'needsUpdate', { configurable: true, set(this: Attr, v: boolean) { was.call(this, v); if (v === true && this.rows_ !== undefined) for (const r of this.rows_) hear!(r, false); } });
}

/** from now on `f` is told the row of what changed */
export function tellOf(f: (row: number, casts: boolean) => void): void {
  const first = hear === null; hear = f; if (!first) return;
  for (const P of [THREE.Mesh.prototype, THREE.Line.prototype, THREE.Points.prototype]) field(P, 'geometry');
  field(THREE.Mesh.prototype, 'count'); field(THREE.Object3D.prototype, 'castShadow');
  // (an interleaved attribute hands it on to its buffer: the buffer tells)
  written(THREE.BufferAttribute.prototype); written(THREE.InterleavedBuffer.prototype);
  const set = THREE.BufferGeometry.prototype.setAttribute;
  THREE.BufferGeometry.prototype.setAttribute = function (this: THREE.BufferGeometry & { rows_?: number[] }, ...a: Parameters<typeof set>) { set.apply(this, a); if (this.rows_ !== undefined) for (const r of this.rows_) hear!(r, false); return this; } as typeof set;
}

/** a thing comes into the list: what it was made with before is moved to where it tells. False where it is none of this three's own (it has to be looked at) */
export function tells(o: THREE.Object3D): boolean {
  if (!(o instanceof THREE.Mesh || o instanceof THREE.Line || o instanceof THREE.Points)) return false;
  for (const k of ['geometry', 'count', 'castShadow'] as const) {
    const d = Object.getOwnPropertyDescriptor(o, k); if (!d) continue;
    if (!d.configurable || d.get) return false; delete (o as unknown as Record<string, unknown>)[k]; (o as unknown as Record<string, unknown>)[k] = d.value;
  }
  return true;
}
/** and what its corners, or its copies' places, are read from: told as they are written again */
export function watch(row: number, ...of: (object | null | undefined)[]): void {
  for (const x of of) { if (!x) continue; const a = ((x as { data?: object }).data && (x as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute ? (x as { data: object }).data : x) as { rows_?: number[] }; if (a.rows_ === undefined) a.rows_ = [row]; else if (!a.rows_.includes(row)) a.rows_.push(row); }
}
/** a row is gone, or reads others now */
export function unwatch(row: number, ...of: (object | null | undefined)[]): void {
  for (const x of of) { if (!x) continue; const a = ((x as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute ? (x as { data: object }).data : x) as { rows_?: number[] }, i = a.rows_?.indexOf(row) ?? -1; if (i >= 0) a.rows_!.splice(i, 1); }
}

// --- copies that only cast ---
// A list may hold more copies than the main view draws: first those it shows, then those out of the picture whose shadow falls into it. Said here, so that the boxes are of all of them, and so
// that the pass's own change of the number is not taken for a change of the thing.
type Casts = THREE.InstancedMesh & { casting_?: number; count_?: number };
type Hook = { core_?: boolean };
const put = (o: Casts, n: number): void => { if (Object.prototype.hasOwnProperty.call(o, 'count')) o.count = n; else o.count_ = n; };
/** the first `n` of its copies are drawn into the sun's shadows, whatever `count` says for the main view */
export function castCopies(o: THREE.InstancedMesh, n: number): void {
  const k = o as Casts; if (k.casting_ === n) return; k.casting_ = n; const r = (o as Row).row_; if (r !== undefined) hear?.(r, false);
}
/** a mesh of that kind, once; `before` and `after`: what else is other in its shadow, never where its corners are */
export function castApart(o: THREE.InstancedMesh, before?: () => void, after?: () => void): void {
  const k = o as Casts; let held = 0;
  o.onBeforeShadow = Object.assign(() => { held = k.count; put(k, k.casting_ ?? held); before?.(); }, { core_: true });
  o.onAfterShadow = Object.assign(() => { put(k, held); after?.(); }, { core_: true });
}
/** how many copies any pass draws of it */
export const copiesOf = (o: THREE.InstancedMesh): number => Math.max(o.count, (o as Casts).casting_ ?? 0);
/** whether its shadow is of the thing as it is in the list: one that makes itself another for the pass, and does not say how, casts whatever anybody sees */
export const castsAsIs = (o: THREE.Object3D): boolean => o.onBeforeShadow === THREE.Object3D.prototype.onBeforeShadow || (o.onBeforeShadow as Hook).core_ === true;
