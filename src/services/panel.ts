// What the player sees at a pump and in a workshop's bay: the pump's reading, the workshop's panel with its paints, and the covered moment while it is done. Page elements alone, made the first
// time each is wanted; the numbers are src/services/play.ts's. Cost: nothing while none shows; a reading is written only where a figure of it is another.
import '../game/screens';
import { nameOf as keyOf } from '../game/kit/keys';
import './services.css';
import { dress } from '../ui/screens';
import { menuSays } from '../sound/menu';
import { themeNow } from '../game/kit/screens';
import { FINISHES, PAINTS, finishNumber, fromHsv, nameOf, packHex, toHsv, type Finish } from './paints';

const mk = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

/** the reading at a pump, a charger, or of the can */
export class PumpPanel {
  private el: HTMLElement | null = null; private at: Record<'place' | 'what' | 'n' | 'unit' | 'pc' | 'say', HTMLElement> | null = null;
  private read!: HTMLElement; private tank!: HTMLElement; private bar!: HTMLElement; private cap!: HTMLElement; private was: Record<string, string> = {};
  constructor(private readonly host: HTMLElement) {}
  private make(): void {
    const el = this.el = mk('div', 'svc-pump off'), top = mk('div', 'svc-pump-top'), place = mk('b'), what = mk('span'), read = this.read = mk('div', 'svc-read'), n = mk('b'), unit = mk('span'), pc = mk('em'), tank = this.tank = mk('div', 'svc-tank'), say = mk('div', 'svc-say'), text = mk('span'), cap = this.cap = mk('kbd', '', 'E');
    this.bar = mk('i'); top.append(place, what); read.append(n, unit, pc); tank.append(this.bar); say.append(cap, text); el.append(top, read, tank, say); el.setAttribute('role', 'status'); this.host.append(el); this.at = { place, what, n, unit, pc, say: text };
  }
  private put(k: 'place' | 'what' | 'n' | 'unit' | 'pc' | 'say', v: string): void { if (this.was[k] !== v) { this.was[k] = v; this.at![k].textContent = v; } }
  /** `share` how full it is (below 0: no bar); `n` what has gone in (null: no reading yet); `cap`: the key before the words */
  show(o: { place: string; what: string; n: number | null; unit: string; share: number; say: string; cap: boolean }): void {
    if (!this.el) { this.make(); void this.el!.offsetWidth; }
    this.put('place', o.place); this.put('what', o.what); this.put('n', o.n === null ? '' : o.n.toFixed(1)); this.put('unit', o.unit); this.put('pc', o.share >= 0 ? `${Math.round(o.share * 100)}%` : ''); this.put('say', o.say);
    this.read.hidden = o.n === null; this.tank.hidden = o.share < 0; this.cap.hidden = !o.cap; if (o.cap) this.cap.textContent = [...new Set([keyOf('horn'), keyOf('lid')])].join(' or '); if (o.share >= 0) { this.bar.style.transform = `scaleX(${o.share.toFixed(3)})`; this.tank.className = `svc-tank ${o.share > 0.995 ? 'full' : o.share < 0.15 ? 'low' : ''}`; }
    this.el!.classList.remove('off');
  }
  hide(): void { this.el?.classList.add('off'); }
  dispose(): void { this.el?.remove(); this.el = null; }
}

