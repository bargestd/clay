/**
 * Audition a sound emitter in the panel, with no audio files to play.
 *
 * The whole class is one object the panel holds for its lifetime, and it owns
 * exactly one `AudioContext`. Two rules govern that context and they are the
 * reason this is a class rather than a handful of functions:
 *
 *  1. **It is created lazily, inside `play()`.** Chrome and Safari refuse to
 *     start a context that was not constructed during a user gesture — a
 *     context built on mount comes up `suspended` and the first Play produces
 *     silence with no error anywhere.
 *  2. **It is closed on unmount.** A context is a handle on a real audio device;
 *     browsers cap them at a handful per page, and a leaked one keeps the tab's
 *     audio thread (and its samples) alive for the life of the document. Dock
 *     tabs mount and unmount every time the author switches panel, so leaking
 *     one per visit exhausts the cap in a single session.
 *
 * Nothing here is allowed to throw into React's render: every entry point is
 * wrapped, and a failure degrades to "the preview did not start" rather than a
 * blank editor. Autoplay policy, an exhausted device, a headless test runner and
 * a browser without Web Audio all land in the same place.
 */
import { hashString } from '@sculptor/math/prng';
import { renderVoiceSamples } from './soundCatalogue';
import type { SoundParams, SoundSourceDef } from './soundCatalogue';

/**
 * Length of the rendered loop.
 *
 * Long enough that the repeat is not obvious (a one-second noise bed is heard as
 * a texture, a three-second one is heard as weather), short enough that
 * rendering it is a few hundred thousand samples rather than millions.
 */
const LOOP_SECONDS = 3;

/** Seconds a non-looping preset is allowed to run before it stops itself. */
const ONE_SHOT_SECONDS = 4;

/**
 * Ramp constant for live parameter changes, in seconds.
 *
 * Every gain and frequency move goes through `setTargetAtTime` rather than a
 * direct assignment: writing an `AudioParam` outright steps it between render
 * quanta, and a stepped gain is a click. 25 ms is under the ear's resolution for
 * a level change and still fast enough to feel like a live slider.
 */
const RAMP = 0.025;

interface Chain {
  source: AudioBufferSourceNode;
  filter: BiquadFilterNode;
  swell: GainNode;
  lfo: OscillatorNode | null;
  lfoDepth: GainNode | null;
  master: GainNode;
}

export class SoundPreview {
  private ctx: AudioContext | null = null;
  private chain: Chain | null = null;
  private muted = false;
  /** The level to return to on unmute — muting writes 0 over the master gain. */
  private volume = 0;
  /** Rendered loops, keyed by preset id — re-rendering 3 s of samples per Play is pointless. */
  private readonly buffers = new Map<string, AudioBuffer>();

  /** True while a preset is sounding (or scheduled to). */
  get playing(): boolean {
    return this.chain !== null;
  }

  /**
   * Start `def` with `params`. Returns false if audio is unavailable for any
   * reason, which the panel surfaces as a hint rather than an exception.
   */
  play(params: SoundParams, def: SoundSourceDef, onEnded?: () => void): boolean {
    try {
      const ctx = this.context();
      if (ctx === null) return false;
      this.stop();
      // A context can still come up suspended even inside a gesture (a
      // background tab, a page that has never had audio). Resuming is a promise
      // we neither need to await nor may let reject unhandled.
      void ctx.resume().catch(() => {});

      const source = ctx.createBufferSource();
      source.buffer = this.buffer(ctx, def);
      source.loop = params.loop;
      source.playbackRate.value = params.pitch;

      const filter = ctx.createBiquadFilter();
      filter.type = def.voice.filter;
      filter.frequency.value = def.voice.hz;
      filter.Q.value = def.voice.q;

      // The swell is an LFO summed onto a gain's *offset*, so the node rests at
      // `1 - depth/2` and travels ±depth/2 around it. Modulating from 1 downward
      // instead would make every gusty preset quieter than a steady one at the
      // same volume setting.
      const swell = ctx.createGain();
      const depth = Math.min(1, Math.max(0, def.voice.swellDepth));
      swell.gain.value = depth > 0 ? 1 - depth / 2 : 1;

      let lfo: OscillatorNode | null = null;
      let lfoDepth: GainNode | null = null;
      if (depth > 0 && def.voice.swellHz > 0) {
        lfo = ctx.createOscillator();
        lfo.frequency.value = def.voice.swellHz;
        lfoDepth = ctx.createGain();
        lfoDepth.gain.value = depth / 2;
        lfo.connect(lfoDepth).connect(swell.gain);
        lfo.start();
      }

      this.volume = params.volume;
      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : params.volume;

      source.connect(filter).connect(swell).connect(master).connect(ctx.destination);
      source.onended = () => {
        // Fires for the one-shot stop below and for `stop()` alike, so the chain
        // is cleared here rather than in each caller.
        this.teardown();
        onEnded?.();
      };
      source.start();
      if (!params.loop) source.stop(ctx.currentTime + ONE_SHOT_SECONDS);

      this.chain = { source, filter, swell, lfo, lfoDepth, master };
      return true;
    } catch {
      this.chain = null;
      return false;
    }
  }

