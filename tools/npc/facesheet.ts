// A sheet of the Sketchfab people's faces drawn by the editor's own preview (src/editor/facePreview.ts, the game's GLSL),
// without the game: for checking face and hair settings against references. On a dev server:
//   /tools/npc/facesheet.html, then window.sheet([{ label, slot, patch, style, turn, zoom, size }], cols) from a script
//   (tools/npc/facesheet.mjs takes a picture of it). `patch`: a face's numbers over the slot's as they come.
import { FaceStage, defaultLook, previewLevel } from '../../src/editor/facePreview';
import { FACE_DEFAULTS, setFace, type FaceParams } from '../../src/npc/faces';

interface Cell { label?: string; slot: number; patch?: Partial<FaceParams>; style?: number; turn?: number; zoom?: number; size?: number; outfit?: string; lower?: number }

declare global { interface Window { sheet(cells: Cell[], cols?: number, level?: number): Promise<number> } }

/** `level`: the people's level of detail drawn (3 close, as the library; 0 near, 1 middle, 2 far) */
window.sheet = async (cells, cols = 4, level = 3) => {
  previewLevel(level);
  const grid = document.getElementById('grid')!;
  grid.innerHTML = '';
  grid.style.gridTemplateColumns = `repeat(${cols}, ${cells[0]?.size ?? 360}px)`;
  const canvas = document.createElement('canvas');
  const stage = new FaceStage(canvas, '/data/v1/npc/');
  await stage.ready();
  for (const c of cells) {
    setFace(c.slot, { ...FACE_DEFAULTS[c.slot], ...(c.patch ?? {}) } as FaceParams);
    const look = { ...defaultLook(c.slot), ...(c.style !== undefined ? { style: c.style } : {}), ...(c.outfit ? { outfit: c.outfit } : {}) };
    stage.turn = c.turn ?? 0;
    stage.zoom = c.zoom ?? 1.2;
    stage.lower = c.lower ?? 0;
    const size = c.size ?? 360;
    stage.draw(c.slot, { ...FACE_DEFAULTS[c.slot], ...(c.patch ?? {}) } as FaceParams, look, size, size);
    const cell = document.createElement('div');
    cell.className = 'cell';
    const img = document.createElement('canvas');
    img.width = canvas.width; img.height = canvas.height;
    img.getContext('2d')!.drawImage(canvas, 0, 0);
    const span = document.createElement('span');
    span.textContent = c.label ?? '';
    cell.append(img, span);
    grid.append(cell);
  }
  stage.dispose(true);
  return cells.length;
};
