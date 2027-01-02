// How a part or a panel comes in, goes, and says it changed: one of the game's own ways of moving (theme.json `moves`, src/game/kit/screens.ts MoveMade), by
// transform and opacity alone, run by the browser. One who asked their device for less movement sees none of it.
import { movesOf, type Move, type Theme } from '../../game/kit/screens';
import { calm } from './beat';

export function play(el: HTMLElement, m: Move | undefined, way: 'in' | 'out' | 'change', t: Theme): Animation | null {
  const all = movesOf(t), k = m && Object.hasOwn(all, m.how) ? all[m.how] : undefined; if (!m || !k || calm()) return null;
  const at = (f: number): string => `translate(${(k.x ?? 0) * f}px, ${(k.y ?? 0) * f}px) rotate(${(k.turn ?? 0) * f}deg) scale(${1 + ((k.scale ?? 1) - 1) * f})`, moves = k.x || k.y || k.turn || (k.scale ?? 1) !== 1;
  // (its own opacity is what it comes to, not 1: a style may have it half seen through)
  const there: Keyframe = { ...(moves ? { transform: at(1) } : {}), ...(k.solid !== undefined ? { opacity: k.solid } : {}) }, still: Keyframe = moves ? { transform: 'none' } : {}, over: Keyframe[] = k.past && moves ? [{ transform: at(-k.past), offset: 0.65 }] : [];
  const keys = way === 'change' ? [still, { ...there, offset: 0.35 }, ...over, still] : way === 'in' ? [there, ...over, still] : [still, there];
  return el.animate(keys, { duration: (m.secs ?? k.secs ?? 0.2) * 1000, delay: (m.after ?? 0) * 1000, easing: way === 'out' ? 'ease-in' : 'cubic-bezier(.2,.8,.3,1)', fill: way === 'out' ? 'both' : 'backwards' });
}
