// What one hears of a station's doors, gates and counters: the mall's own recordings (public/data/v1/sound/mall.mp3 and .json, tools/mall/sounds.py), only the few it needs of them.
//
// Cost: nothing until somebody first walks near one; then the file is fetched and decoded once off the main thread, the clips kept (about 1 MB) and the rest let go. A sound is one node, played by the browser's audio thread.
import { soundOn } from '../sound/master';

const SETS = { slide_open: 0.5, slide_shut: 0.5, push: 0.4, latch: 0.45, scan: 0.35, paid: 0.4, cash: 0.45, bell: 0.4 } as const;
export type Heard = keyof typeof SETS;
/** what StationWork tells of, by its number */
export const TOLD: readonly Heard[] = ['slide_open', 'slide_shut', 'push', 'latch'];
const ROOT = `${import.meta.env.BASE_URL}data/v1/sound/mall`, RATE = 32000;
export class StationSounds {
  private ctx: AudioContext | null = null; private readonly clips = new Map<Heard, { b: AudioBuffer; gain: number }[]>(); private asked = false;
  /** (from a key or a click: the browser lets no sound start before one) */
  wake(): void { if (this.asked) { void this.ctx?.resume(); return; } this.asked = true; const c = this.ctx = new AudioContext({ latencyHint: 'interactive' }); void this.load(c).catch(() => {}); }
  private async load(c: AudioContext): Promise<void> {
    const list = await fetch(`${ROOT}.json`).then((r) => (r.ok && r.headers.get('content-type')?.includes('json') ? r.json() as Promise<{ clips: { set: string; at: number; long: number; gain: number }[] }> : null)); if (!list) return;
    const bytes = await fetch(`${ROOT}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : null)); if (!bytes) return; const all = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(bytes), from = all.getChannelData(0);
    for (const q of list.clips) { if (!(q.set in SETS)) continue; const b = c.createBuffer(1, Math.max(1, Math.round(q.long * RATE)), RATE); b.copyToChannel(from.subarray(Math.round(q.at * RATE), Math.round((q.at + q.long) * RATE)), 0); const l = this.clips.get(q.set as Heard); if (l) l.push({ b, gain: q.gain }); else this.clips.set(q.set as Heard, [{ b, gain: q.gain }]); }
  }
  /** one of them, `far` metres off, to the left or right (-1 to 1) */
  play(what: Heard, far = 0, side = 0, loud = 1): void {
    const c = this.ctx, l = this.clips.get(what); if (!c || !l || !soundOn()) return; const level = (SETS[what] * loud) / (1 + (far / 3) ** 2); if (level < 0.004) return;
    const q = l[(Math.random() * l.length) | 0], s = c.createBufferSource(), g = c.createGain(), p = c.createStereoPanner(); s.buffer = q.b; s.playbackRate.value = 0.97 + Math.random() * 0.06; g.gain.value = level * q.gain; p.pan.value = side * 0.8; s.connect(g).connect(p).connect(c.destination); s.start(); s.onended = () => p.disconnect();
  }
}
let one: StationSounds | null = null;
/** the city's one: its stations and the hero's house share the recordings */
export const doorSounds = (): StationSounds => one ??= new StationSounds();
