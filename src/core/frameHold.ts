// The render scale that holds the screen's rate (Quality.frameHold; Kobina, 4 Dec 2026: "build the render scale. make
// it togglable"). Most of a frame here is work per pixel (docs/worklog/grounds-session.md, 4 Dec: High at street level
// is about 4 ms + 3.4 ms per million pixels), so the one knob that reaches every pass at once is how many pixels the 3D
// picture is drawn with. This turns that knob: the drawing buffer's pixel ratio moves between the preset's cap
// (`pixelRatioCap`) and its floor (`scaleFloor`) in steps of a tenth, the browser stretches the canvas to the window
// (it already did: 1.75 to the screen's 2), and the HUD, the labels and the editor are DOM over it and stay native.
//
// What it reads, under the screen's cap where a frame interval says only "made the tick" or "missed it":
// - the GPU's own time for a frame: a fence after the last draw, polled about once a millisecond until it signals. On
//   this stack (ANGLE on Metal) that tracks a read that waits for the GPU to within a millisecond (25.3 ms against
//   24.4 at 4.6 M pixels); the timer query does not (perf-measure). One frame in eight is sampled, and the frame
//   before it gets a fence too: a browser lets a frame queue behind the one being drawn, and the time is counted from
//   when that one finished, or the wait for it would be read as this frame's cost (it was: 40 ms for a 20 ms frame).
//   It reads about a tenth over what frames cost back to back, and it is only the cost while the GPU is busy: an
//   Apple GPU with spare time slows itself until it is about 70% busy (measured: a 9.8 ms frame read 11.7 ms at 60 a
//   second and 22.8 ms at 30 a second), so under the cap the reading never falls below about 0.7 of the frame
//   interval however cheap the frame is. So: a reading near the budget is true and sizes a step down; a low reading
//   says only "there may be room", and room is found by trying.
// - frame intervals from the animation frame's own timestamps (whole ticks, no main-thread jitter): the miss rate.
// - the main thread's time for the frame callback: when that is the limit, fewer pixels buy nothing and none are taken.
//   Only believed while the GPU reads low: with the GPU behind, the main thread waits inside the GL calls, and that
//   wait shows as main-thread time (11 to 21 ms a frame on a stand-in that lets frames run ahead, 5 Dec 2026).
// - where no fence time comes back, the frame intervals alone. That same wait makes every poll late, so with the GPU
//   behind every sample was dropped (none in 765 frames) and the scale never moved: Kobina's switch "shows no
//   difference", 5 Dec 2026. The first stand-in held each frame until the GPU was done, so the main thread never
//   waited and this did not show. After 0.6 s with no sample, each second of frames decides: their mean interval with
//   the longest left out (one hitch decides nothing; the GPU behind held frames for 130 ms at a time, and those count).
//   Slow steps down, sized from that interval as if it were the GPU's time (it is at least that); on time for ten
//   seconds tries a notch up, under the same probation and back-off. Once frames are on time the GPU is no longer
//   behind and the fences read again.
//
// What it decides. The budget is one tick of the screen, or two where one cannot be made and two are still 60 a
// second (120 Hz and up), drawn on every second callback so the pacing is even.
// - Down, at once (three samples, under half a second), and only while frames are in fact arriving late or slow: the
//   fence's time a tenth over the budget (or over 96% of it, which takes one notch). The step is sized by
//   a model, a fifth of the time fixed and the rest following the pixels, to land near 80% as read: the largest
//   scale that fits a tick, else the largest that fits two. If it was not enough, the next three samples say so.
// - Up, slowly: after ten seconds with the fence (smoothed over a few seconds) under 78% of the budget and no late
//   frames, one notch up is tried; at half rate, every tick is tried first where the reading says some scale would
//   fit one (the rate comes before the sharpness). If the try goes over within three seconds it is undone; if a step
//   up is taken back within half a minute, the next try of that kind waits twice as long (20 s up to 160 s).
// - Half rate only where the frame is far from a fast screen's tick (frames coming at under two-thirds of its rate):
//   Medium at 114 a second on a 120 Hz stand-in was first put to an even 60, which is worse.
// - Do no harm: if a step down shows the time does not follow the pixels (under a seventh to gain at the lowest
//   scale), or the lowest scale is reached and frames come no faster than where the steps down began (within a
//   tenth), the pixels are not what holds the frame back (a main thread, geometry, another program on the GPU, or a
//   browser that takes frames strictly one at a time, where the GPU slowing itself can eat the whole gain: seen on a
//   stand-in screen, 30 a second at full scale and 19 at the lowest). The scale goes back to where it was and is
//   left alone for a minute, then two, up to ten.
// A change reallocates every render target, so there are few of them and never one smaller than a tenth.
//
// Cost: per frame a clock read and a few compares and, one frame in eight, two fences and about one poll a millisecond
// until it signals (no spin: Atomics.waitAsync where the page is cross-origin isolated, a timer otherwise). Off
// (frameHold 0, the bench and screenshot harness, a page whose frames are not the browser's): the cap, every callback
// drawn, nothing else runs.

