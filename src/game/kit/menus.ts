// The panels on the screen and the menus over a game: which are up, the one on top, Esc, and the keys and the gamepad through its buttons.
// What they look like and say is ./screens.ts; they are drawn by src/ui/screens.ts, fetched when the first one shows. The game's kit is one of
// these with a game behind it (./index.ts); an exported game has just this (src/player/menu.ts).
//
// Cost: nothing with none up. One that is, is told of what changes (`set`, `list`); ten times a second something is looked at only where it shows one of the
// engine's own values (the speed, the hour), or takes the keys (the gamepad).
import type { Drawn } from '../../ui/screens';
import { menuSays, unheard } from '../../sound/menu';
import type { PhotoHost, PhotoMode } from '../../camera/photo';
import { qualityBy, testAgain } from '../../core/pick';
import { defineKeys } from './keys';
import { dropSave, saves } from './saves';
import type { Row, Val } from './panel/formula';
import { isMenu, keysOf, mouseOf, NARROW, onScreens, screenOf, stillOf, themeNow } from './screens';
import type { Answer } from '../../ui/panel/rules';

/** what a menu needs of the page it is on */
export interface MenuHost {
  running(): boolean;
  /** the game stands still, or goes on */
  hold(on: boolean): void;
  /** the keys are a panel's, or the game's again, while the game goes on */
  keys?(on: boolean): void;
  /** the mouse is the game's again */
  grab(): void;
  letGo(): void;
  /** where panels are drawn: the view */
  over: HTMLElement;
  /** the engine's own values for the panels (screens.ts LIVE) */
  live(name: string): string | number | undefined;
  /** what the player presses now on a gamepad: up, down, yes, back */
  pad(): number;
  /** what photo mode flies and draws with; null or none: it is not offered now */
  photo?(): Omit<PhotoHost, 'closed'> | null;
}
// (in the list of keys before it is ever opened)
defineKeys([{ id: 'photo.take', label: 'Save the picture', group: 'Photo mode', where: 'free', keys: ['Enter'], pad: 0 }], true);

/** what code answers a panel: nothing (it was only told), yes or no, or that with words to show */
export type Said = void | boolean | Answer;
export type Hearer = (value: Val, row: Row | undefined) => Said | Promise<Said>;

export class Menus {
  constructor(protected readonly h: MenuHost) { onScreens(() => { for (const id of [...this.shown.keys()]) this.draw(id); }); }
  private readonly shown = new Map<string, Drawn | null>();
  private readonly given = new Map<string, Record<string, string | number | boolean>>();
  private readonly lists = new Map<string, Record<string, readonly Row[]>>();
  private draws: typeof import('../../ui/screens') | null = null;
  private beat = 0;
  /** the panels open that take something of the player's (the game standing still, the keys, the mouse), the last on top */
  private menus: string[] = [];
  private readonly showSubs = new Set<() => void>();
  onShown(f: () => void): () => void { this.showSubs.add(f); return () => { this.showSubs.delete(f); }; }
  private takes = { still: false, keys: false, mouse: false };
  /** the game stands still */
  get holding(): boolean { return this.takes.still || this.covered === 'still'; }
  /** the keys are a panel's (the game may go on) */
  get keyed(): boolean { return this.takes.keys; }
  /** the mouse is meant to be free */
  get loose(): boolean { return this.takes.mouse; }
  private covered: 'still' | 'going' | null = null; private had = false;
  /** something of the page's own over the whole view (the full-screen map): the game stands still behind it, as behind a menu, and no menu comes up for the mouse being let go.
   *  'going': it runs again under it (the player is being taken somewhere); null: gone, and the mouse the game's again if it was */
  cover(how: 'still' | 'going' | null): void {
    const was = this.covered; if (how === was || (!was && (how !== 'still' || !this.h.running()))) return;
    this.covered = how;
    if (!was) { this.had = !!document.pointerLockElement; if (!this.takes.still) this.h.hold(true); this.h.letGo(); return; }
    if (this.takes.still) return;
    if (how === 'going') this.had = true;
    this.h.hold(how === 'still'); if (!how && this.takes.keys) this.h.keys?.(true); if (!how && this.had && this.h.running() && !this.takes.mouse) this.h.grab();
  }
  get under(): boolean { return this.covered !== null; }
  showing(id: string): boolean { return this.shown.has(id); }
  /** what the panels open now take, told where it is different. `play`: the mouse goes back to the game */
  private take(play = true): void {
    const was = this.takes, now = { still: false, keys: false, mouse: false }; this.takes = now;
    for (const m of this.menus) { const s = screenOf(m); if (!s) continue; now.still ||= stillOf(s); now.keys ||= keysOf(s); now.mouse ||= mouseOf(s); }
    const held = now.still !== was.still && this.covered !== 'still';
    if (held) this.h.hold(now.still);
    if (held ? now.keys && !now.still : now.keys !== was.keys && !now.still && this.covered !== 'still') this.h.keys?.(now.keys);
    if (now.mouse && !was.mouse) this.h.letGo(); else if (!now.mouse && was.mouse && play && this.h.running() && !this.covered) this.h.grab();
  }

