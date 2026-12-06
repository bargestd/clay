// Ground painted in the editor (Paint Ground: Clay's Paint Texture brush with the game's ground classes). The ground
// classes are the pipeline's 10 m cells (ground.py: laterite, earth, grass, leaves, sparse, sand, mud, rock, concrete,
// water); a painted cell takes the painted class (what the terrain's ground textures, its grass and the grass blades
// read) and how strongly the class's colour replaces the photograph there. Painting is kept as layers, each one class
// (or an eraser) and a strength (0..255) per cell of the blocks it touched; composed in order, the last layer to paint a
// cell wins it, more of the same class adds up, the eraser takes it back. Saved in world.json `paint`.

/** the classes a brush paints (the ground classes 0..8: water is the water tools', and is never painted over) */
export const PAINT_CLASSES = [
  { name: 'Laterite', colour: '#9a5b3e' },
  { name: 'Earth', colour: '#7b6552' },
  { name: 'Grass', colour: '#5f7e3d' },
  { name: 'Leaves', colour: '#3f5b30' },
  { name: 'Sparse', colour: '#8b845b' },
  { name: 'Sand', colour: '#cbb78e' },
  { name: 'Mud', colour: '#5b4b3d' },
  { name: 'Rock', colour: '#77726b' },
  { name: 'Concrete', colour: '#9c9b97' },
];
/** the ground's look, painted with the same brush over any ground and any road (Kobina, 3 Dec 2026: "make it possible
 *  to edit dirt places ... the tooling should now allow doing all of these manually"): each a channel of its own, 0 to
 *  1 a cell, on the 10 m cells, added up stroke on stroke and taken back by its eraser (Shift); the shaders smooth it
 *  across the cells and draw the detail themselves (src/render/groundLook.ts). Wet: damp and dark, then mud, then water
 *  standing in the hollows and ruts; Leaves: fallen leaves; Dust: pale dust over everything; Bumps: the ground rougher,
 *  mounds and clods */
export const LOOK_CLASSES = [
  { name: 'Wet', colour: '#3d6077', hint: 'damp and dark, then mud, then water standing in the hollows' },
  { name: 'Leaves', colour: '#9a6224', hint: 'fallen leaves, dried and green' },
  { name: 'Dust', colour: '#cdb08a', hint: 'pale dust over the ground and the roads' },
  { name: 'Bumps', colour: '#6f5a46', hint: 'rougher ground: mounds, clods and dips' },
];
/** a look channel's class (LOOK + channel), and its eraser's (LOOK_ERASE + channel) */
export const LOOK = 32;
export const LOOK_ERASE = 48;
export const isLook = (cls: number): boolean => cls >= LOOK && cls < LOOK_ERASE + LOOK_CLASSES.length;
/** the ground classes' water: never painted */
export const WATER_CLASS = 9;
/** a block's look among the composed tiles (its key after this) */
export const LOOK_KEY = 'look:';
/** an eraser layer's class */
export const ERASE = 255;
/** a water body's dry layer (src/editor/modules/water.tsx: the cells a reshaped body no longer covers) paints its land
 *  class with this bit set: the only paint that may lay a class over the pipeline's water */
export const DRY = 0x80;
/** a cell's class becomes the painted one from this strength on (below it, only its colour is tinted) */
export const CLASS_FROM = 96;
/** ground cell (m) */
export const CELL = 10;

/** cells along a block's edge */
export const cellsPerBlock = (chunk: number): number => Math.round(chunk / CELL);

export interface PaintLayerRec { id: string; name: string; cls: number; visible: boolean; tiles: Record<string, string> }

/** a block's composed paint: per cell, the class (ERASE: as it was) and the strength */
export function composePaint(layers: readonly { cls: number; tile: Uint8Array | undefined }[], n: number): Uint8Array | null {
  let out: Uint8Array | null = null;
  for (const { cls, tile } of layers) {
    if (!tile || isLook(cls)) continue;
    out ??= new Uint8Array(n * n * 2).fill(0);
    for (let c = 0; c < n * n; c++) {
      const v = tile[c];
      if (!v) continue;
      const k = c * 2;
      if (cls === ERASE) {
        out[k + 1] = Math.max(0, out[k + 1] - v);
        if (!out[k + 1]) out[k] = 0;
      } else if (out[k + 1] && out[k] === cls) out[k + 1] = Math.min(255, out[k + 1] + v);
      else { out[k] = cls; out[k + 1] = v; }
    }
  }
  if (out && !out.some((v, i) => i & 1 && v > 0)) return null;
  return out;
}

/** a block's composed look: per cell its four channels (wet, leaves, dust, bumps), 0..255; none where no look layer
 *  painted it */
export function composeLook(layers: readonly { cls: number; tile: Uint8Array | undefined }[], n: number): Uint8Array | null {
  let out: Uint8Array | null = null;
  for (const { cls, tile } of layers) {
    if (!tile || !isLook(cls)) continue;
    out ??= new Uint8Array(n * n * 4);
    const erase = cls >= LOOK_ERASE, ch = cls - (erase ? LOOK_ERASE : LOOK);
    for (let c = 0; c < n * n; c++) {
      const v = tile[c];
      if (!v) continue;
      const k = c * 4 + ch;
      out[k] = erase ? Math.max(0, out[k] - v) : Math.min(255, out[k] + v);
    }
  }
  if (out && !out.some((v) => v > 0)) return null;
  return out;
}

/** a layer's tile (a strength a cell) as world.json keeps it */
export function packPaint(t: Uint8Array): string {
  let s = '';
  for (let i = 0; i < t.length; i += 8192) s += String.fromCharCode(...t.subarray(i, i + 8192));
  return btoa(s);
}

export function unpackPaint(b64: string): Uint8Array {
  const s = atob(b64), t = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) t[i] = s.charCodeAt(i);
  return t;
}

/** the saved layers composed for every block they touch (a block's look under `look:` and its key) */
export function composeSaved(layers: readonly PaintLayerRec[] | undefined, n: number): Map<string, Uint8Array> {
  const out = new Map<string, Uint8Array>();
  const vis = (layers ?? []).filter((l) => l.visible);
  const keys = new Set(vis.flatMap((l) => Object.keys(l.tiles)));
  for (const k of keys) {
    const list = vis.map((l) => ({ cls: l.cls, tile: l.tiles[k] ? unpackPaint(l.tiles[k]) : undefined }));
    const t = composePaint(list, n);
    if (t) out.set(k, t);
    const lk = composeLook(list, n);
    if (lk) out.set(LOOK_KEY + k, lk);
  }
  return out;
}