export interface FrameHoldHost {
  gl: WebGL2RenderingContext;
  /** the highest pixel ratio now: the preset's cap by the screen's own */
  cap(): number;
  /** the lowest the preset allows */
  floor: number;
  /** resize the drawing buffer and every target to this pixel ratio */
  apply(ratio: number): void;
}

export interface FrameHoldStatus {
  on: boolean;
  /** the drawing buffer's pixel ratio now, and the most it may be */
  ratio: number;
  cap: number;
  /** the screen's rate and the rate held (0 until measured) */
  screenHz: number;
  holdHz: number;
  /** the GPU's time for a frame (ms, the last samples' median), the main thread's, and the budget they are held to */
  gpuMs: number;
  cpuMs: number;
  budgetMs: number;
  /** what it is doing, in words (the perf overlay and the Debug panel show it) */
  note: string;
}

interface WaitAsync { waitAsync(a: Int32Array, i: number, v: number, ms: number): { async: boolean; value: Promise<string> } }

const STEP = 0.9;            // a notch: a tenth less across, 19% fewer pixels
const GOAL = 0.8;            // the share of the budget a frame is meant to take, give or take a notch
const LAND = 0.72;           // a step down is sized to land here by the model: a busy GPU's reading (what the step is
                             // sized from) is the bare cost, and the same frame reads a tenth or more over that
                             // once the GPU has time between frames, so this lands near GOAL as read
const OVER = 0.96;           // the fence's time above this share of the budget: down
const UP_BELOW = 0.78;       // under this share for ten seconds: a step up is tried (a GPU with spare time reads ~0.7)
const FIXED = 0.2;           // the share of the GPU's time taken as not following the pixels, when sizing a step down
                             // (measured at street level on High: 0.15 to 0.2 at 4.6 to 7 M pixels; taken low, the
                             // step comes out a little short and the next three samples take another)
const MISSING = 0.35;        // the share of frames late that counts as missing the rate
const SAMPLE_EVERY = 8;      // frames between fences
const SETTLE = 3;            // samples after a change before anything is decided
const UP_WAIT = 10000;       // ms with room before a step up
const PROBATION = 3000;      // ms after a step up in which going over means it failed
const HELD = 30000;          // ms a step up must last to count as having held
const LATE_POLL = 3;         // ms between two polls above which the sample is dropped (a long task sat between them);
                             // twice that where the polls are a timer's, which the browser holds to 4 ms
const BLIND_AFTER = 600;     // ms with no sample after which the frame intervals decide
const BLIND_WINDOW = 1000;   // ms of frames each of their decisions is taken over

export class FrameHold {
  /** the screen's tick (ms), measured by `probe` callbacks drawn nothing in; 0 = not yet */
  private tick = 0;
  private probe = 0;
  private probeAt = 0;
  private probeLast = 0;
  private probeStart = 0;
  private readonly probed = new Float32Array(12);
  /** 1 = every callback drawn, 2 = every second one */
  private div = 1;
  private readonly notches: number[] = [];
  private n = 0;
  private capNow = 0;
  /** a change decided by a sample, applied at the next frame's start: [notch, div], -1 = none */
  private nextN = -1;
  private nextDiv = 1;
  private pinned = 0;

