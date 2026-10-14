# The JavaScript to wasm boundary

Patterns with code. The crate uses `wasm-bindgen` 0.2.129 with `--target web`; `init()` resolves to the module's
exports, including `memory`.

Contents: what a call costs, state in wasm with a view out, input without a copy, a job's results in one copy, the
worker hand-off, one compile for all workers, counting crossings.

## What a call costs

| Crossing | Cost |
|---|---|
| numbers in, number out | a function call |
| `&[T]` in | `malloc` in wasm, copy the whole array in, call, `free` |
| `Vec<T>` out | copy the whole array out into a new typed array, `free` |
| `&str` / `String` | the same plus UTF-8 transcoding |
| `JsValue`, objects, closures | a handle-table entry per value and a call back into JavaScript per access |

Nothing here is slow once. All of it is slow per entity, per frame.

## State in wasm, one call a frame, a view out

The simulation owns its data for its whole life. JavaScript sends the frame's few numbers and reads the instance
buffer in place.

```rust
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub struct Traffic {
    // structure of arrays, all `cap` long, allocated once
    x: Vec<f32>, y: Vec<f32>, dir_x: Vec<f32>, dir_y: Vec<f32>, speed: Vec<f32>,
    state: Vec<u32>,                 // packed: see bit-tricks.md
    live: u32,
    // what the renderer draws: 8 floats an instance (x, y, z, dir_x, dir_y, length, tint, lights), written in place
    out: Vec<f32>,
}

const OUT_STRIDE: usize = 8;

#[wasm_bindgen]
impl Traffic {
    #[wasm_bindgen(constructor)]
    pub fn new(cap: u32) -> Traffic {
        let n = cap as usize;
        Traffic { x: vec![0.0; n], y: vec![0.0; n], dir_x: vec![1.0; n], dir_y: vec![0.0; n], speed: vec![0.0; n],
                  state: vec![0; n], live: 0, out: vec![0.0; n * OUT_STRIDE] }
    }

    /// One call a frame. Advances every vehicle and writes the visible ones to `out`; returns how many.
    pub fn tick(&mut self, dt: f32, cam_x: f32, cam_y: f32, radius: f32) -> u32 {
        let n = self.live as usize;
        let (x, y, dx, dy, sp) = (&mut self.x[..n], &mut self.y[..n], &self.dir_x[..n], &self.dir_y[..n], &self.speed[..n]);
        for i in 0..n {                                   // no bounds checks: every slice is n long
            x[i] += dx[i] * sp[i] * dt;
            y[i] += dy[i] * sp[i] * dt;
        }
        let r2 = radius * radius;
        let mut k = 0;
        for i in 0..n {
            let (ex, ey) = (x[i] - cam_x, y[i] - cam_y);
            if ex * ex + ey * ey > r2 { continue; }       // squared distance: no sqrt
            let o = &mut self.out[k * OUT_STRIDE..(k + 1) * OUT_STRIDE];
            o[0] = x[i]; o[1] = y[i]; o[3] = dx[i]; o[4] = dy[i];
            k += 1;
        }
        k as u32
    }

    pub fn out_ptr(&self) -> *const f32 { self.out.as_ptr() }
    pub fn out_len(&self) -> u32 { self.out.len() as u32 }
}
```

```ts
import init, { Traffic } from '../wasm/pkg/accra_sim.js';

const wasm = await init({ module_or_path: module });
const sim = new Traffic(q.trafficCap);
let out = new Float32Array(wasm.memory.buffer, sim.out_ptr(), sim.out_len());

function frame(dt: number): void {
  const n = sim.tick(dt, camX, camY, q.trafficRadius);          // the only crossing
  if (out.buffer !== wasm.memory.buffer) {                      // memory grew: the old view is dead
    out = new Float32Array(wasm.memory.buffer, sim.out_ptr(), sim.out_len());
  }
  instances.array.set(out.subarray(0, n * 8));                  // one copy, into the attribute's own array
  instances.addUpdateRange(0, n * 8);
  instances.needsUpdate = true;
  mesh.count = n;
}
```

Notes:

- The capacity is fixed at construction from the preset's cap, so `tick` never allocates and memory never grows
  inside the frame. The view check stays anyway; some other call may grow memory.