  /**
   * Re-shape what is already playing.
   *
   * Volume, pitch and filter only — the voice's buffer and its LFO rate are
   * fixed for the life of a take, because changing either means re-rendering or
   * re-phasing, and both are audible as a glitch mid-audition. Switching preset
   * is a stop-and-play, which is what the panel does.
   */
  update(params: SoundParams, def: SoundSourceDef): void {
    this.volume = params.volume;
    const ctx = this.ctx;
    const chain = this.chain;
    if (ctx === null || chain === null) return;
    try {
      const now = ctx.currentTime;
      chain.master.gain.setTargetAtTime(this.muted ? 0 : params.volume, now, RAMP);
      chain.source.playbackRate.setTargetAtTime(params.pitch, now, RAMP);
      chain.filter.frequency.setTargetAtTime(def.voice.hz, now, RAMP);
    } catch {
      // A closed or interrupted context; the next Play rebuilds everything.
    }
  }

  /** Silence every preview without losing the transport state. */
  setMuted(muted: boolean): void {
    this.muted = muted;
    const ctx = this.ctx;
    const chain = this.chain;
    if (ctx === null || chain === null) return;
    try {
      chain.master.gain.setTargetAtTime(muted ? 0 : this.volume, ctx.currentTime, RAMP);
    } catch {
      // as above
    }
  }

  stop(): void {
    const chain = this.chain;
    if (chain === null) return;
    try {
      chain.source.onended = null;
      chain.source.stop();
    } catch {
      // already stopped — stopping twice is a DOMException, not a problem
    }
    this.teardown();
  }

  /**
   * Release the audio device. After this the object is inert until the next
   * `play()`, which builds a fresh context — so an author who switches away from
   * the Sound tab and back still gets a working preview.
   */
  dispose(): void {
    this.stop();
    const ctx = this.ctx;
    this.ctx = null;
    this.buffers.clear();
    if (ctx === null) return;
    void ctx.close().catch(() => {});
  }

  private teardown(): void {
    const chain = this.chain;
    if (chain === null) return;
    this.chain = null;
    try {
      chain.lfo?.stop();
      chain.lfo?.disconnect();
      chain.lfoDepth?.disconnect();
      chain.source.disconnect();
      chain.filter.disconnect();
      chain.swell.disconnect();
      chain.master.disconnect();
    } catch {
      // Disconnecting a node that is already detached is harmless.
    }
  }

  private context(): AudioContext | null {
    if (this.ctx !== null) return this.ctx;
    // `AudioContext` is absent in a worker, in Node, and in a browser old enough
    // to have only the prefixed constructor — none of which is worth a polyfill
    // for an editor preview.
    if (typeof AudioContext === 'undefined') return null;
    try {
      this.ctx = new AudioContext();
    } catch {
      this.ctx = null;
    }
    return this.ctx;
  }

  private buffer(ctx: AudioContext, def: SoundSourceDef): AudioBuffer {
    const cached = this.buffers.get(def.id);
    if (cached !== undefined) return cached;
    const buffer = ctx.createBuffer(1, Math.floor(LOOP_SECONDS * ctx.sampleRate), ctx.sampleRate);
    renderVoiceSamples(buffer.getChannelData(0), ctx.sampleRate, def.voice, hashString(def.id));
    this.buffers.set(def.id, buffer);
    return buffer;
  }
}
