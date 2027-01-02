// The radio of the vehicle the player drives (Kobina, 1 Jan 2027: "find some songs but also allow me (i.e a player in the game's settings) to load my locally owned
// ones"). Its stations run on the clock whether or not anybody listens (stations.ts); the player's own songs are one station more (library.ts). One song is streamed at a
// time, two while one laps over the next, through two filters that make it the car's: whole from the driver's eyes, a little duller and quieter with the camera behind,
// only its bass through shut doors from beside it, more with one open. It goes down a little under the horn and in a crash, stands still with the game, dies with the
// battery. A motorbike, a bicycle, a quad and a small craft have none; the fishing boat has (ride.ts). What it shows is face.ts.
//
// Cost (perf-gate): a comparison a frame; ten times a second, in a vehicle, a look at its record and a few comparisons. Off, or on foot away from the car: no stream, and
// its audio graph suspended. Nothing at all (no table, no list, no wasm) until the player is first in a vehicle that has one.
import type { Camera } from 'three';
import { frozen } from '../../core/freeze';
import type { GameMode } from '../../game/game';
import type { GameKit } from '../../game/kit';
import { onLevels, onSetting, radioLevel, setSetting, setting } from '../../game/kit/settings';
import { falloffGain } from '../../vendor/sculptor/modules/sound/soundCatalogue';
import { hiss } from '../../wasm/radio/accra_radio';
import { onSoundOn, soundOn } from '../master';
import { Deck } from './deck';
import { face, shows } from './face';
import { library } from './library';
import { Passing } from './passing';
import { BESIDE, rideOf, type Ride } from './ride';
import { kernel, loadStations, MINE, songAt, Station, type Song } from './stations';

const KEY = 'accra.radio';
/** how it sounds: what gets through (Hz) and how loud, from the driver's eyes, with the camera behind, from beside it with the doors shut and with one wide open */
const HEARD = { eyes: [18000, 1], behind: [5600, 0.64], shut: [150, 0.6], open: [3800, 0.9] } as const;
/** the radio of a car left standing plays on for so long (s) */
const LEFT_ON = 45;
/** fetched so long before it begins (s) */
const AHEAD = 8;

interface On { station: Station; n: number; song: Song; began: number; ends: number }

export class Radio {
  private own: Station[] = [];
  private mine: Station | null = null;
  private asked = false;
  /** both lists have come */
  private here = false;
  private ctx: AudioContext | null = null;
  private decks: Deck[] = [];
  private k = 0;
  private low: BiquadFilterNode[] = [];
  private level: GainNode | null = null; private under: GainNode | null = null; private pan: StereoPannerNode | null = null;
  private burst: AudioBuffer | null = null;
  /** seconds the clock has stood while the game did */
  private stood = 0;
  private at = 0;
  private slot = -1;
  private out = 0;
  private ride: Ride | null = null;
  private was = { inside: false, body: 1, cut: 0, gain: -1, side: 0 };
  private cur: On | null = null;
  /** the song the decks are to play, and whether they do */
  private told = '';
  private running = false;
  private stops = 0;
  private turn = 0;
  private fails = 0;
  /** the stream looked at against the clock not before then (page ms), and how often a song may be put right */
  private even = 0; private evens = 0;
  private again = 0;
  private ducked = 0;
  /** a turn of the dial is heard until then (page ms) */
  private turned = 0;
  private chosen = (() => { try { return localStorage.getItem(KEY) ?? ''; } catch { return ''; } })();
  /** the radio of a trotro or a taxi passing */
  private readonly passing: Passing;

