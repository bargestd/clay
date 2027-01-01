// The jets heard (Kobina, 1 Jan 2027: "add the sounds"): real recordings (public/data/v1/sound/jets.mp3 and .json: tools/airport/sounds, cut by tools/mall/sounds.py). Five go on for as long as there is
// something to hear (the flight deck's hum, the fans, the roar outside and in the cabin, the runway under the wheels), each as loud, as fast and as dull as wasm/accra-flight sound.rs says; the rest are one each time something happens.
// Cost: nothing until somebody is at a jet's door; then the file is fetched and decoded once off the main thread. Flown, five going nodes on the browser's audio thread and three numbers set on each a frame.
import { levelOf } from '../game/kit/settings';
import { soundOn } from '../sound/master';
import { EVENT, OUT, type Flying } from './fly';

const GOING = ['hum', 'turbine', 'roar', 'wheels', 'push'] as const, LOUD = [0.9, 0.55, 1.6, 1.3, 1.2] as const;
const ONCE = { start: 0.6, gear: 0.5, flaps: 0.4, touch: 0.9, wreck: 1.1, sign: 0.35 } as const;
type Once = keyof typeof ONCE;
interface Clip { set: string; at: number; long: number; gain: number }
const ROOT = `${import.meta.env.BASE_URL}data/v1/sound/jets`;
interface Going { gain: GainNode; low: BiquadFilterNode; from: AudioBufferSourceNode }
export class JetSounds {
  private ctx: AudioContext | null = null; private out: GainNode | null = null; private pan: StereoPannerNode | null = null; private once: GainNode | null = null; private all: AudioBuffer | null = null; private clips: Clip[] = []; private going: Going[] = [];
  private asked = false; private ran = false; private gear = 1; private flaps = 0; private heard: Float32Array = new Float32Array(0); /** for the checks */ readonly played: string[] = [];
  /** (from a key or a click: the browser lets no sound start before one) */
  wake(): void { if (this.asked) { void this.ctx?.resume(); return; } this.asked = true; const c = this.ctx = new AudioContext({ latencyHint: 'interactive' }); void this.load(c).catch((e: unknown) => console.error('the jets’ sounds', e)); }
  private async load(c: AudioContext): Promise<void> {
    const [list, bytes] = await Promise.all([fetch(`${ROOT}.json`).then((r) => r.json() as Promise<{ clips: Clip[] }>), fetch(`${ROOT}.mp3`).then((r) => r.arrayBuffer())]); this.all = await c.decodeAudioData(bytes); this.clips = list.clips;
    const out = this.out = c.createGain(), pan = this.pan = c.createStereoPanner(); out.gain.value = 0; out.connect(c.destination); pan.connect(out); (this.once = c.createGain()).connect(pan);
    for (const set of GOING) { const q = this.clips.find((x) => x.set === set); if (!q) throw new Error(`no ${set}`); const gain = c.createGain(), low = c.createBiquadFilter(), from = c.createBufferSource(); gain.gain.value = 0; low.type = 'lowpass'; from.buffer = this.all; from.loop = true; from.loopStart = q.at; from.loopEnd = q.at + q.long; from.connect(low).connect(gain).connect(pan); from.start(0, q.at + Math.random() * q.long); this.going.push({ gain, low, from }); }
  }
  /** once a frame while the player is aboard. `inside`: heard from in it; `right`: the ear's right, as three has it */
  frame(f: Flying, e: { x: number; y: number; z: number }, right: readonly [number, number, number], inside: boolean, dt: number): void {
    const c = this.ctx, o = f.out; if (!c || !this.out || !this.all) return; const at = f.core.hear(e.x, e.y, e.z, right[0], right[1], right[2], inside, !f.cold, dt);
    if (!this.heard.byteLength || this.heard.byteOffset !== at) this.heard = f.numbers(at, 17); const h = this.heard, t = c.currentTime;
    this.out.gain.setTargetAtTime(soundOn() ? levelOf('effects') : 0, t, 0.05); this.pan!.pan.setTargetAtTime(h[15] * 0.7, t, 0.05);
    for (let i = 0; i < GOING.length; i++) { const g = this.going[i]; g.gain.gain.setTargetAtTime(h[i * 3] * LOUD[i], t, 0.06); g.from.playbackRate.setTargetAtTime(h[i * 3 + 1], t, 0.06); g.low.frequency.setTargetAtTime(h[i * 3 + 2], t, 0.06); }
    // (what is still sounding as the view changes goes with it)
    this.once!.gain.setTargetAtTime(inside ? 1 : Math.min(1, 30 / Math.max(30, h[16])), t, 0.05); const runs = !f.cold, gear = f.gear ? 1 : 0, flaps = o[OUT.LEVER];
    if (runs !== this.ran) { this.ran = runs; if (runs) { this.play('start'); if (inside) this.play('sign', 2.5); } else if (inside) this.play('sign', 1.5); }
    if (gear !== this.gear) { this.gear = gear; this.play('gear'); } if (Math.abs(flaps - this.flaps) > 0.4) { this.flaps = flaps; if (runs) this.play('flaps'); }
    if (f.happened & EVENT.CRASH) this.play('wreck'); else if (f.happened & EVENT.TOUCH && o[OUT.SPEED] > 20) this.play('touch');
  }
  private play(what: Once, later = 0): void {
    const c = this.ctx!, l = this.clips.filter((q) => q.set === what); if (!l.length) return; if (this.played.push(what) > 40) this.played.shift(); const q = l[(Math.random() * l.length) | 0], s = c.createBufferSource(), g = c.createGain(); s.buffer = this.all; g.gain.value = ONCE[what] * q.gain; s.connect(g).connect(this.once!); s.start(c.currentTime + later, q.at, q.long);
  }
  /** out of it: what goes on dies away, and the audio thread rests */
  hush(): void { const c = this.ctx; if (!c || !this.out) return; this.out.gain.setTargetAtTime(0, c.currentTime, 0.25); this.ran = false; setTimeout(() => { if (this.out!.gain.value < 0.01) void c.suspend(); }, 1500); }
  stats(): Record<string, unknown> { return { state: this.ctx?.state ?? 'none', ready: !!this.all, out: this.out?.gain.value, levels: this.going.map((g) => [+g.gain.gain.value.toFixed(3), +g.from.playbackRate.value.toFixed(2), Math.round(g.low.frequency.value)]), played: this.played }; }
}
