// What a project's scripts act on, where its things are drawn by the engine (src/render/placedAssets.ts, src/render/lights): the editor's
// Play and an exported game run them on the same one. What is particular to either is told to it.
import * as THREE from 'three';
import { shaking } from '../camera/shake';
import type { AssetPlace } from '../data/worldEdits';
import type { LocalLights } from '../render/lights';
import { modelIdOf, type GameLights } from '../render/lights/gameLights';
import type { PlacedAssets } from '../render/placedAssets';
import type { On } from './files';
import { elseOf, type World } from './kinds';
import type { Stage } from './run';

/** the scripts on the floor's blocks, as its settings keep them */
export function onBlocks(raw: unknown): Record<string, On[]> {
  try { const o = JSON.parse(String(raw || '{}')) as Record<string, unknown>; return Object.fromEntries(Object.entries(o).filter(([, l]) => Array.isArray(l))) as Record<string, On[]>; } catch { return {}; }
}
export interface Theirs extends Pick<Stage, 'things' | 'hour' | 'say' | 'bad' | 'areas' | 'entered' | 'moments' | 'rain' | 'doors'> {
  /** what else there is for a script (./kinds.ts): what the world holds, and who draws it or plays it */
  world?: World;
  placed: PlacedAssets; lights: GameLights; lamps: LocalLights | null; camera: THREE.Camera;
  ground(x: number, y: number): number;
  /** whoever plays, where that is not the camera (null: it is, just now) */
  player?(): { x: number; y: number; z: number } | null;
  /** a block's side (m), and the floor's settings: which blocks there are and what is on them */
  side: number; floor(): { blocks?: unknown; scripts?: unknown };
}
export function stageOn(o: Theirs): Stage & { end(): void } {
  const { placed: d, lights: L, side } = o, at = new THREE.Vector3(), moved = new Map<string, AssetPlace>();
  return {
    things: o.things, hour: o.hour, say: o.say, shake: (n, kind) => shaking.kick(n, kind), bad: o.bad, areas: o.areas, entered: o.entered, moments: o.moments, rain: o.rain, doors: o.doors, ...(o.world && elseOf(o.world, L)),
    blockAt: (x, y) => `${Math.round(x / side)},${Math.round(y / side)}`,
    blocks: () => { const f = o.floor(), has = new Set(String(f.blocks ?? '0,0').split(' ')); return Object.entries(onBlocks(f.scripts)).filter(([k]) => has.has(k)).map(([id, on]) => { const [i, j] = id.split(',').map(Number); return { id, x: i * side, y: j * side, side, on }; }); },
    player: () => { const who = o.player?.(); if (who) return who; const c = o.camera.position; return { x: c.x, y: -c.z, z: c.y - o.ground(c.x, -c.z) }; },
    drawn: () => d.placed,
    show(list) {
      d.moveAll(list);
      let lit = false;
      for (const p of list) {
        moved.set(p.id, p.scale[0] ? p : { ...p, hidden: true });
        lit ||= !!L.book.models[modelIdOf(p)];
        o.lamps?.touch(at.set(p.x, o.ground(p.x, p.y) + p.dz, -p.y), 4);
      }
      if (lit) L.derive(moved);
    },
    lights: () => L.book.all().map((l) => ({ id: l.id, name: l.name ?? l.id })),
    light: (now) => L.play(now && new Map(now)),
    /** the lamps that went with things, back where those are saved to be */
    end() { if (moved.size) L.derive(); for (const d of Object.values(o.doors ?? {})) d.letGo(); },
  };
}
