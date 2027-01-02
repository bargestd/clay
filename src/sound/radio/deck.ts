// A player of one stream: the browser's own audio element, which reads a song as it plays and never decodes it whole (as src/sound/barMusic.ts does), with a level of its
// own before the radio's. The radio has two, so the end of one song laps over the beginning of the next; a radio passing in the street has one.
export class Deck {
  readonly el = new Audio();
  readonly level: GainNode;
  private url = '';
  /** what is in it, as its owner names it ('': nothing) */
  song = '';
  onEnd: (() => void) | null = null;
  onFail: (() => void) | null = null;

  constructor(private readonly ctx: AudioContext, out: AudioNode) {
    this.el.preload = 'auto';
    this.level = ctx.createGain(); this.level.gain.value = 0;
    ctx.createMediaElementSource(this.el).connect(this.level).connect(out);
    this.el.onended = () => this.onEnd?.();
    this.el.onerror = () => { if (this.song) this.onFail?.(); };
  }

  /** a song put in: `from`, asked when its head is here, where to begin (s) */
  load(song: string, src: string | Blob, from: () => number): void {
    this.empty();
    this.song = song;
    const url = typeof src === 'string' ? src : (this.url = URL.createObjectURL(src));
    this.el.onloadedmetadata = () => { const s = from(); if (s > 0.25) this.el.currentTime = Math.min(s, Math.max(0, this.el.duration - 0.5) || s); };
    this.el.src = url;
  }
  play(): void { void this.el.play().catch(() => { /* not touched yet, or taken out meanwhile: the radio's next step sees it standing still */ }); }

  /** its level to `v`, most of the way in `s` seconds, beginning `wait` from now */
  fade(v: number, s: number, wait = 0): void { const g = this.level.gain, t = this.ctx.currentTime + wait; g.cancelScheduledValues(t); g.setTargetAtTime(v, t, Math.max(0.01, s / 3)); }
  /** put back to where it should be, if it stands more than `off` s away (after a pause) */
  seek(s: number, off = 1.5): void { if (this.el.readyState > 0 && Math.abs(this.el.currentTime - s) > off && s < this.el.duration) this.el.currentTime = s; }
  empty(): void {
    this.song = '';
    this.el.pause(); this.el.onloadedmetadata = null;
    if (this.el.hasAttribute('src')) { this.el.removeAttribute('src'); this.el.load(); }
    if (this.url) { URL.revokeObjectURL(this.url); this.url = ''; }
  }
}