  private lastDraw = 0;
  private frameNo = 0;
  private missRate = 0;
  private cpu = 0;

  /** the sampled frame's fence and when its submission ended; the fence of the frame before it, and when that was
   *  seen finished (0: by the time the sampled frame was handed over) */
  private fence: WebGLSync | null = null;
  private fenceAt = 0;
  private fenceA: WebGLSync | null = null;
  private aAt = 0;
  private pollAt = 0;
  private polls = 0;
  private readonly wait: Int32Array | null;
  private readonly native = nativeFrames();
  private readonly g = new Float32Array(3);
  private gN = 0;                         // samples since the last change
  private slow = 0;                       // the samples smoothed over about three seconds (steps up go by this)
  private upAt = 0;                       // when the last step up was applied
  private changedAt = 0;
  /** tries: no step up in scale before `noUpUntil`, none back to every tick before `noFastUntil`; each failure
   *  doubles its wait */
  private noUpUntil = 0;
  private backoff = 20000;
  private noFastUntil = 0;
  private fastBackoff = 20000;
  private undoN = -1;                     // where to go back to if a try fails, while on probation
  private undoDiv = 1;
  private quietUntil = 0;
  /** the frame interval (ms, smoothed); where a run of steps down began and the interval there; no step down before
   *  `noDownUntil` (the last run bought nothing) */
  private iv = 0;
  private epN = -1;
  private epDiv = 1;
  private epIv = 0;
  /** the last reading that was over, and the notch it was taken at, inside a run of steps down (-1: none) */
  private overN = -1;
  private overE = 0;
  private noDownUntil = 0;
  private giveUp = 60000;
  /** when the last sample came, when the intervals last decided, and whether they are deciding now (no fence time) */
  private lastSample = 0;
  private ivAt = 0;
  private blind = false;
  /** the frames since the window began (every one under a second, long ones too): count, summed intervals, longest,
   *  late ones; and the last window's mean interval (the longest left out) and late share */
  private wN = 0;
  private wSum = 0;
  private wMax = 0;
  private wMiss = 0;
  private ivWin = 0;
  private lateWin = 0;

  private readonly st: FrameHoldStatus = { on: false, ratio: 0, cap: 0, screenHz: 0, holdHz: 0, gpuMs: 0, cpuMs: 0, budgetMs: 0, note: 'off' };

  constructor(private readonly host: FrameHoldHost, private on: boolean) {
    // (a sleeping poll needs shared memory; without it a timer, which the browser holds to 4 ms after a few)
    const iso = typeof SharedArrayBuffer !== 'undefined' && typeof (Atomics as unknown as Partial<WaitAsync>).waitAsync === 'function'
      && (globalThis as unknown as { crossOriginIsolated?: boolean }).crossOriginIsolated === true;
    this.wait = iso ? new Int32Array(new SharedArrayBuffer(4)) : null;
    this.build();
    this.n = 0;
    if (on) this.askProbe(0);
  }

  /** measure the screen's tick over the next callbacks once `ms` have passed with no further ask */
  private askProbe(ms: number): void { this.probeAt = performance.now() + ms; if (this.probeAt <= 0) this.probeAt = 1e-3; }

  get enabled(): boolean { return this.on; }

  /** the switch (the Debug panel): off puts the cap back and draws every callback */
  setEnabled(v: boolean): void {
    if (v === this.on) return;
    this.on = v;
    this.pinned = 0;
    this.reset(performance.now());
    // (a fresh start: nothing held over from before the switch)
    this.noUpUntil = this.noFastUntil = this.noDownUntil = 0;
    this.backoff = this.fastBackoff = 20000;
    this.giveUp = 60000;
    if (v) this.askProbe(0); else { this.probe = 0; this.probeAt = 0; this.div = 1; this.nextN = 0; this.nextDiv = 1; }
  }

  /** the page came back into view (another tab, another screen): the tick is measured again and the long interval is
   *  no sample. Nothing where the frames are a timer's. */
  shown(): void {
    if (!this.on || !this.native) return;
    this.askProbe(600);
    this.quietUntil = performance.now() + 1500;
    this.lastDraw = 0;
  }

