// Chale City Mall's shops (src/mall/city.ts), one row each under "Chale City Mall": clicked in the view through their windows or inside them, or in Layers.
// The mall's own building is a hand-built model (landmarks.tsx), which a click on its walls and walkways picks. Properties (src/editor/panels/mallShop.tsx)
// has what a shop is, whether its shutter is down whatever the hour, and the mall's hours. Saved in world.json `settings.mall`; where the shops are and what
// is in them is the plan's and the fit-out's (tools/mall/plan.py, wasm/accra-mall), so nothing here moves them.
import * as THREE from 'three';
import { MENU_HIT, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import type { SettingValue } from '../../data/worldEdits';
import { LANDMARKS } from '../../hero/landmarks.gen';
import plan from '../../mall/plan.json';
import shops from '../../mall/shops.json';
import { entity, type AccraModule } from '../accra';
import { host } from '../host';
import { shellHit } from './landmarks';

export const MALL = 'g:mall', KEY = 'mall';
export const SHOPS = shops as { id: string; name: string; slogan: string; trade: string }[];
const at = LANDMARKS.find((l) => l.id === 'accra-mall')!.anchor;
/** the floor a shop is on, over the building's own ground: the plan's upstairs, else its walkways' (they step down to the west) */
const UP = 4.7;
const middle = (i: number): [number, number] => { const r = plan.units[i].ring; let x = 0, y = 0; for (let k = 0; k < r.length; k += 2) { x += r[k]; y += r[k + 1]; } return [(x * 2) / r.length, (y * 2) / r.length]; };
const level = (i: number): number => ((plan.units[i] as { up?: boolean }).up ? UP : 0);

function shopEntity(i: number, shut: Set<string>): EntityBase {
  const s = SHOPS[i], [x, y] = middle(i), g = host().terrain.heightAt(at[0], at[1]);
  return entity({ id: `mallshop:${s.id}`, name: s.name, kind: 'mallshop', parentId: MALL, position: [at[0] + x, g + level(i), -(at[1] + y)], data: { i, shut: shut.has(s.id), undeletable: true } });
}

/** what is kept: the hours where they are not the mall's own, the shops shut by hand */
function write(): void {
  const s = useEditor.getState().entities, g = s[MALL], out: Record<string, SettingValue> = {}, all = host().worldEdits.data.settings; if (!g) return;
  if (Number(g.data.opens ?? 9) !== 9) out.opens = Number(g.data.opens);
  if (Number(g.data.shuts ?? 21) !== 21) out.shuts = Number(g.data.shuts);
  const shut = SHOPS.filter((x) => s[`mallshop:${x.id}`]?.data.shut).map((x) => x.id); if (shut.length) out.shut = shut.join(',');
  if (Object.keys(out).length) all[KEY] = out; else delete all[KEY];
}
let queued = false;
const later = (): void => { if (queued) return; queued = true; queueMicrotask(() => { queued = false; write(); }); };

/** what of the mall's inside a click meets first: a shop (0 and up), the mall itself (-1), or nothing of it */
export function mallAt(probe: MenuProbe): { shop: number; distance: number } | null { return host().mall()?.pick(probe.ray) ?? null; }

function hit(probe: MenuProbe): MenuHitCandidate | null {
  const m = mallAt(probe); if (!m || m.shop < 0) return null;
  // (the building's own walls and roof in front of it leave the click to the building)
  const wall = shellHit(probe.ray); if (wall && wall.distance < m.distance - 0.3) return null;
  return { entityId: `mallshop:${SHOPS[m.shop].id}`, kind: 'mallshop', subject: null, specificity: MENU_HIT.PART, distance: m.distance };
}

export function mallShopsModule(): AccraModule {
  return {
    id: 'mallshops', title: 'Chale City Mall', kind: 'mallshop',
    seed() {
      const d = host().worldEdits.data.settings[KEY] ?? {}, shut = new Set(String(d.shut ?? '').split(',').filter(Boolean));
      return [entity({ id: MALL, name: 'Chale City Mall', kind: 'mallshop', data: { opens: Number(d.opens ?? 9), shuts: Number(d.shuts ?? 21), undeletable: true } }), ...SHOPS.map((_, i) => shopEntity(i, shut))];
    },
    apply: later,
    removed() { /* undeletable */ },
    save: write,
    gizmo: () => null,
    duplicable: () => false,
    bounds(e, out) {
      const g = host().terrain.heightAt(at[0], at[1]), all = e.id === MALL ? SHOPS.map((_, i) => i) : [Number(e.data.i)]; out.makeEmpty(); const v = new THREE.Vector3();
      for (const i of all) { const r = plan.units[i].ring, z = level(i); for (let k = 0; k < r.length; k += 2) for (const h of [z - (z ? 0 : 1), z + 3.6]) out.expandByPoint(v.set(at[0] + r[k], g + h, -(at[1] + r[k + 1]))); }
      return true;
    },
    contextMenu: { hitTest: hit, provider: () => null },
  };
}