export type Job = 'repair' | 'tyres' | 'wash' | 'paint';
/** how the vehicle stands, in the panel's words */
export interface Condition { body: number; engine: number; /** it has an engine at all */ motor: boolean; flat: number; bent: number; gone: number; wheels: number; dirt: number; mud: number; burnt: number; paint: string; finish: Finish | null; own: boolean }
export interface ShopPanelHost { price(j: Job): number; job(j: Job): void; /** a colour looked at on the vehicle itself (null: as it is) */ look(t: { paint: number; finish: number } | null): void; spray(hex: string, finish: Finish): void; leave(): void }
const ICON: Record<Job, string> = {
  repair: '<path d="M14.5 6.2a4.2 4.2 0 0 0-5.6 5.2L3.6 16.7a1.9 1.9 0 0 0 2.7 2.7l5.3-5.3a4.2 4.2 0 0 0 5.2-5.6l-2.5 2.5-2.3-.4-.4-2.3z"/>', tyres: '<circle cx="12" cy="12" r="8.6"/><circle cx="12" cy="12" r="4.4"/><path d="M12 7.6v2.2M12 14.2v2.2M7.6 12h2.2M14.2 12h2.2"/>',
  wash: '<path d="M12 3.6s5.6 6.1 5.6 10.1a5.6 5.6 0 0 1-11.2 0C6.4 9.7 12 3.6 12 3.6z"/><path d="M9 14.1a3 3 0 0 0 2.6 2.9"/>', paint: '<path d="M8.4 9.6h6v9.6a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1zM9.6 9.6V6.4h3.6v3.2M10.4 4.2h2M17 5.2l2.4-1M17 7.4h2.6M17 9.4l2.4 1"/>',
};
const money = (n: number): string => (n > 0 ? `₵${n.toLocaleString('en')}` : '');
const count = (n: number, what: string): string => `${n === 1 ? 'One' : n === 2 ? 'Two' : n === 3 ? 'Three' : n === 4 ? 'Four' : n} ${what}`;
const tone = (k: number): string => (k > 0.7 ? '#43d884' : k > 0.35 ? '#ffd23c' : '#e8484c');

/** the workshop's panel: what can be done, each with how the vehicle stands for it; and the paints */
export class ShopPanel {
  private root: HTMLElement | null = null; private box!: HTMLElement; private c: Condition | null = null; private title: [string, string] = ['', '']; private first: Job = 'repair';
  private hex = '#c4151c'; private finish: Finish = 'solid'; private page: 'jobs' | 'paint' = 'jobs'; private ui: { now: HTMLElement; says: HTMLElement; sq: HTMLElement; dot: HTMLElement; hue: HTMLInputElement; hex: HTMLInputElement; own: HTMLElement } | null = null; private hsv: [number, number, number] = [0, 1, 1];
  open = false; private busy = false; private picked = false; private go: HTMLButtonElement | null = null;
  constructor(private readonly host: HTMLElement, private readonly on: ShopPanelHost) {}

  show(name: string, under: string, first: Job, c: Condition): void {
    if (!this.root) { this.root = mk('div', 'gs-root svc-root'); this.root.dataset.at = 'right'; this.host.append(this.root); }
    dress(this.root, themeNow()); this.title = [name, under]; this.first = first; this.c = c; this.page = 'jobs'; this.open = true; this.busy = false; menuSays('open'); addEventListener('keydown', this.keys, true); this.jobs(true);
  }
  hide(): void { if (!this.open) return; this.open = false; menuSays('shut'); removeEventListener('keydown', this.keys, true); this.root!.replaceChildren(); this.ui = null; }
  /** out of the way while something is done */
  working(on: boolean): void { this.busy = on; this.box?.classList.toggle('off', on); if (!on && this.open) this.jobs(true); }
  /** how the vehicle stands now (told again when something of it is another) */
  now(c: Condition): void { const was = this.c; this.c = c; let same = !!was; for (const k in c) if (was && was[k as keyof Condition] !== c[k as keyof Condition]) { same = false; break; } if (same) return; if (this.open && !this.busy && this.page === 'jobs') this.jobs(false); }
  dispose(): void { this.hide(); this.root?.remove(); this.root = null; }

  private fresh(anew: boolean): HTMLElement {
    const at = anew ? -1 : this.focusables().indexOf(document.activeElement as HTMLElement), b = mk('div', 'svc-shop'); b.setAttribute('role', 'dialog'); b.setAttribute('aria-label', this.title[0]); if (!anew) b.style.animation = 'none';
    this.box = b; this.root!.replaceChildren(b); this.again = at; return b;
  }
  private again = -1;
  private settle(first?: HTMLElement | null): void { const l = this.focusables(); (this.again >= 0 ? l[this.again] : first ?? l[0])?.focus({ preventScroll: true }); }