  show(id: string): boolean {
    const s = screenOf(id);
    if (!s) { console.warn(`there is no panel "${id}" (src/game/screens)`); return false; }
    if (this.shown.has(id)) return true;
    this.keep();
    this.shown.set(id, null);
    if (isMenu(s)) { this.menus.push(id); this.take(); menuSays('open'); }
    this.draw(id); this.pulse();
    for (const f of this.showSubs) f();
    return true;
  }
  hide(id: string, play = true): void {
    if (!this.shown.has(id)) return;
    const d = this.shown.get(id);
    this.shown.delete(id); this.kept.delete(id);
    d?.leave();
    if (this.menus.includes(id)) {
      this.menus = this.menus.filter((m) => m !== id); menuSays('shut');
      this.take(play); if (this.menus.length) this.focus();
    }
    this.pulse();
    for (const f of this.showSubs) f();
  }
  closeMenus(play = true): void { for (const m of [...this.menus].reverse()) this.hide(m, play); }
  /** every panel away: the game stopped */
  clear(): void { this.shots?.close(); for (const id of [...this.shown.keys()]) this.hide(id, false); this.given.clear(); this.lists.clear(); if (this.covered === 'still') this.h.hold(false); this.covered = null; }

  // ---- what the game gives a panel: a value, or a list of rows; '' for every panel. Only what shows it is worked out again
  set(id: string, name: string, v: string | number | boolean): void { let g = this.given.get(id); if (!g) this.given.set(id, (g = {})); if (g[name] === v) return; g[name] = v; this.wake(id, name); }
  /** rows for a panel's list ("game.<name>"): each with an `id` of its own. Given anew whenever something in it changes */
  list(id: string, name: string, rows: readonly Row[]): void { let g = this.lists.get(id); if (!g) this.lists.set(id, (g = {})); g[name] = [...rows]; this.wake(id, name); }
  private wake(id: string, name: string): void { if (id) this.shown.get(id)?.wake(`game.${name}`); else for (const d of this.shown.values()) d?.wake(`game.${name}`); }
  private valueOf(id: string, n: string): Val {
    const a = this.given.get(id), b = this.given.get('');
    return a && Object.hasOwn(a, n) ? a[n] : b && Object.hasOwn(b, n) ? b[n] : n === 'quality.by' ? qualityBy() : n === 'photo' ? +!!this.h.photo?.() : this.h.live(n);
  }
  private readonly hearers = new Map<string, Set<Hearer>>();
  /** what a panel's rules tell or ask, for code: f's answer (yes or no, and words) is the panel's. `screen` '': from any panel */
  on(screen: string, message: string, f: Hearer): () => void {
    const k = `${screen}|${message}`; let s = this.hearers.get(k); if (!s) this.hearers.set(k, (s = new Set())); s.add(f);
    return () => { s.delete(f); };
  }
  private hearing(screen: string, message: string): Hearer[] { return [...this.hearers.get(`${screen}|${message}`) ?? [], ...this.hearers.get(`|${message}`) ?? []]; }
  private tellOf(screen: string, message: string, v: Val, row: Row | undefined): void { for (const f of this.hearing(screen, message)) void f(v, row); this.said(screen, message, v, row); }
  private async askOf(screen: string, message: string, v: Val, row: Row | undefined): Promise<Answer> {
    for (const f of this.hearing(screen, message)) { const a = await f(v, row); if (a !== undefined) return typeof a === 'boolean' ? { yes: a } : a; }
    return this.asked(screen, message, v, row);
  }
  /** (the graphs', where there are any) */
  protected said(_screen: string, _message: string, _v: Val, _row: Row | undefined): void { /* a game without them */ }
  protected asked(screen: string, message: string, _v: Val, _row: Row | undefined): Promise<Answer> { console.warn(`the panel "${screen}" asks "${message}", and nothing answers`); return Promise.resolve({ yes: false }); }

