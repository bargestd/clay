// The two places along the bottom a dock's tab can be shown in, where a window has them (`lows`, ../ui/dockFloat.tsx): `under`, under the view and between
// the docks; `bottom`, the whole width, as the city's Assets and Graphs are (Kobina, 2 Jan 2027). Each shows one tab at a time and is sized by its top
// edge. A tab stays filed in its dock group meanwhile, as one in a window does. Kept in this browser.
import { create } from 'zustand';

export type Low = 'under' | 'bottom';
export const LOWS: readonly { id: Low; name: string; icon: string }[] = [{ id: 'under', name: 'Under the view', icon: 'fr.under' }, { id: 'bottom', name: 'Along the bottom', icon: 'gx.bottom' }];
export const LOW_H = 200;
interface Kept { /** the tabs in one of them */ at: Record<string, Low>; /** the one each shows */ on: Record<Low, string | null>; h: Record<Low, number> }
export interface LowState extends Kept { put(tab: string, where: Low | null): void; show(tab: string): void; hide(where: Low): void; size(where: Low, h: number): void; reset(): void }

export const createLows = (key: string, first: Record<string, Low> = {}) => create<LowState>((set, get) => {
  const born = (): Kept => ({ at: { ...first }, on: { under: Object.keys(first).find((t) => first[t] === 'under') ?? null, bottom: Object.keys(first).find((t) => first[t] === 'bottom') ?? null }, h: { under: LOW_H, bottom: 260 } });
  const load = (): Kept => { try { const j = JSON.parse(localStorage.getItem(key) ?? 'null') as Kept | null; if (j?.at && j.on && j.h) return { at: j.at, on: { under: j.on.under ?? null, bottom: j.on.bottom ?? null }, h: { under: Number(j.h.under) || LOW_H, bottom: Number(j.h.bottom) || 260 } }; } catch { /* none kept */ } return born(); };
  const put = (p: Partial<Kept>): void => { set(p); const { at, on, h } = get(); try { localStorage.setItem(key, JSON.stringify({ at, on, h })); } catch { /* private mode */ } };
  return {
    ...load(),
    put(tab, where) {
      const s = get(), { [tab]: was, ...at } = s.at, on = { ...s.on };
      if (!where && !was) return;
      if (was && on[was] === tab) on[was] = Object.keys(at).find((t) => at[t] === was) ?? null;
      if (where) { at[tab] = where; on[where] = tab; }
      put({ at, on });
    },
    show: (tab) => { const w = get().at[tab]; if (w) put({ on: { ...get().on, [w]: tab } }); },
    hide: (w) => put({ on: { ...get().on, [w]: null } }),
    size: (w, h) => put({ h: { ...get().h, [w]: h } }),
    reset: () => put(born()),
  };
});
export type UseLow = ReturnType<typeof createLows>;