  /** a fixed pixel ratio, whatever the frame costs (look checks at one scale); 0 lets go */
  pin(ratio: number): void {
    this.pinned = ratio > 0 ? Math.min(this.capNow, Math.max(0.25, ratio)) : 0;
    if (this.pinned) { this.host.apply(this.pinned); this.div = 1; } else { this.nextN = this.n; this.nextDiv = this.div; this.host.apply(this.notches[this.n]); }
    this.reset(performance.now());
  }

  /** the window changed size or screen: the cap and the tick may both have changed */
  resized(): void {
    const r = this.pinned || this.notches[this.n];
    this.build();
    // (the notch nearest the scale it had)
    let best = 0;
    for (let k = 1; k < this.notches.length; k++) if (Math.abs(this.notches[k] - r) < Math.abs(this.notches[best] - r)) best = k;
    this.n = best;
    if (!this.pinned) this.host.apply(this.on ? this.notches[best] : this.capNow);
    this.reset(performance.now());
    if (this.on) this.askProbe(600);
  }

  /** First thing in a frame callback, with the animation frame's own time. True: draw nothing this callback (the tick
   *  is being measured, or this is the callback between two frames at half the screen's rate). */
  skip(time: number): boolean {
    if (!this.on && this.nextN < 0) return false;
    // (a hidden page's frames come a pair every two seconds: no probe starts there)
    if (this.probeAt > 0 && time >= this.probeAt && this.probe === 0 && !(this.native && document.hidden)) { this.probeAt = 0; this.probe = 12; this.probeLast = 0; this.probeStart = time; }
    if (this.probe > 0) {
      if (this.probeLast > 0) this.probed[12 - this.probe] = time - this.probeLast;
      this.probeLast = time;
      if (--this.probe === 0) {
        // The median of the eleven intervals. Not the shortest: the browser's own frames come on whole ticks, but
        // their timestamps jitter (in the app's browser pane, 5 Dec 2026: 14.7 to 18.6 ms round a 16.67 ms tick, the
        // shortest of eleven 14.7 to 16.4, the median 16.66 to 16.99 every time), and a tick read short made every
        // frame look late. A timer's frames (the look-check page) jitter more, and the median does for them too. Not
        // a measurement: one that took over a second (a page that gets no frames to speak of, a long stall) or gave
        // nothing between 2.5 and 100 ms. Asked again in two seconds.
        const m = this.probed.subarray(1, 12).sort()[5];
        if (m > 2.5 && m < 100 && time - this.probeStart < 1000 && !(this.native && document.hidden)) { this.tick = m; this.quietUntil = Math.max(this.quietUntil, time + 500); this.lastSample = time; }
        else this.askProbe(2000);
        if (this.div === 2 && this.tick * 2 > 17.5) { this.nextN = this.n; this.nextDiv = 1; }
      }
      return true;
    }
    if (this.div === 2 && time - this.lastDraw < this.tick * 1.5) return true;
    if (this.nextN >= 0) {
      const k = this.nextN;
      this.nextN = -1;
      if (!this.pinned && (k !== this.n || this.nextDiv !== this.div || !this.on)) {
        const r = this.on ? this.notches[k] : this.capNow;
        this.n = this.on ? k : 0;
        this.div = this.on ? this.nextDiv : 1;
        this.host.apply(r);
        this.changedAt = this.lastSample = time;
        this.gN = 0; this.missRate = 0;
        this.win();
      }
    }
    // (a frame that took more than its budget and a third: a miss)
    if (this.tick > 0 && this.lastDraw > 0) {
      const d = time - this.lastDraw, b = this.tick * this.div;
      if (d < b * 6) { this.missRate += ((d > b * 1.35 ? 1 : 0) - this.missRate) * 0.06; this.iv = this.iv > 0 ? this.iv + (d - this.iv) * 0.1 : d; }
      if (d < 1000) { this.wN++; this.wSum += d; if (d > this.wMax) this.wMax = d; if (d > b * 1.35) this.wMiss++; }
    }
    this.lastDraw = time;
    return false;
  }

