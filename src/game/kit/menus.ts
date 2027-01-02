// The panels on the screen and the menus over a game: which are up, the one on top, Esc, and the keys and the gamepad through its buttons.
// What they look like and say is ./screens.ts; they are drawn by src/ui/screens.ts, fetched when the first one shows. The game's kit is one of
// these with a game behind it (./index.ts); an exported game has just this (src/player/menu.ts).
//
// Cost: nothing with none up; one that is, is looked at ten times a second.
import type { Drawn } from '../../ui/screens';
import { menuSays, unheard } from '../../sound/menu';
import type { PhotoHost, PhotoMode } from '../../camera/photo';
import { qualityBy, testAgain } from '../../core/pick';
import { defineKeys } from './keys';
import { dropSave, saves } from './saves';
import { onScreens, screenOf, themeNow } from './screens';

/** what a menu needs of the page it is on */
export interface MenuHost {
  running(): boolean;
  /** the game stands still, or goes on */
  hold(on: boolean): void;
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

export class Menus {
  constructor(protected readonly h: MenuHost) { onScreens(() => { for (const id of [...this.shown.keys()]) this.draw(id); }); }
  private readonly shown = new Map<string, Drawn | null>();
  private readonly given = new Map<string, Record<string, string | number>>();
  private draws: typeof import('../../ui/screens') | null = null;
  private beat = 0;
  /** the menus open, the last on top */
  private menus: string[] = [];
  private readonly showSubs = new Set<() => void>();
  onShown(f: () => void): () => void { this.showSubs.add(f); return () => { this.showSubs.delete(f); }; }
  get holding(): boolean { return this.menus.length > 0 || this.covered === 'still'; }
  private covered: 'still' | 'going' | null = null; private had = false;
  /** something of the page's own over the whole view (the full-screen map): the game stands still behind it, as behind a menu, and no menu comes up for the mouse being let go.
   *  'going': it runs again under it (the player is being taken somewhere); null: gone, and the mouse the game's again if it was */
  cover(how: 'still' | 'going' | null): void {
    const was = this.covered; if (how === was || (!was && (how !== 'still' || !this.h.running()))) return;
    this.covered = how;
    if (!was) { this.had = !!document.pointerLockElement; if (!this.menus.length) this.h.hold(true); this.h.letGo(); return; }
    if (this.menus.length) return;
    if (how === 'going') this.had = true;
    this.h.hold(how === 'still'); if (!how && this.had && this.h.running()) this.h.grab();
  }
  get under(): boolean { return this.covered !== null; }
  showing(id: string): boolean { return this.shown.has(id); }

  show(id: string): boolean {
    const s = screenOf(id);
    if (!s) { console.warn(`there is no panel "${id}" (src/game/screens)`); return false; }
    if (this.shown.has(id)) return true;
    this.shown.set(id, null);
    if (s.hold) { if (!this.menus.length) { if (this.covered !== 'still') this.h.hold(true); this.h.letGo(); } this.menus.push(id); menuSays('open'); }
    this.beat ||= window.setInterval(this.tick, 100);
    this.draw(id);
    for (const f of this.showSubs) f();
    return true;
  }
  hide(id: string, play = true): void {
    if (!this.shown.has(id)) return;
    this.shown.get(id)?.el.remove();
    this.shown.delete(id);
    if (this.menus.includes(id)) {
      this.menus = this.menus.filter((m) => m !== id); menuSays('shut');
      if (!this.menus.length) { if (this.covered !== 'still') { this.h.hold(false); if (play && this.h.running() && !this.covered) this.h.grab(); } } else this.focus();
    }
    if (!this.shown.size) { clearInterval(this.beat); this.beat = 0; }
    for (const f of this.showSubs) f();
  }
  closeMenus(play = true): void { for (const m of [...this.menus].reverse()) this.hide(m, play); }
  /** every panel away: the game stopped */
  clear(): void { this.shots?.close(); for (const id of [...this.shown.keys()]) this.hide(id, false); this.given.clear(); if (this.covered === 'still') this.h.hold(false); this.covered = null; }
  set(id: string, name: string, v: string | number): void { let g = this.given.get(id); if (!g) this.given.set(id, (g = {})); g[name] = v; }

