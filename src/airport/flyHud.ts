// What the pilot is shown over the view: one line of what to do now, or what the control last touched is at; from outside also speed, height, thrust, wheels and flaps (in the seat the deck's own screens show them). Written twelve times a second.
// Its look is the train's (src/rail/cabHud.css).
import { keyText } from '../game/kit/keys';
import '../rail/cabHud.css';
import './flyHud.css';
import { EVENT, FOOT, HAND, HELP, OUT, TOLD, VIEWS, type Flying } from './fly';

const KT = 1.94384, FT = 3.28084;
/** what the four lamps by the runway show from here (they stand 300 m in, 3 degrees is right) */
const slope = (up: number, along: number): string => { const a = Math.atan2(up, 300 - along) * 57.3; return a > 3.4 ? 'Too high: nose down a little' : a < 2.6 ? 'Too low: nose up a little' : 'Two white, two red: on the slope'; };
export class FlyHud {
  private readonly root = document.createElement('div'); private readonly say = document.createElement('div'); private readonly row = document.createElement('div'); private readonly c: Record<string, HTMLElement> = {}; private t = 0; private note = ''; private until = 0; private clock = 0;
  constructor(over: HTMLElement, view: HTMLElement, private readonly f: Flying, out: () => void) {
    this.root.className = 'cab-hud fly-hud'; this.say.className = 'cab-say'; const row = this.row; row.className = 'cab-row';
    row.innerHTML = '<div class="cab-kmh"><b data-k="kt"></b><span>knots</span></div><div class="cab-kmh"><b data-k="ft"></b><span data-k="up"></span></div><div class="cab-lever"><span data-k="th"></span><i><u data-k="bar"></u></i></div><div class="cab-next"><span>Wheels</span><b data-k="gear"></b></div><div class="cab-next"><span>Flaps (F)</span><b data-k="flaps"></b></div>';
    for (const e of row.querySelectorAll<HTMLElement>('[data-k]')) this.c[e.dataset.k!] = e; const button = (t: string, go: () => void, k?: string): void => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.onclick = () => { go(); b.blur(); }; if (k) this.c[k] = b; row.append(b); };
    // (over the view, not under a panel beside it)
    const fit = (): void => { const r = view.getBoundingClientRect(); this.root.style.left = `${r.left}px`; this.root.style.right = `${Math.max(0, innerWidth - r.right)}px`; }; new ResizeObserver(fit).observe(view);
    button('Wheels', () => { f.gear = !f.gear; }); button('View', () => { f.camera(); }, 'view'); button('Get up', () => { f.use(); }); button('Leave', out); this.root.append(this.say, row); over.append(this.root); this.show(false);
  }
  /** the page says when something stands before the nose */ boxed: () => boolean = () => false; private was = ''; private touched = 0;
  show(on: boolean): void { this.root.hidden = !on; this.row.hidden = this.f.walking || this.f.view === 0; this.t = 1; this.note = ''; }
  /** one line over a view that is not flown or walked */
  tell(s: string): void { this.root.hidden = !s; this.row.hidden = true; this.note = ''; this.say.textContent = s; this.say.hidden = !s; }
  private hint(): string {
    if (this.f.walking) { const h = this.f.foot[FOOT.HAND]; return h === HAND.LEFT ? '{key:jet.use}: take the captain’s seat' : h === HAND.RIGHT ? '{key:jet.use}: take the first officer’s seat' : h === HAND.DOOR ? `{key:jet.use}: ${this.f.door ? 'shut' : 'open'} the door` : this.f.else?.say ?? ''; }
    const f = this.f, o = f.out, v = o[OUT.SPEED], up = o[OUT.GROUND], help = (f.help & HELP.STICK) !== 0;
    if (o[OUT.WRECKED]) return 'Wrecked. Press {key:jet.start} to start again'; if (o[OUT.STALLED]) return 'Stall: lower the nose';
    switch (o[OUT.PHASE]) {
      case 0: return f.pushed ? 'Pushed back. {key:jet.left} and {key:jet.right} turn it. Let {key:jet.slow} go to stop' : v < 1 ? (this.boxed() ? 'Hold {key:jet.slow}: a tug pushes you back. {key:jet.start}: straight to the runway' : 'Hold {key:jet.thrust} for thrust, {key:jet.left} and {key:jet.right} steer. {key:jet.use} gets up') : Math.abs(o[OUT.ACROSS]) > 40 ? 'Gently: {key:jet.thrust} and {key:jet.slow}. {key:jet.left} and {key:jet.right} steer' : 'Hold {key:jet.thrust} for full thrust'; case 1: return v * KT < 90 ? 'Hold it straight' : help ? 'The nose comes up by itself' : 'Pull up with {key:jet.up}';
      case 2: return f.gear ? 'Wheels up: {key:jet.wheels}' : 'Arrows bank and climb'; case 4: return o[OUT.ALONG] < 200 && Math.abs(o[OUT.ACROSS]) < 900 ? (v * KT > 150 ? 'Slow down: {key:jet.slow}' : v * KT < 115 ? 'A little more thrust: {key:jet.thrust}' : slope(o[OUT.GROUND], o[OUT.ALONG])) : f.gear && up < 600 ? 'Wheels are down' : '';
      case 5: return 'Thrust off: {key:jet.slow}'; case 6: return v > 4 ? 'Hold {key:jet.slow} to brake' : 'Stopped. Hold {key:jet.thrust} to go again'; default: return o[OUT.ALONG] < -1500 && o[OUT.ALONG] > -9000 && Math.abs(o[OUT.ACROSS]) < 1500 && !f.gear && Math.abs(Math.sin((o[OUT.TRACK] - f.way) / 2)) < 0.4 ? 'The runway is ahead. Wheels down: {key:jet.wheels}' : '';
    }
  }
  update(dt: number): void {
    const f = this.f, o = f.out, e = f.happened; this.clock += dt;
    if (e & EVENT.TOUCH) { const s = o[OUT.SINK]; this.note = `${s < 0.9 ? 'Butter' : s < 1.8 ? 'Good landing' : s < 3 ? 'Firm landing' : 'Hard landing'}: ${s.toFixed(1)} m/s`; this.until = this.clock + 4; } if (e & EVENT.LIFT && o[OUT.LIFTOFF] > 50) { this.note = `Airborne after ${Math.round(o[OUT.LIFTOFF])} m`; this.until = this.clock + 2.5; }
    if (f.told & TOLD.LET_GO) { this.note = 'You have it: the autopilot is off'; this.until = this.clock + 3; }
    { const w = f.walking ? '' : f.core.said(); if (w !== this.was) { this.was = w; if (w) this.touched = this.clock + 1.8; } if (w && (f.holds || this.clock < this.touched) && this.clock >= this.until) { this.note = w; this.until = this.clock + 0.1; } }
    if (f.no) { this.note = f.no; f.no = ''; this.until = this.clock + 2.5; }
    if ((this.t += dt) < 0.08) return; this.t = 0; const c = this.c, put = (k: string, v: string): void => { if (c[k].textContent !== v) c[k].textContent = v; }, th = o[OUT.THRUST];
    put('kt', String(Math.round(o[OUT.SPEED] * KT))); put('ft', String(Math.max(0, Math.round((o[OUT.GROUND] * FT) / 10) * 10))); const cl = Math.round((o[OUT.CLIMB] * FT * 60) / 100) * 100; put('up', `feet\n${cl > 0 ? '+' : ''}${cl || 0} /min`);
    put('th', o[OUT.REVERSE] ? 'Reverse' : o[OUT.THRUST] > f.thrust + 0.05 ? 'Thrust (help)' : `Thrust ${Math.round(th * 100)} %`); c.bar.style.cssText = `left:0;width:${Math.round(th * 100)}%;background:${o[OUT.REVERSE] ? '#e0902c' : '#4fb36d'}`;
    const g = o[OUT.GEAR]; put('gear', g > 0.99 ? 'Down' : g < 0.01 ? 'Up' : 'Moving'); put('flaps', `${Math.round(o[OUT.FLAPS])}°${f.help & HELP.FLAPS ? '' : ' by hand'}`); put('view', VIEWS[f.view]);
    this.row.hidden = f.walking || f.view === 0; const s = this.clock < this.until ? this.note : keyText(this.hint()); if (this.say.textContent !== s) { this.say.textContent = s; this.say.hidden = !s; }
  }
}
