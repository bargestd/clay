// A sheet of the street's outfits (Kobina, 31 Oct 2026: what people wear in Accra), drawn by the editor's people viewer
// (src/editor/peoplePreview.ts: the game's geometry and its own people program), without the game. On a dev server
// whose people pack is the one to look at: /tools/npc/outfitsheet.html, then window.sheet(groups, cols) from a script
// (tools/npc/outfitsheet.mjs takes a picture of it).
import { DEFAULT_LOOK, PeopleStage, type PersonLook } from '../../src/editor/peoplePreview';

interface Cell {
  label: string; sub?: string; body: string; look: Partial<PersonLook>;
  /** a clip held so many seconds in (a stride's middle reads best), the camera about them, how close, where it looks */
  clip?: string; t?: number; turn?: number; zoom?: number; aim?: number; w?: number; h?: number;
}
interface Group { title: string; cells: Cell[]; cols?: number }

declare global { interface Window { sheet(groups: Group[], cols?: number): Promise<number> } }

window.sheet = async (groups, cols = 6) => {
  const root = document.getElementById('sheet')!;
  root.innerHTML = '';
  const canvas = document.createElement('canvas');
  const stage = new PeopleStage(canvas, '/data/v1/npc/');
  await stage.ready();
  stage.playing = false;
  stage.moving = false;
  let n = 0;
  for (const g of groups) {
    const h3 = document.createElement('h3');
    h3.textContent = g.title;
    const grid = document.createElement('div');
    grid.className = 'grid';
    const w0 = g.cells[0]?.w ?? 300;
    grid.style.gridTemplateColumns = `repeat(${g.cols ?? cols}, ${w0}px)`;
    root.append(h3, grid);
    for (const c of g.cells) {
      const body = stage.bodies.find((b) => b.name === c.body);
      if (!body) continue;
      stage.show(body.index);
      stage.look = { ...DEFAULT_LOOK, ...c.look };
      stage.turn = c.turn ?? 0.35;
      stage.tilt = 0.06;
      stage.zoom = c.zoom ?? 1.05;
      stage.aim = c.aim ?? 0.92;
      stage.hold(c.clip ?? (body.female ? 'walkF' : 'walk'), c.t ?? 0.3);
      const w = c.w ?? 300, h = c.h ?? 480;
      stage.draw(w, h, 0);
      const cell = document.createElement('div');
      cell.className = 'cell';
      const img = document.createElement('canvas');
      img.width = canvas.width; img.height = canvas.height;
      img.getContext('2d')!.drawImage(canvas, 0, 0);
      const span = document.createElement('span');
      span.textContent = c.label;
      if (c.sub) { const em = document.createElement('em'); em.textContent = c.sub; span.append(em); }
      cell.append(img, span);
      grid.append(cell);
      n++;
    }
  }
  stage.dispose();
  return n;
};