  /** Esc in play: the top menu closed, or the pause menu opened; whether it did anything */
  escape(): boolean {
    const top = this.menus.at(-1);
    if (top) { if (screenOf(top)?.esc !== false) this.hide(top); return true; }
    return this.h.running() && !!screenOf('pause') && this.show('pause');
  }
  private readonly tick = (): void => { for (const [id, d] of this.shown) if (d) d.refresh(); else if (this.draws) this.draw(id); if (this.menus.length) this.steer(); };
  private draw(id: string): void {
    const s = screenOf(id);
    if (!s) { this.hide(id); return; }
    if (!this.draws) { void import('../../ui/screens').then((m) => { this.draws = m; if (this.shown.has(id)) this.draw(id); }); return; }
    this.shown.get(id)?.el.remove();
    const d = this.draws.drawScreen(s, themeNow(), {
      value: (n) => this.given.get(id)?.[n] ?? (n === 'quality.by' ? qualityBy() : n === 'photo' ? +!!this.h.photo?.() : this.h.live(n)), saves, drop: dropSave,
      press: (name, action) => this.press(id, name, action),
    });
    this.shown.set(id, d);
    this.h.over.append(d.el);
    if (s.hold) this.focus();
  }
  private readonly pressSubs = new Set<(screen: string, button: string) => void>();
  /** a panel's button pressed, for code (the graphs have their own node) */
  onPress(f: (screen: string, button: string) => void): () => void { this.pressSubs.add(f); return () => { this.pressSubs.delete(f); }; }
  private press(screen: string, name: string, action: string): void {
    if (name) for (const f of this.pressSubs) f(screen, name);
    const [what, ...rest] = action.split(':'), arg = rest.join(':');
    if (what === 'close') this.hide(screen);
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

  // the keys and the gamepad through a menu: up and down from part to part, left and right on a slider are the browser's own
  private stops(): HTMLElement[] { const d = this.shown.get(this.menus.at(-1) ?? ''); return d ? [...d.el.querySelectorAll<HTMLElement>('button, input, select, .gs-page')].filter((e) => e.offsetParent !== null) : []; }
  private focus(): void { setTimeout(() => { const l = this.stops(); if (l.length && !l.includes(document.activeElement as HTMLElement)) unheard(() => l[0].focus({ preventScroll: true })); }); }
  private step(n: number): void {
    // (a page of text scrolls first, and is left at its end)
    const t = document.activeElement; if (t?.classList.contains('gs-page')) { const was = t.scrollTop; t.scrollTop += n * 72; if (t.scrollTop !== was) return; }
    const l = this.stops(), i = l.indexOf(document.activeElement as HTMLElement); l[(i + n + l.length) % l.length]?.focus();
  }
  /** a key while a menu is up; whether it was the menu's */
  key(e: KeyboardEvent): boolean {
    if (!this.menus.length) return false;
    if (e.code === 'Escape') { this.escape(); e.preventDefault(); }
    else if (e.code === 'ArrowDown' || e.code === 'ArrowUp') { if (document.activeElement?.tagName !== 'SELECT') { this.step(e.code === 'ArrowDown' ? 1 : -1); e.preventDefault(); } }
    return true;
  }
  private pad = 0;
  private steer(): void {
    const now = this.h.pad(), hit = now & ~this.pad;
    this.pad = now;
    if (hit & 1) this.step(-1);
    if (hit & 2) this.step(1);
    if (hit & 4) (document.activeElement as HTMLElement | null)?.click();
    if (hit & 8) this.escape();
  }
}