  /** `passing`: how far off the street's radios are heard (m; Quality.radioPassing; 0: not at all). `kit`: the game's panels, whose page
   *  "music" has the player's songs put into it. `table`: the stations' list, for a check */
  constructor(private readonly o: { camera: Camera; passing: number; kit?: GameKit; table?: string }) {
    this.passing = new Passing(o.camera, o.passing);
    if (o.kit) pageIn(o.kit);
    onLevels(() => { this.was.gain = -1; });
    onSetting('radio.on', () => { this.cur = null; });
    onSetting('radio.order', () => this.order());
    onSoundOn(() => { this.was.gain = -1; });
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.rest(); });
  }

  /** switched on: what the player last had it at, kept with their settings */
  get on(): boolean { return setting('radio.on') > 0; }
  /** the stations there are, in the dial's order */
  get dial(): Station[] { return this.mine ? [...this.own, this.mine] : this.own; }
  get station(): Station | null { const d = this.dial; return d.find((s) => s.id === this.chosen) ?? d[0] ?? null; }
  /** what is playing, for the page and the checks */
  get now(): { station: string; title: string; artist: string; from: number; playing: boolean } | null {
    const c = this.cur, d = this.decks[this.k];
    return c && { station: c.station.id, title: c.song.title, artist: c.song.artist, from: this.clock() - c.began, playing: !!d && this.running && !d.el.paused && d.song === this.told };
  }
  /** s since 1970, less what the game has stood still */
  clock(): number { return Date.now() / 1000 - this.stood; }

  /** once a frame */
  update(game: GameMode | null): void {
    const t = performance.now();
    if (t - this.at < 100) return;
    this.step(rideOf(game, this.o.camera, this.slot), frozen(), t);
  }

  /** ten times a second: the vehicle it is in, and whether the game stands still */
  step(ride: Ride | null, still: boolean, t = performance.now()): void {
    const dt = Math.min(1, (t - this.at) / 1000);
    this.at = t;
    if (still) { this.stood += dt; this.rest(); this.passing.rest(); return; }
    if (this.ctx?.state === 'running' && !this.running && !this.stops && !this.passing.active) void this.ctx.suspend();
    this.passing.step(this.audio, this.own, this.running && !!ride?.inside);
    if (!ride) { this.slot = -1; this.ride = null; this.was.inside = false; if (this.running || this.stops) this.silence(0.5); return; }
    // (a car left with its radio on plays on a little)
    if (ride.inside) { this.slot = ride.slot; this.out = 0; } else if ((this.out += dt) > LEFT_ON || !this.running) { this.slot = -1; if (this.running || this.stops) this.silence(1.5); return; }
    this.ride = ride;
    if (!this.asked) { this.asked = true; void this.fetch(); }
    if (!this.here) return;
    const into = ride.inside && !this.was.inside, w = this.was;
    w.inside = ride.inside;
    if (ride.horn) this.duck(0.35, 0.2); else if (ride.body < w.body - 0.012) this.duck(0.5, 0.7);
    w.body = ride.body;
    const s = this.station;
    if (!s || !this.on || !ride.alive) {
      const is = !ride.alive || !this.on ? 'off' : 'none';
      if (face.card.is !== is || into) this.card(is, into && is === 'none');
      this.cur = null;
      if (this.running || this.stops) this.silence(ride.alive ? 0.3 : 0.12);
      return;
    }
    // what the station plays now, known whether or not it can be heard
    const c = this.clock();
    // (the dial still turning: the noise first)
    if (t < this.turned) return;
    if (!this.cur || this.cur.station !== s || c >= this.cur.ends) this.follow(s, c, into);
    else if (into) shows({}, true);
    this.sound(ride, t);
  }

  /** the next station (1) or the one before (-1); from off, the one it was at. False: nobody is in a vehicle with a radio */
  tune(by: 1 | -1 = 1): boolean {
    if (!this.ride?.inside || !this.ride.alive) return false;
    const d = this.dial;
    if (!d.length) { if (this.here) this.card('none', true); return true; }
    if (!this.on) { setSetting('radio.on', 1); this.pick(this.station!.id); return true; }
    this.pick(d[(d.indexOf(this.station!) + by + d.length) % d.length].id);
    return true;
  }
  /** a station by its name */
  pick(id: string): void {
    this.chosen = id;
    try { localStorage.setItem(KEY, id); } catch { /* private window */ }
    this.cur = null; this.told = ''; this.turn++;
    this.fails = this.again = 0;
    this.turned = performance.now() + 380;
    const s = this.station;
    if (s) shows({ is: 'tuning', name: s.row.name, freq: s.band, colour: s.row.colour, song: '', artist: '', began: 0, long: 0, volume: -1 }, true);
    this.noise();
  }
  /** off, or on again; what it is now */
  toggle(): boolean {
    if (!this.ride?.inside || !this.ride.alive) return false;
    const on = !this.on;
    setSetting('radio.on', +on);
    if (on && this.station) this.pick(this.station.id); else this.card(on ? 'none' : 'off', true);
    return on;
  }
  /** louder or softer by `by` (a tenth a press), shown for a moment */
  volume(by: number): boolean {
    if (!this.ride?.inside || !this.ride.alive) return false;
    setSetting('volume.radio', setting('volume.radio') + by);
    shows({ volume: setting('volume.radio') }, true);
    return true;
  }
  /** one of the player's own songs, now, from its beginning */
  play(file: string): void {
    const n = this.mine?.row.tracks.findIndex((s) => s.file === file) ?? -1;
    if (n < 0) return;
    setSetting('radio.on', 1);
    this.mine!.hold(n, 0, this.clock());
    this.pick(MINE);
  }
  /** the next of the player's own songs, or the one before (a station on the air cannot be moved on) */
  skip(by: 1 | -1): void { if (this.station?.mine) { this.station.skip(by, this.clock()); this.pick(MINE); } }

  /** softer by `by` (0 .. 1) for `s` seconds: a horn, a crash */
  duck(by: number, s: number): void {
    if (!this.ctx || !this.running) return;
    const g = this.under!.gain, t = this.ctx.currentTime;
    if (t + s < this.ducked) return;
    this.ducked = t + s;
    g.cancelScheduledValues(t); g.setTargetAtTime(1 - by, t, 0.03); g.setTargetAtTime(1, t + s, 0.25);
  }

  /** The radio of somebody else's vehicle, heard faintly passing: at (x, y, z) (three.js), `kind` 'trotro' or 'taxi', `key` a number that stays its own. Told again a few
   *  times a second while it is near; a second without it and it is gone. One at a time: another key takes the place of the first */
  outside(x: number, y: number, z: number, kind: 'trotro' | 'taxi', key: number): void { if (this.airs) this.passing.hear(x, y, z, kind, key); }
  /** how many stations are on the air; asked for the first time, their list is fetched */
  get airs(): number { if (!this.asked) { this.asked = true; void this.fetch(); } return this.own.length; }

  /** its streams, for the checks */
  get streams(): number { return this.decks.reduce((n, d) => n + +(d.song !== '' && !d.el.paused), 0) + this.passing.streams; }
  get context(): AudioContext | null { return this.ctx; }

  private async fetch(): Promise<void> {
    const [own] = await Promise.all([loadStations(this.o.table), library.open().catch(() => { /* (no database: no songs of theirs) */ })]);
    if (library.songs.length) await kernel();
    this.own = own;
    library.onChange(() => this.order());
    this.order();
    this.here = true;
  }

  /** the player's songs as they are now, on their station: one that plays plays on */
  private order(): void {
    const songs = library.songs, shuffled = setting('radio.order') === 0, c = this.clock();
    if (!this.asked) return;
    if (!songs.length) { if (this.mine) { if (this.cur?.station === this.mine) this.cur = null; this.mine.free(); this.mine = null; } return; }
    if (!this.mine) this.mine = new Station({ id: MINE, name: 'My music', freq: 'Your songs', style: '', colour: '#7fb4ff', seed: 20270101, every: 0, tracks: songs, jingles: [] }, shuffled);
    else this.mine.change(songs, shuffled, c);
    const a = this.cur?.station === this.mine ? this.mine.at(c) : null;
    if (a && a.song.file === this.cur!.song.file) { this.cur!.n = a.n; this.cur!.ends = c + a.left; } else if (this.cur?.station === this.mine) this.cur = null;
  }

  private follow(s: Station, c: number, up: boolean): void {
    const a = s.at(c);
    if (!a) return;
    this.cur = { station: s, n: a.n, song: a.song, began: c - a.from, ends: c + a.left };
    const r = s.row;
    // (`began` by the page's own clock: what draws it knows no other)
    shows({ is: 'on', name: r.name, freq: s.band, colour: r.colour, song: a.n < 0 ? r.style : a.song.title, artist: a.song.artist, began: Date.now() - a.from * 1000, long: a.n < 0 ? 0 : a.song.seconds * 1000, volume: -1 }, up);
  }

  private card(is: 'off' | 'none', up: boolean): void {
    shows({ is, name: is === 'off' ? 'Radio off' : 'No stations yet', freq: '', colour: '#8a929b', song: is === 'off' ? '' : 'Add your own songs in Settings', artist: '', began: 0, long: 0, volume: -1 }, up);
  }

  // ---- the sound
  /** the graph, made and running: the passing radio's too */
  private readonly audio = (): AudioContext => { const c = this.graph(); if (c.state !== 'running') void c.resume(); return c; };
  private graph(): AudioContext {
    if (this.ctx) return this.ctx;
    const c = this.ctx = new AudioContext();
    this.low = [0, 1].map(() => { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.6; f.frequency.value = 150; return f; });
    this.level = c.createGain(); this.level.gain.value = 0;
    this.under = c.createGain(); this.pan = c.createStereoPanner();
    this.low[0].connect(this.low[1]).connect(this.level).connect(this.under).connect(this.pan).connect(c.destination);
    this.decks = [new Deck(c, this.low[0]), new Deck(c, this.low[0])];
    for (const d of this.decks) { d.onEnd = () => this.ended(d); d.onFail = () => this.failed(d); }
    return c;
  }

  private sound(r: Ride, t: number): void {
    const loud = soundOn() ? radioLevel() : 0;
    if (loud <= 0) { if (this.running || this.stops) this.silence(0.2); return; }
    const c = this.audio(), cur = this.cur;
    this.stops = 0;
    if (!cur) return;
    const key = `${cur.station.id}/${cur.song.file}/${Math.round(cur.began)}`, first = !this.running;
    this.running = true;
    // how it is heard from here
    const w = this.was, o = r.door * r.door, near = r.inside ? 1 : falloffGain(r.far, 2, BESIDE) ** 2, [f, g] = r.inside ? (r.eyes ? HEARD.eyes : HEARD.behind) : [HEARD.shut[0] * (HEARD.open[0] / HEARD.shut[0]) ** o, HEARD.shut[1] + (HEARD.open[1] - HEARD.shut[1]) * o];
    const gain = loud * g * near, now = c.currentTime;
    if (Math.abs(f / w.cut - 1) > 0.02 || first) { w.cut = f; for (const l of this.low) l.frequency.setTargetAtTime(f, now, 0.12); }
    if (Math.abs(gain - w.gain) > 0.004 || first) { w.gain = gain; this.level!.gain.setTargetAtTime(gain, now, first ? 0.25 : 0.1); }
    if (Math.abs(r.side - w.side) > 0.02) { w.side = r.side; this.pan!.pan.setTargetAtTime(r.side * 0.8, now, 0.1); }
    // the song the station is at, on the deck
    const d = this.decks[this.k];
    if (key !== this.told) { if (t > this.again) { const lap = this.told !== '' && this.told.startsWith(`${cur.station.id}/`) && !first; this.told = key; void this.begin(cur, key, lap); } return; }
    if (d.song !== key) return;
    if (d.el.paused && !d.el.ended) { d.seek(this.clock() - cur.began); d.play(); d.fade(1, 0.3); }
    // (a stream that began late, the sound card waking or the network slow: put where the station is, a few times a song at most)
    else if (this.evens < 3 && t > this.even && c.state === 'running' && d.el.readyState > 2 && !d.el.seeking && d.el.seekable.length && Math.abs(this.clock() - cur.began - d.el.currentTime) > 0.35) { this.evens++; this.even = t + 4000; d.seek(this.clock() - cur.began, 0.3); }
    // (the next one's first bytes, before it is due)
    const left = cur.ends - this.clock(), b = this.decks[this.k ^ 1];
    if (left < AHEAD && left > 0.5 && !b.song.startsWith('>')) { const a = cur.station.at(cur.ends + 0.01); if (a) { b.empty(); b.song = '>'; void this.source(cur.station, a.song).then((src) => { if (src && b.song === '>' && this.cur === cur) { b.load(`>${a.song.file}`, src, () => 0); } }); } }
  }

  private async source(s: Station, song: Song): Promise<string | Blob | null> { return s.mine ? library.blob(song.file) : songAt(song.file); }

  /** a song onto the other deck: `lap`, the one before it runs out under it */
  private async begin(cur: On, key: string, lap: boolean): Promise<void> {
    const my = ++this.turn, was = this.decks[this.k], d = this.decks[(this.k ^= 1)];
    was.fade(0, lap ? 1.4 : 0.06);
    if (d.song === `>${cur.song.file}`) { d.song = key; d.seek(this.clock() - cur.began); } else {
      d.empty();
      const src = await this.source(cur.station, cur.song);
      if (my !== this.turn) return;
      d.song = key;
      if (!src) { this.failed(d); return; }
      d.load(key, src, () => this.clock() - cur.began);
    }
    d.play();
    this.evens = 0; this.even = performance.now() + 150;
    d.level.gain.cancelScheduledValues(0); d.level.gain.value = lap ? 1 : 0;
    // (after a turn of the dial, out of the noise)
    if (!lap) d.fade(1, 0.35);
    setTimeout(() => { if (my === this.turn && was.song) was.empty(); }, lap ? 1600 : 250);
  }

  /** a song that ended before the station thought so: the next one (within the lap the clock brings it) */
  private ended(d: Deck): void {
    const c = this.cur;
    if (!c || d !== this.decks[this.k] || d.song !== this.told || c.ends - this.clock() < 2) return;
    this.fails = 0;
    c.station.skip(1, this.clock()); this.cur = null;
  }

  /** a song that cannot be had: the next, and after a few in a row a rest */
  private failed(d: Deck): void {
    const c = this.cur;
    if (!c || d.song !== this.told) { if (d.song.startsWith('>')) d.song = ''; return; }
    d.song = '';
    const waits = c.station.mine && library.locked;
    shows({ song: waits ? 'Allow your folder again in Settings' : c.station.mine ? `Cannot play ${c.song.title}` : 'No signal', artist: '', began: 0, long: 0 }, true);
    this.again = performance.now() + (waits || ++this.fails > 4 ? 20000 : 1500);
    setTimeout(() => { if (this.cur === c) { if (!waits) c.station.skip(1, this.clock()); this.cur = null; this.told = ''; } }, waits ? 20000 : 1400);
  }

  /** the noise between two stations */
  private noise(): void {
    const c = this.ctx;
    if (!c || c.state !== 'running' || !this.running) return;
    this.decks[this.k].fade(0, 0.05);
    if (!this.burst) { const s = hiss(Math.round(c.sampleRate * 0.62), c.sampleRate, 905); this.burst = c.createBuffer(1, s.length, c.sampleRate); this.burst.copyToChannel(s as Float32Array<ArrayBuffer>, 0); }
    const n = c.createBufferSource(), g = c.createGain(); g.gain.value = 0.3;
    n.buffer = this.burst; n.connect(g).connect(this.low[0]); n.start();
    n.onended = () => { n.disconnect(); g.disconnect(); };
  }

  /** the sound down in `s` seconds, then no stream and no graph running */
  private silence(s: number): void {
    const c = this.ctx;
    if (!c) return;
    if (this.running) { this.running = false; this.stops = this.at + s * 1000 + 250; this.was.gain = -1; const g = this.level!.gain; g.cancelScheduledValues(c.currentTime); g.setTargetAtTime(0, c.currentTime, s / 3); return; }
    if (this.at < this.stops) return;
    this.stops = 0; this.told = ''; this.turn++;
    for (const d of this.decks) { d.empty(); d.level.gain.value = 0; }
  }

  /** the game stands still: so do the streams */
  private rest(): void {
    if (this.ctx?.state !== 'running') return;
    for (const d of this.decks) if (!d.el.paused) d.el.pause();
    this.level!.gain.cancelScheduledValues(0); this.was.gain = -1;
    void this.ctx.suspend();
  }
}

/** the player's songs into the settings' page "music" each time it is opened (its box called "songs"), and out again when it is shut */
function pageIn(kit: GameKit): void {
  let out: (() => void) | null = null, root: Element | null = null;
  kit.onShown(() => {
    if (!kit.showing('music')) { out?.(); out = null; root = null; return; }
    if (root?.isConnected) return;
    void import('./page').then(({ songsIn }) => {
      // (the panels' own code may be on its way the first time)
      const look = (n: number): void => {
        const r = document.querySelector('.gs-root[data-screen="music"]'), box = r?.querySelector<HTMLElement>('.gs-box .gs-box');
        if (!kit.showing('music') || (root === r && r)) return;
        if (!box) { if (n < 100) setTimeout(look, 30, n + 1); return; }
        root = r!; out?.(); out = songsIn(box);
      };
      look(0);
    });
  });
}
