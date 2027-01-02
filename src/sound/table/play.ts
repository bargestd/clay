// The sounds table's play buttons (playground/sounds.html): the game's own mixer and bank, told what the game's workers tell it. A row says
// what to play in a word or two (rows.ts `play`), several apart by spaces:
//   crash*0.9        a one-shot of the bus (bus.ts SH), so loud          door~1    with its parameter (a door opened, a horn's kind, a voice in Hz)
//   glass*0.4+0.7    0.7 s after the first                               e:trotro:drive   an engine, idling or pulling away
//   r:reel           what runs on (bus.ts RUN)                           s:rain    one of the ambience's presets    f:flies  x:screech
// What the physics heard of a hit (heard.json) is played as it was, blow by blow. Dev only.
import { Screech } from '../../game/tyres';
import { soundParamsFrom, soundSourceById } from '../../vendor/sculptor/modules/sound/soundCatalogue';
import { SoundPreview } from '../../vendor/sculptor/modules/sound/soundPreview';
import { BusWriter, E, K, R, RUN, SH, type SoundMsg } from '../bus';
import { SoundMixer } from '../mixer';
import type { Heard } from './pairs';

export type Token =
  | { t: 'shot'; kind: number; param: number; strength: number; delay: number }
  | { t: 'engine'; kind: number; drive: boolean }
  | { t: 'run'; what: number }
  | { t: 'preset'; id: string; volume: number }
  | { t: 'flies' } | { t: 'screech' };

/** what a row's `play` says; throws on what it cannot read (tools/sound/tablecheck.mjs runs it over every row) */
export function read(play: string): Token[] {
  return play.split(' ').filter(Boolean).map((w): Token => {
    const [a, b, c] = w.split(':');
    if (a === 'e') { const kind = (K as Record<string, number>)[b]; if (kind === undefined || (c !== 'idle' && c !== 'drive')) throw new Error(`no engine ${w}`); return { t: 'engine', kind, drive: c === 'drive' }; }
    if (a === 'r') { const what = (RUN as Record<string, number>)[b]; if (!what) throw new Error(`nothing runs as ${w}`); return { t: 'run', what }; }
    if (a === 's') { const [id, v = '1'] = b.split('*'); if (!soundSourceById(id)) throw new Error(`no preset ${w}`); return { t: 'preset', id, volume: Number(v) }; }
    if (w === 'f:flies') return { t: 'flies' };
    if (w === 'x:screech') return { t: 'screech' };
    const m = /^([a-z]+)(?:~(-?[\d.]+))?(?:\*([\d.]+))?(?:\+([\d.]+))?$/.exec(w), kind = m && (SH as Record<string, number>)[m[1]];
    if (!m || !kind || m[1] === 'matter') throw new Error(`no sound ${w}`);
    return { t: 'shot', kind, param: Number(m[2] ?? 0), strength: Number(m[3] ?? 1), delay: Number(m[4] ?? 0) };
  });
}

export class TablePlayer {
  private bus: BusWriter | null = null;
  readonly mixer = new SoundMixer(0, 0, 16);
  private readonly preview = new SoundPreview();
  private readonly tyres = new Screech();
  private flies: HTMLAudioElement | null = null;
  private timers: number[] = [];
  private seed = 1;
  private ids = 0;
  /** one-shots written since the page opened */
  shots = 0;

  constructor(private readonly done: () => void) {
    this.mixer.attach({ sound: (m: SoundMsg) => { this.bus = m.sab ? new BusWriter(m.sab, true) : null; } }, true);
  }

  /** the recordings are in and the mixer runs (it starts at the first press on the page) */
  get ready(): boolean { this.mixer.poll(); return !!this.bus && this.mixer.bankIn >= 1; }

  stop(): void {
    for (const t of this.timers) { clearTimeout(t); clearInterval(t); }
    this.timers = [];
    if (this.bus) { this.bus.begin(); this.bus.eng.fill(0); this.bus.runs.fill(0); this.bus.end(); }
    this.preview.stop(); this.tyres.level(0); this.flies?.pause();
  }

  private after(ms: number, f: () => void): void { this.timers.push(window.setTimeout(f, ms)); }
  private shot(kind: number, strength: number, param: number, delay = 0): void {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    this.shots++;
    this.bus?.shot(kind, Math.min(1, strength), 3, 0, this.seed >>> 8, delay, param, 3);
  }

  play(what: string): void {
    this.stop();
    let ms = 1500;
    for (const k of read(what)) {
      if (k.t === 'shot') { this.shot(k.kind, k.strength, k.param, k.delay); ms = Math.max(ms, k.delay * 1000 + 2600); }
      else if (k.t === 'preset') {
        const def = soundSourceById(k.id)!;
        this.preview.play(soundParamsFrom({ sourceId: k.id, ...def.defaults, volume: Math.min(1, def.defaults.volume * 1.2) * k.volume }), def); ms = 5000;
      } else if (k.t === 'flies') { this.flies ??= new Audio(`${import.meta.env.BASE_URL}data/v1/sound/flies.mp3`); this.flies.currentTime = 0; this.flies.volume = 0.6; void this.flies.play().catch(() => {}); ms = 4000; }
      else if (k.t === 'screech') { this.tyres.level(0.8); ms = 1600; }
      else { this.runOn(k); ms = k.t === 'engine' && k.drive ? 9000 : 4000; }
    }
    this.after(ms, () => { this.stop(); this.done(); });
  }

  /** an engine or a reel, written as the game writes it, for a while */
  private runOn(k: Extract<Token, { t: 'engine' | 'run' }>): void {
    const t0 = performance.now(), id = this.ids = (this.ids % 900) + 1;
    const write = (): void => {
      const b = this.bus, t = (performance.now() - t0) / 1000;
      if (!b) return;
      b.begin();
      if (k.t === 'run') { b.runs[R.what] = k.what; b.runs[R.rate] = 1; b.runs[R.level] = 0.6; b.runs[R.dist] = 2; b.runs[R.pan] = 0; }
      else {
        // (a second at rest, then off, as the street's are: its speed, and how fast that grows; the mixer finds the gear)
        const e = b.eng, a = k.drive && t > 1 ? (k.kind === K.truck || k.kind === K.bus ? 1.1 : 2.1) : 0, v = a * Math.max(0, t - 1);
        e[E.id] = id; e[E.kind] = k.kind; e[E.seed] = 1; e[E.speed] = v; e[E.acc] = a; e[E.dist] = 5; e[E.pan] = 0; e[E.radial] = 0; e[E.flags] = 0; e[E.fade] = 1; e[E.rpm] = 0; e[E.gear] = 0;
      }
      b.end();
    };
    write();
    this.timers.push(window.setInterval(write, 33));
  }

  /** a hit, as the physics heard it */
  heard(all: readonly Heard[]): void {
    this.stop();
    let end = 0;
    for (const [ms, set, loud, how, pitch] of all) {
      const at = ms - all[0][0];
      this.after(at, () => this.shot(SH.matter + set, loud / 1000, pitch / 100 + (how & 1 ? 10 : 0)));
      end = Math.max(end, at);
    }
    this.after(end + 1800, () => { this.stop(); this.done(); });
  }
}
