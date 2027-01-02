// An exported game's own menus: paused, its settings, its keys. The engine's (src/game/kit/menus.ts) with plain panels that say nothing of any
// one game (./screens); fetched the first time Esc or the menu's button is pressed, so a game that is never paused never has them.
import { menuPad } from '../core/pad';
import { setFrozen } from '../core/freeze';
import { Menus, type MenuHost } from '../game/kit/menus';
import { waiting } from '../game/kit/keys';
import { setScreens, type ScreenFile } from '../game/kit/screens';

export interface Player {
  over: HTMLElement;
  /** the game stands still behind a menu, and its camera with it */
  hold(on: boolean): void;
  photo: NonNullable<MenuHost['photo']>;
}

export function menus(o: Player): Menus {
  setScreens(Object.values(import.meta.glob<ScreenFile>('./screens/*.screen.json', { eager: true, import: 'default' })));
  const m = new Menus({ running: () => true, hold: (on) => { setFrozen(on); o.hold(on); }, grab: () => { /* (this game's mouse is never taken) */ }, letGo: () => { /* nor let go */ }, over: o.over, live: () => undefined, pad: menuPad, photo: o.photo });
  addEventListener('keydown', (e) => { if (waiting() || !(m.holding || m.keyed)) return; m.key(e); e.stopPropagation(); }, true);
  return m;
}