- The record written to `out` is the instanced attribute's layout. The shader builds the matrix from position and
  direction: 8 floats cross instead of 16, and JavaScript does no maths per vehicle.
- Do not hold a view across an `await` or a call that may allocate, and never hand one to another thread: it is a
  window onto memory that Rust is free to move.

## Input without a copy

When JavaScript must feed many values each frame, write them into a buffer wasm owns instead of passing a slice.

```rust
#[wasm_bindgen]
impl Culler {
    pub fn in_ptr(&mut self) -> *mut f32 { self.input.as_mut_ptr() }
    /// `count` records were written at `in_ptr`
    pub fn run(&mut self, count: u32) -> u32 { /* reads self.input[..count * STRIDE] */ 0 }
}
```

```ts
const input = new Float32Array(wasm.memory.buffer, culler.in_ptr(), CAP * STRIDE);
input.set(changedRecords);            // or fill it field by field
const visible = culler.run(changedRecords.length / STRIDE);
```

For data that is passed once per job (a pack section), a plain `&[T]` argument is fine: it is one copy of something
that had to be read anyway.

## A job's results in one copy

A generator that returns `Vec<f32>` built with `.clone()` copies twice: once in Rust, once crossing. Export the
pointer and the length, and let JavaScript make the only copy, into the buffer it will transfer.

```rust
#[wasm_bindgen]
impl Mesher {
    pub fn pos_ptr(&self) -> *const f32 { self.mesh.pos.as_ptr() }
    pub fn pos_len(&self) -> u32 { self.mesh.pos.len() as u32 }
}
```

```ts
mesher.clear();
mesher.add(rings, ringLen, verts, params, bytes, ox, oy, quant);          // one call a chunk
// slice() copies out of wasm memory into a buffer of its own: that buffer is what gets transferred
const positions = new Float32Array(wasm.memory.buffer, mesher.pos_ptr(), mesher.pos_len()).slice();
scope.postMessage({ type: 'chunk', positions /* … */ }, [positions.buffer]);
```

Read every output before the next call into the module: `clear()` or `add()` may move or overwrite what the pointer
named.

## The worker hand-off

Workers have their own wasm instance and do not share memory. Results cross by transfer, which moves the buffer
without copying it and leaves the sender's reference empty.

For a per-frame stream of snapshots, two buffers go back and forth so nobody allocates:

```ts
// worker
let spare: ArrayBuffer | null = new ArrayBuffer(CAP * 8 * 4);
function post(n: number): void {
  if (!spare) return;                                   // the main thread still has both: skip this snapshot
  new Float32Array(spare).set(out.subarray(0, n * 8));  // the one copy, out of wasm memory
  scope.postMessage({ type: 'snap', n, t: simTime, buf: spare }, [spare]);
  spare = null;
}
scope.onmessage = (e) => { if (e.data.type === 'back') spare = e.data.buf; };

// main thread
worker.onmessage = (e) => {
  const prev = older; older = newer; newer = e.data;    // keep the last two for interpolation
  if (prev) worker.postMessage({ type: 'back', buf: prev.buf }, [prev.buf]);
};
```

The worker steps the simulation at a fixed rate; the main thread draws a state interpolated between the two newest
snapshots by render time, so the picture is smooth at 120 fps whatever the simulation rate is. Give the worker three
buffers if both snapshots must stay readable while one is in flight.

## One compile for all workers

Each worker calling `init(url)` fetches and compiles the module for itself. A compiled `WebAssembly.Module` can be
posted to a worker, so compile once and instantiate in each:

```ts
// main thread, once
const module = await WebAssembly.compileStreaming(fetch(wasmUrl));
for (const w of workers) w.postMessage({ type: 'init', module /* … */ });

// worker
await init({ module_or_path: msg.module });             // instantiates; no fetch, no compile
```

The browser also caches compiled code for a module fetched with `compileStreaming`, which a later visit reuses. This
matters as the module grows; at 150 KB, measure before changing `initBuildingKernel`.

## Count the crossings

Before finishing, write down how many calls into wasm one frame or one job makes and what each copies. The target
for a per-frame system is one or two calls and one copy out; for a chunk job, one call in and one copy out per
buffer. If either number depends on how many entities there are, the interface is wrong, however fast the Rust is.