  /** Last thing in a frame that was drawn: the callback's own time (ms), and whether the frame is one to learn nothing
   *  from (still loading, a streaming pass, a covered or frozen view). */
  end(cpuMs: number, noisy: boolean): void {
    if (!this.on) return;
    this.cpu += (cpuMs - this.cpu) * 0.08;
    // (no fence time for a while: the frame intervals decide, four times a second)
    if (!noisy && !this.pinned && this.tick > 0) {
      const now = performance.now();
      if (now - this.lastSample > BLIND_AFTER && now - this.ivAt >= 250 && !(this.native && document.hidden)) this.byInterval(now);
    }
    if (this.fence) return;                                   // one sample at a time
    const gl = this.host.gl;
    if (noisy || this.pinned || this.tick === 0 || gl.isContextLost()) { this.dropA(); return; }
    const k = ++this.frameNo % SAMPLE_EVERY;
    if (k === SAMPLE_EVERY - 1) {
      this.dropA();
      this.fenceA = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      return;
    }
    if (k !== 0 || !this.fenceA) return;
    this.fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    this.fenceAt = this.pollAt = performance.now();
    this.aAt = 0;
    this.polls = 0;
    this.arm();
  }

  status(): FrameHoldStatus {
    const s = this.st, b = this.tick * this.div;
    s.on = this.on;
    s.ratio = this.pinned || (this.on ? this.notches[this.n] : this.capNow);
    s.cap = this.capNow;
    s.screenHz = this.tick > 0 ? Math.round(1000 / this.tick) : 0;
    s.holdHz = b > 0 ? Math.round(1000 / b) : 0;
    s.gpuMs = this.gN ? this.recent() : 0;
    s.cpuMs = this.cpu;
    s.budgetMs = b;
    if (!this.on) s.note = 'off';
    else if (this.pinned) s.note = `scale pinned at ${s.ratio.toFixed(2)}`;
    else if (!b) s.note = 'measuring the screen';
    else {
      const slow = this.iv > b * 1.04 || this.missRate > 0.15;
      const short = this.blind ? this.ivWin > b * 1.04 || this.lateWin > 0.15 : this.gN >= SETTLE && this.recent() > b * OVER && slow;
      const cpuBound = !this.blind && this.gN >= SETTLE && this.cpu > b * GOAL && this.recent() < b * GOAL;
      s.note = `scale ${s.ratio.toFixed(2)} of ${s.cap.toFixed(2)}, holding ${s.holdHz} of ${s.screenHz} Hz`
        + (cpuBound ? ' (the processor is the limit)'
          : short && performance.now() < this.noDownUntil ? ' (below it; fewer pixels did not help, so none are taken)'
            : short && this.n === this.notches.length - 1 ? ' (below it at the lowest scale)' : '')
        + (this.blind ? ', going by frame times (no GPU timings come back)' : '');
    }
    return s;
  }

  // ------------------------------------------------------------------------------------------------------------------

  /** the notches from the cap down to the floor, each a tenth less across; the floor itself is the last */
  private build(): void {
    const cap = this.host.cap(), floor = Math.min(cap, this.host.floor);
    this.capNow = cap;
    this.notches.length = 0;
    for (let r = cap; r > floor * 1.04; r *= STEP) this.notches.push(r);
    this.notches.push(floor);
    if (this.n >= this.notches.length) this.n = this.notches.length - 1;
  }

  private reset(now: number): void {
    this.gN = 0; this.missRate = 0; this.changedAt = now;
    this.undoN = -1; this.upAt = 0; this.epN = -1; this.overN = -1; this.quietUntil = now + 1500; this.lastDraw = 0;
    this.lastSample = now; this.blind = false;
    this.win();
  }

  private win(): void { this.wN = this.wSum = this.wMax = this.wMiss = 0; }

  private arm(): void {
    if (this.wait) {
      const r = (Atomics as unknown as WaitAsync).waitAsync(this.wait, 0, 0, 1);
      if (r.async) { void r.value.then(this.poll); return; }
    }
    setTimeout(this.poll, 1);
  }

  private dropA(): void { if (this.fenceA) { this.host.gl.deleteSync(this.fenceA); this.fenceA = null; } }