  /** Esc in play: the top menu closed, or the pause menu opened; whether it did anything */
  escape(): boolean {
    const top = this.menus.at(-1);
    if (top) { if (screenOf(top)?.esc !== false) this.hide(top); return true; }
    return this.h.running() && !!screenOf('pause') && this.show('pause');
  }
  /** the ten-a-second look, only while something wants it */
  private readonly pulse = (): void => {
    let need = this.takes.keys; if (!need) for (const d of this.shown.values()) if (d?.asks) { need = true; break; }
    if (need) this.beat ||= window.setInterval(this.tick, 100); else if (this.beat) { clearInterval(this.beat); this.beat = 0; }
  };
  /** whether anything is looked at now (the checks) */
  get looking(): boolean { return this.beat !== 0; }
  private readonly tick = (): void => { for (const d of this.shown.values()) if (d?.asks) d.poll(); if (this.takes.keys) this.steer(); };
  /** the view is as narrow as a phone's: its parts' `narrow` counts. Looked at again only as the view changes its size */
  private thin: boolean | null = null;
  private get slim(): boolean { const w = this.h.over.clientWidth; return (w > 0 ? w : innerWidth) < NARROW; }
  private draw(id: string): void {
    const s = screenOf(id);
    if (!s) { this.hide(id); return; }
    if (!this.draws) { void import('../../ui/screens').then((m) => { this.draws = m; if (this.shown.has(id)) { this.draw(id); this.pulse(); } }); return; }
    if (this.thin === null) { this.thin = this.slim; new ResizeObserver(() => { if (this.slim === this.thin) return; this.thin = this.slim; for (const x of [...this.shown.keys()]) this.draw(x); }).observe(this.h.over); }
    const was = this.shown.get(id), had = was?.el.contains(document.activeElement); was?.drop();
    const d: Drawn = this.draws.drawScreen(s, themeNow(), {
      value: (n) => this.valueOf(id, n), given: (n) => Object.hasOwn(this.given.get(id) ?? {}, n) || Object.hasOwn(this.given.get('') ?? {}, n),
      list: (n) => this.lists.get(id)?.[n] ?? this.lists.get('')?.[n], saves, drop: dropSave, narrow: this.thin, asks: () => queueMicrotask(this.pulse),
      press: (name, action, row) => this.press(id, name, action, row), tell: (m, v, row) => this.tellOf(id, m, v, row), ask: (m, v, row) => this.askOf(id, m, v, row),
    }, was?.store.own);
    this.shown.set(id, d);
    this.h.over.append(d.el);
    if (keysOf(s) && (had || !was)) this.focus();
  }
  private readonly pressSubs = new Set<(screen: string, button: string, row?: string) => void>();
  /** a panel's button pressed, for code (the graphs have their own node); `row`: in a list, whose */
  onPress(f: (screen: string, button: string, row?: string) => void): () => void { this.pressSubs.add(f); return () => { this.pressSubs.delete(f); }; }
  private press(screen: string, name: string, action: string, row?: string): void {
    if (name) for (const f of this.pressSubs) f(screen, name, row);
    const [what, ...rest] = action.split(':'), arg = rest.join(':');
    if (what === 'close') this.hide(arg || screen);
    else if (what === 'resume') this.closeMenus();
    else if (what === 'open') this.show(arg);
    else if (what === 'photo') void this.photo();
    else if (what === 'quality') testAgain();
    else this.does(what!, arg);
  }
  private shots: PhotoMode | null = null; private coming = false;
  /** photo mode (src/camera/photo.ts): over the game as it stands, and the pause menu again after it */
  async photo(): Promise<boolean> {
    const h = this.h.photo?.(); if (!h || this.shots || this.coming || !this.h.running()) return false;
    this.coming = true;
    try {
      const { PhotoMode } = await import('../../camera/photo');
      // (left while it was fetched)
      if (!this.h.running()) return false;
      this.cover('still'); this.closeMenus(false);
      // (the button that left it is not the menu's)
      this.shots = new PhotoMode({ ...h, closed: () => { this.shots = null; if (screenOf('pause')) this.show('pause'); this.cover(null); this.pad = this.h.pad(); } });
      this.shots.open(); return true;
    } finally { this.coming = false; }
  }
  get shooting(): PhotoMode | null { return this.shots; }
  /** every frame, last, once the picture is drawn */
  drawn(dt: number): void { this.shots?.frame(dt); }
  /** what a button does that is not a menu's own business (a saved game, leaving): whoever has it */
  protected does(_what: string, _arg: string): void { /* a game without them */ }