  private jobs(anew: boolean): void {
    const c = this.c!, b = this.fresh(anew), head = mk('div', 'svc-head'); this.ui = null; head.append(mk('b', '', this.title[0]), mk('span', '', this.title[1])); b.append(head);
    const sound = Math.min(c.body, c.motor ? c.engine : 1), wheels = c.gone + c.flat + c.bent, wrong = [c.gone && count(c.gone, 'gone'), c.flat && `${c.gone ? c.flat : count(c.flat, '')}`.trim() + ' flat', c.bent && `${c.gone || c.flat ? c.bent : count(c.bent, '').trim()} bent`].filter(Boolean).join(', ');
    const dirt = Math.max(c.dirt, c.mud, c.burnt), row = (j: Job, name: string, says: string, right: HTMLElement | string, off: boolean): HTMLElement => {
      const r = mk('button', 'svc-row'); r.type = 'button'; r.dataset.job = j; r.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[j]}</svg>`; const em = mk('em'), p = money(this.on.price(j)); if (p) em.append(p); else em.append(right); r.append(mk('b', '', name), em, mk('small', '', says)); r.disabled = off; r.onclick = () => (j === 'paint' ? this.paints() : this.on.job(j)); return r;
    };
    const level = (k: number): HTMLElement => { const i = mk('i', 'svc-level'); i.style.setProperty('--k', k.toFixed(3)); i.style.setProperty('--c', tone(k)); return i; };
    const rows: Record<Job, HTMLElement> = {
      repair: row('repair', 'Repair', sound > 0.985 ? 'Nothing is wrong with it' : c.motor ? `Body ${Math.round(c.body * 100)}%, engine ${Math.round(c.engine * 100)}%` : `${Math.round(c.body * 100)}% sound`, level(sound), sound > 0.985 && !wheels && c.burnt < 0.02),
      tyres: row('tyres', c.wheels > 2 ? 'Tyres and wheels' : 'Tyres', wheels ? wrong : 'All sound', level(1 - wheels / Math.max(1, c.wheels)), !wheels),
      wash: row('wash', 'Wash', c.burnt > 0.15 ? 'Black with soot' : c.mud > 0.3 ? 'Muddy' : dirt < 0.06 ? 'Clean' : dirt < 0.3 ? 'Dusty' : dirt < 0.6 ? 'Dirty' : 'Very dirty', level(1 - Math.min(1, dirt)), dirt < 0.04),
      paint: row('paint', 'Respray', c.own ? 'In the colour it came in' : `${nameOf(c.paint, c.finish) || 'A colour of your own'}${c.finish ? `, ${c.finish}` : ''}`, (() => { const i = mk('i', `svc-paint ${c.finish ?? 'solid'}`); i.style.setProperty('--p', c.paint); return i; })(), false),
    };
    for (const j of [this.first, ...(['repair', 'tyres', 'wash', 'paint'] as Job[]).filter((j) => j !== this.first)]) b.append(rows[j]);
    const end = mk('div', 'svc-end'), out = mk('button', 'svc-act', 'Drive off'); out.type = 'button'; out.onclick = () => this.on.leave(); end.append(out); b.append(end); this.page = 'jobs'; this.settle(b.querySelector<HTMLElement>('.svc-row:not(:disabled)'));
  }

  private paints(): void {
    const c = this.c!, anew = this.page !== 'paint', b = this.fresh(anew); this.page = 'paint'; if (anew) { if (c.finish) this.finish = c.finish; else this.finish = 'solid'; /* (the colour it has now, and nothing tried on until something is picked) */ this.hex = c.paint; this.hsv = toHsv(this.hex); this.picked = false; }
    const head = mk('div', 'svc-head'); head.append(mk('b', '', 'Respray')); b.append(head);
    const fin = mk('div', 'svc-fin'); fin.setAttribute('role', 'group'); fin.setAttribute('aria-label', 'Finish');
    for (const f of FINISHES) { const t = mk('button', '', f.name); t.type = 'button'; t.setAttribute('aria-pressed', String(f.id === this.finish)); t.onclick = () => { this.finish = f.id; this.picked = true; this.paints(); }; fin.append(t); }
    const now = mk('div', 'svc-now'), name = mk('b'), says = mk('span', '', FINISHES.find((f) => f.id === this.finish)!.says); now.append(name, says);
    const tins = mk('div', 'svc-tins'); tins.setAttribute('role', 'group'); tins.setAttribute('aria-label', 'Paints');
    for (const [n, x] of PAINTS[this.finish]) { const t = mk('button', `svc-tin svc-paint ${this.finish}`); t.type = 'button'; t.title = n; t.dataset.hex = x; t.setAttribute('aria-label', n); t.style.setProperty('--p', x); t.onclick = () => { this.hex = x; this.hsv = toHsv(x); this.pick(); }; t.onfocus = () => { if (t.matches(':focus-visible')) t.click(); }; tins.append(t); }
    const own = mk('div', 'svc-own'), sq = mk('div', 'svc-sq'), dot = mk('i'), line = mk('div', 'svc-line'), hue = mk('input', 'svc-hue'), hex = mk('input', 'svc-hex'); sq.append(dot); sq.tabIndex = 0; sq.setAttribute('role', 'slider'); sq.setAttribute('aria-label', 'How strong and how light');
    hue.type = 'range'; hue.min = '0'; hue.max = '1'; hue.step = '0.002'; hue.setAttribute('aria-label', 'Hue'); hex.type = 'text'; hex.maxLength = 7; hex.spellcheck = false; hex.setAttribute('aria-label', 'Colour as a number');
    const set = (): void => { this.hex = fromHsv(...this.hsv); this.pick(); };
    const drag = (e: PointerEvent): void => { const r = sq.getBoundingClientRect(); this.hsv[1] = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); this.hsv[2] = 1 - Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)); set(); };
    sq.onpointerdown = (e) => { sq.setPointerCapture(e.pointerId); drag(e); }; sq.onpointermove = (e) => { if (sq.hasPointerCapture(e.pointerId)) drag(e); };
    hue.oninput = () => { this.hsv[0] = Number(hue.value); if (this.hsv[1] < 0.05) this.hsv[1] = 0.7; if (this.hsv[2] < 0.08) this.hsv[2] = 0.6; set(); };
    hex.onchange = () => { const v = hex.value.trim().replace(/^#?/, '#'); if (/^#[0-9a-f]{6}$/i.test(v)) { this.hex = v.toLowerCase(); this.hsv = toHsv(this.hex); this.pick(); } else this.look(); };
    line.append(hue, hex); own.append(sq, line); const end = mk('div', 'svc-end'), back = mk('button', 'svc-act', 'Back'), go = mk('button', 'svc-act main', this.on.price('paint') > 0 ? `Spray it, ${money(this.on.price('paint'))}` : 'Spray it'); back.type = go.type = 'button'; back.onclick = () => this.back(); go.onclick = () => this.on.spray(this.hex, this.finish); end.append(back, go);
    b.append(fin, now, tins, own, end); this.go = go; this.ui = { now: name, says, sq, dot, hue, hex, own }; this.look(); /* (not onto a tin: one that the keys come to is picked) */ this.settle(fin.querySelector<HTMLElement>('[aria-pressed="true"]'));
  }
  /** a colour, a finish picked: seen on the vehicle from now on */
  private pick(): void { this.picked = true; this.look(); }
  private look(): void {
    const u = this.ui!, [h, s, v] = this.hsv; u.now.textContent = !this.picked ? (this.c!.own ? 'As it came' : nameOf(this.hex, this.finish) || 'As it is') : nameOf(this.hex, this.finish) || 'Your own'; this.go!.disabled = !this.picked; this.box.style.setProperty('--h', h.toFixed(4)); u.dot.style.left = `${s * 100}%`; u.dot.style.top = `${(1 - v) * 100}%`; u.dot.style.setProperty('--p', this.hex);
    if (document.activeElement !== u.hue) u.hue.value = String(h); if (document.activeElement !== u.hex) u.hex.value = this.hex; for (const t of this.box.querySelectorAll<HTMLElement>('.svc-tin')) t.setAttribute('aria-pressed', String(t.dataset.hex === this.hex));
    if (this.picked) this.on.look({ paint: packHex(this.hex), finish: finishNumber(this.finish) });
  }
  /** one page back; from the first, out of the bay's panel */
  back(): void { if (this.busy) return; if (this.page === 'paint') { this.on.look(null); this.jobs(true); } else this.on.leave(); }

  private focusables(): HTMLElement[] { return [...(this.box?.querySelectorAll<HTMLElement>('button:not(:disabled), input, [tabindex="0"]') ?? [])]; }
  /** to the nearest thing that way: -1, 0, 1 across and down */
  step(dx: number, dy: number): void {
    const l = this.focusables(), me = document.activeElement as HTMLElement, r = me?.getBoundingClientRect?.(); if (!l.includes(me)) { l[0]?.focus(); return; }
    const mx = (r.left + r.right) / 2, my = (r.top + r.bottom) / 2; let best: HTMLElement | null = null, d = Infinity;
    for (const e of l) { if (e === me) continue; const q = e.getBoundingClientRect(), x = (q.left + q.right) / 2 - mx, y = (q.top + q.bottom) / 2 - my, on = dx ? x * dx : y * dy, off = dx ? Math.abs(y) : Math.max(0, Math.abs(x) - q.width / 2); if (on < 4) continue; const k = on + off * (dx ? 6 : 1.2); if (k < d) { d = k; best = e; } }
    best?.focus({ preventScroll: false });
  }
  press(): void { const e = document.activeElement as HTMLElement; if (e && this.box.contains(e)) e.click(); }
  /** the keys are the panel's while it is open */
  private readonly keys = (e: KeyboardEvent): void => {
    const t = e.target as HTMLElement, typing = t instanceof HTMLInputElement && t.type === 'text';
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); this.back(); return; } if (this.busy) { e.stopImmediatePropagation(); return; } if (typing) { if (e.key === 'Enter') t.blur(); e.stopImmediatePropagation(); return; }
    const way: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }, w = way[e.key];
    if (w && this.ui && t === this.ui.sq) { this.hsv[1] = Math.max(0, Math.min(1, this.hsv[1] + w[0] * 0.02)); this.hsv[2] = Math.max(0, Math.min(1, this.hsv[2] - w[1] * 0.02)); this.hex = fromHsv(...this.hsv); this.pick(); e.preventDefault(); }
    else if (w && !(t instanceof HTMLInputElement && w[0])) { e.preventDefault(); this.step(w[0], w[1]); }
    if (!e.metaKey && !e.ctrlKey) e.stopImmediatePropagation();
  };
}

/** the moment that is not seen, and what is being done the while */
export class Cover {
  private el: HTMLElement | null = null; private work!: HTMLElement; private text!: HTMLElement; private bar!: HTMLElement;
  constructor(private readonly host: HTMLElement) {}
  start(text: string, tint: string): void {
    if (!this.el) { this.el = mk('div', 'svc-cover'); this.work = mk('div', 'svc-work off'); this.text = mk('span'); this.bar = mk('i'); this.work.append(this.text, this.bar); this.work.setAttribute('role', 'status'); this.host.append(this.el, this.work); void this.el.offsetWidth; }
    dress(this.work, themeNow()); this.el.style.setProperty('--t', tint); this.text.textContent = text; this.at(0); this.work.classList.remove('off');
  }
  dark(on: boolean): void { this.el?.classList.toggle('on', on); }
  at(k: number): void { this.bar?.style.setProperty('--k', k.toFixed(3)); }
  end(): void { this.dark(false); this.work?.classList.add('off'); }
  dispose(): void { this.el?.remove(); this.work?.remove(); this.el = null; }
}