  private readonly poll = (): void => {
    const f = this.fence;
    if (!f) return;
    const gl = this.host.gl, now = performance.now();
    if (gl.isContextLost()) { this.fence = this.fenceA = null; return; }
    // (a fence's state changes between tasks, never inside one: what is seen now happened since the last poll, and is
    // taken as halfway)
    const at = (this.pollAt + now) * 0.5, gap = now - this.pollAt;
    this.pollAt = now;
    let both = false;
    if (this.fenceA && gl.getSyncParameter(this.fenceA, gl.SYNC_STATUS) === gl.SIGNALED) {
      this.dropA();
      // (seen finished on the first poll: done by the time this frame was handed over, near enough)
      if (this.polls > 0) { this.aAt = at; both = true; }
    }
    this.polls++;
    if (this.fenceA || gl.getSyncParameter(f, gl.SYNC_STATUS) !== gl.SIGNALED) {
      if (now - this.fenceAt > 400) { gl.deleteSync(f); this.fence = null; this.dropA(); return; }      // (a stall: not a sample)
      this.arm();
      return;
    }
    gl.deleteSync(f);
    this.fence = null;
    // not a sample: switched off or settling, a hidden page, a long task between the two polls, or both frames seen
    // finished at once (no telling where one ended and the other began)
    if (!this.on || now < this.quietUntil || (this.native && document.hidden) || gap > (this.wait ? LATE_POLL : LATE_POLL * 2) || both) return;
    this.sample(Math.max(0.1, at - Math.max(this.fenceAt, this.aAt)), now);
  };

  private recent(): number {
    const g = this.g, c = Math.min(this.gN, 3);
    if (c === 1) return g[0];
    if (c === 2) return Math.max(g[0], g[1]);
    return Math.max(Math.min(g[0], g[1]), Math.min(Math.max(g[0], g[1]), g[2]));        // the median of three
  }

  /** pixels at notch k against notch j */
  private px(k: number, j: number): number { const r = this.notches[k] / this.notches[j]; return r * r; }

  /** the GPU's time at notch k, from `e` ms at notch j and a fixed part `f` */
  private predict(e: number, j: number, k: number, f: number): number { return f + (e - f) * this.px(k, j); }

  private sample(ms: number, now: number): void {
    this.lastSample = now;
    this.blind = false;
    this.win();
    this.g[this.gN % 3] = ms;
    this.slow += (ms - this.slow) * Math.max(0.04, 1 / (this.gN + 1));       // (the plain mean of the first 25)
    this.gN++;
    if (this.gN < SETTLE || this.nextN >= 0) return;
    const b = this.tick * this.div, N = this.notches.length, e = this.recent();
    const dMax = this.tick * 2 <= 17.5 ? 2 : 1;
    // (the main thread's time is believed only while the GPU reads low: a GPU behind makes the main thread wait inside
    // the GL calls, and that wait is counted as its time)
    const cpuBound = this.cpu > b * GOAL && e < b * GOAL;
    const missing = this.missRate > MISSING;
    // Half rate is for a frame that is far from a fast screen's tick: frames coming at under two-thirds of its rate
    // (80 a second at 120 Hz). Nearer than that, uneven frames at 100 a second beat even ones at 60.
    const far = this.div < dMax && this.iv > this.tick * 1.5;
    // the main thread cannot make a fast screen's tick: every second one, evenly (fewer pixels would buy nothing)
    if (missing && cpuBound && far) { this.undoN = -1; this.noFastUntil = now + this.fastBackoff; this.change(this.n, dMax); return; }
    // Nothing is taken unless frames are in fact arriving late or slow: a high reading with every frame on time is
    // this GPU idling at a slower speed (Low at 120 a second read 7 to 11 ms of an 8.3 ms tick with no frame late; High
    // wandered between 76% and 96% at one scale).
    // Over plainly: frames slow and the fence a tenth past the budget; the step is sized by the model. Over by less
    // (the fence past 96%, frames late) takes one notch, and so do frames late with the fence between 80% and 96%: the
    // sea on its own device, the page's compositing. Late with the fence under 80%: the cause is not the pixels.
    const slow = this.iv > b * 1.04 || this.missRate > 0.15;
    const measured = slow && e > b * 1.1;
    const late = e > b * OVER ? this.missRate > 0.15 : e > b * GOAL && missing;
    if (measured || late) { this.over(e, this.iv, now, measured, far, dMax, LAND); return; }
    this.held(now);
    if (now - this.changedAt < UP_WAIT || this.missRate > 0.1) return;
    const worst = Math.max(this.slow, e);
    // Back to every tick, before any more sharpness. At half rate the GPU has spare time and slows itself, so its time
    // here is only an upper bound on the cost: where even that bound fits a tick at some scale, go there (in practice
    // from the cap or a notch under it, with room: a scene that became much cheaper). Not tried blind: on a screen
    // where every tick is out of reach that would be a second of soft, uneven frames every few minutes for nothing.
    // Not for a main thread that could not keep up.
    if (this.div === 2 && now >= this.noFastUntil && this.cpu <= this.tick * 0.7 && worst < b * UP_BELOW) {
      const f = worst * FIXED;
      for (let k = 0; k < N; k++) {
        if (this.predict(worst, this.n, k, f) <= this.tick * LAND) { this.attempt(k, 1); return; }
      }
    }
    // one notch up
    if (this.n > 0 && now >= this.noUpUntil && !cpuBound && worst < b * UP_BELOW) { this.attempt(this.n - 1, this.div); this.upAt = now; }
  }