  // the keys and the gamepad through a menu: to the nearest thing that way (src/ui/panel/focus.ts); left and right on a slider are the browser's own
  private get top(): Drawn | null { for (let i = this.menus.length - 1; i >= 0; i--) { const s = screenOf(this.menus[i]); if (s && keysOf(s)) return this.shown.get(this.menus[i]) ?? null; } return null; }
  /** what had the keys on a panel another was opened over: it has them again */
  private readonly kept = new Map<string, HTMLElement>();
  private keep(): void { const a = document.activeElement as HTMLElement | null; if (a) for (const m of this.menus) if (this.shown.get(m)?.el.contains(a)) this.kept.set(m, a); }
  private focus(): void {
    setTimeout(() => {
      const d = this.top; if (!d || !this.draws) return; const l = this.draws.stopsOf(d.el), a = document.activeElement as HTMLElement; if (!l.length || l.includes(a)) return;
      let was: HTMLElement | undefined; for (const [m, e] of this.kept) if (this.shown.get(m) === d) { was = e; this.kept.delete(m); }
      const s = d.start, to = was && l.includes(was) ? was : s ? (l.includes(s) ? s : l.find((e) => s.contains(e) && e.classList.contains('gs-chosen')) ?? l.find((e) => s.contains(e))) : undefined;
      unheard(() => (to ?? l[0]).focus({ preventScroll: !to }));
    });
  }
  private step(way: number): void {
    const d = this.top, v = this.draws; if (!d || !v) return;
    const now = document.activeElement as HTMLElement | null;
    // (a page of text scrolls first, and is left at its end)
    if (way < 2 && now?.matches('.gs-page, .gs-reads')) { const was = now.scrollTop; now.scrollTop += way === v.DOWN ? 72 : -72; if (now.scrollTop !== was) return; }
    const l = v.stopsOf(d.el), to = now && l.includes(now) ? v.nearest(now, l, way) : l[way === v.UP ? l.length - 1 : 0];
    to?.focus();
  }
  private turn(by: number): boolean { const d = this.top, l = d && this.draws ? this.draws.tabsOf(d.el) : []; if (l.length < 2) return false; const to = l[(l.findIndex((b) => b.classList.contains('gs-chosen')) + by + l.length) % l.length]; to.click(); to.focus(); return true; }
  /** a key while a panel has them; whether it was the panel's */
  key(e: KeyboardEvent): boolean {
    if (!this.menus.length) return false;
    const a = document.activeElement, typing = a instanceof HTMLInputElement && a.type !== 'range' && a.type !== 'checkbox', way = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].indexOf(e.code);
    if (e.code === 'Escape') { this.escape(); e.preventDefault(); }
    else if (way >= 0) { if (a?.tagName !== 'SELECT' && !(way > 1 && (typing || (a instanceof HTMLInputElement && a.type === 'range')))) { this.step(way); e.preventDefault(); } }
    else if (e.code === 'PageUp' || e.code === 'PageDown') { if (this.turn(e.code === 'PageUp' ? -1 : 1)) e.preventDefault(); }
    return true;
  }
  private pad = 0;
  private steer(): void {
    const now = this.h.pad(), hit = now & ~this.pad, v = this.draws;
    this.pad = now; if (!v) return;
    if (hit & 1) this.step(v.UP);
    if (hit & 2) this.step(v.DOWN);
    if (hit & 16 && !v.nudge(document.activeElement, -1)) this.step(v.LEFT);
    if (hit & 32 && !v.nudge(document.activeElement, 1)) this.step(v.RIGHT);
    if (hit & 64) this.turn(-1);
    if (hit & 128) this.turn(1);
    // (the right stick, for as long as it is held)
    if (now & 768 && this.top) v.scrollerOf(this.top.el)?.scrollBy({ top: now & 256 ? -90 : 90, behavior: 'smooth' });
    if (hit & 4) (document.activeElement as HTMLElement | null)?.click();
    if (hit & 8) this.escape();
  }
}