  /** No fence time has come back for a while (the GPU behind, see the top): each second of frames decides, from the
   *  last change or sample on. Their mean interval with the longest left out (a change's own reallocation, a hitch)
   *  is over or not, and stands in for the GPU's time when a step is sized: it is at least that, often a tick more,
   *  so the step lands at or under the scale that fits and the steps up find the rest. On time for ten seconds: a
   *  notch up, on probation. Never back from half rate to every tick (see `sample`). */
  private byInterval(now: number): void {
    this.ivAt = now;
    if (this.nextN >= 0 || now < this.quietUntil || this.wSum < BLIND_WINDOW || this.wN < 8) return;
    const e = (this.wSum - this.wMax) / (this.wN - 1), late = this.wMiss / this.wN;
    this.win();
    this.blind = true;
    this.ivWin = e; this.lateWin = late;
    const b = this.tick * this.div;
    const dMax = this.tick * 2 <= 17.5 ? 2 : 1;
    const far = this.div < dMax && e > this.tick * 1.5;
    if (e > b * 1.04 || late > 0.15) { this.over(e, e, now, e > b * 1.1, far, dMax, GOAL); return; }
    this.held(now);
    if (this.n > 0 && now - this.changedAt >= UP_WAIT && now >= this.noUpUntil && late < 0.03 && e <= b * 1.02) { this.attempt(this.n - 1, this.div); this.upAt = now; }
  }

  /** Frames are over: down, sized from `e` (the GPU's time, or the frame interval when blind) to land at `land` of the
   *  budget when `measured`, else one notch; `iv` is the frame interval now. A try on probation is undone instead; the
   *  do-no-harm checks are here. */
  private over(e: number, iv: number, now: number, measured: boolean, far: boolean, dMax: number, land: number): void {
    if (now < this.noDownUntil) return;
    const b = this.tick * this.div, N = this.notches.length;
    // a try that failed: back to where it was, and longer before the next of its kind
    if (this.undoN >= 0 && now - this.changedAt < PROBATION) {
      if (this.undoDiv !== this.div) { this.noFastUntil = now + this.fastBackoff; this.fastBackoff = Math.min(320000, this.fastBackoff * 2); }
      else { this.noUpUntil = now + this.backoff; this.backoff = Math.min(160000, this.backoff * 2); }
      this.change(this.undoN, this.undoDiv);
      this.undoN = -1;
      this.upAt = 0;
      return;
    }
    this.undoN = -1;
    // (a step up taken back before it had held: the next waits longer)
    if (this.upAt > 0 && now - this.upAt < HELD) { this.noUpUntil = now + this.backoff; this.backoff = Math.min(160000, this.backoff * 2); }
    this.upAt = 0;
    if (this.n === N - 1 && !far) {
      // The lowest scale and still over. If frames come no faster than where these steps down began, fewer pixels
      // are not buying anything: back there, and left alone for a while (longer each time).
      if (this.epN >= 0 && now - this.changedAt > 2000 && iv > this.epIv * 0.9) this.back(now);
      return;
    }
    // (where this run of steps down began, and the frame interval there)
    if (this.epN < 0) { this.epN = this.n; this.epDiv = this.div; this.epIv = iv; this.overN = -1; }
    if (!measured) {
      if (this.n < N - 1) this.change(this.n + 1, this.div);
      else { this.noFastUntil = now + this.fastBackoff; this.change(this.n, dMax); }
      return;
    }
    // The part of the time that does not follow the pixels: a fifth, until two fence readings in a row are over at two
    // scales (both a busy GPU's, so both the bare cost) and say what it is here. Frame intervals come in whole ticks
    // and would say nothing true about it: blind, always the fifth.
    let share = FIXED;
    if (this.blind) this.overN = -1;
    else {
      if (this.overN >= 0 && this.overN < this.n) {
        const p = this.px(this.n, this.overN), fl = (e - this.overE * p) / (1 - p);
        if (Number.isFinite(fl)) share = Math.min(0.97, Math.max(0.1, fl / e));
      }
      this.overN = this.n; this.overE = e;
    }
    const f = e * share;
    // the largest scale that fits a tick
    for (let k = this.n + 1; k < N; k++) {
      if (this.predict(e, this.n, k, f) <= b * land) { this.change(k, this.div); return; }
    }
    // none does. Far from a fast screen's tick: the largest that fits two ticks, every second one drawn.
    if (far) {
      this.noFastUntil = now + this.fastBackoff;                    // (every tick was just found out of reach)
      for (let k = 0; k < N; k++) {
        if (this.predict(e, this.n, k, f) <= this.tick * dMax * land) { this.change(k, dMax); return; }
      }
      this.change(N - 1, dMax);
      return;
    }
    // Otherwise the lowest scale, for what it gains; where that is under a seventh (the frame here does not follow
    // the pixels: Medium at street level, a main thread near its limit), nothing is taken and what was is put back.
    if (this.predict(e, this.n, N - 1, f) > e * 0.85) { if (this.epN !== this.n || this.epDiv !== this.div) this.back(now); else { this.noDownUntil = now + this.giveUp; this.giveUp = Math.min(600000, this.giveUp * 2); this.epN = -1; } return; }
    this.change(N - 1, this.div);
  }

  /** Frames are not over: a run of steps down that worked ends, a try past its probation has held. */
  private held(now: number): void {
    if (this.epN >= 0) { this.epN = -1; this.overN = -1; this.giveUp = 60000; }
    if (this.undoN >= 0 && now - this.changedAt >= PROBATION) {
      if (this.undoDiv !== this.div) this.fastBackoff = 20000;
      this.undoN = -1;
    }
    if (this.upAt > 0 && now - this.upAt >= HELD) { this.backoff = 20000; this.upAt = 0; }
  }

  /** fewer pixels bought nothing: back to where the steps down began, and no more of them for a while */
  private back(now: number): void {
    this.noDownUntil = now + this.giveUp;
    this.giveUp = Math.min(600000, this.giveUp * 2);
    this.change(this.epN, this.epDiv);
    this.epN = -1;
    this.overN = -1;
  }

  /** a change that is undone if the frame goes over within the probation */
  private attempt(k: number, d: number): void { this.undoN = this.n; this.undoDiv = this.div; this.change(k, d); }

  /** applied at the next frame's start */
  private change(k: number, d: number): void { this.nextN = k; this.nextDiv = d; }
}

/** true where animation frames are the browser's own (a look-check or occlusion page drives them from a timer: there
 *  the intervals say nothing and the scale is left at the cap) */
export function nativeFrames(): boolean {
  try { return /\[native code\]/.test(Function.prototype.toString.call(globalThis.requestAnimationFrame)); } catch { return true; }
}
