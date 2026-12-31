// The mall's boards: menus, aisle signs, the shops' names behind their tills, the strips over their shelves and their posters. Painted beforehand into one
// picture of a few sheets (tools/mall/boards.mjs), drawn as one mesh.
import * as THREE from 'three';
import { memory } from '../stream/memory';
import { loadKtx2 } from '../render/ktx2';
import cells from './boards.json';

/** how a board burns: menus and aisle signs are lit boxes, a shop's name nearly, posters and strips a little */
const glow = (id: number): number => (id < 200 ? 1.4 : id < 400 ? 1 : id < 600 ? 0.5 : id < 800 ? 0.45 : id < 900 ? 0.7 : id < 1100 ? 0.1 : 1.1);
/** boards that lean back, by how much for each metre up: a cash machine's screen */
const LEANS: Record<number, number> = { 1215: 0.354 };
/** `at`: middle (3), the way along (2), width, height, which (boards.json) */
export async function boards(renderer: THREE.WebGLRenderer, at: number[][], lamps: { value: number }, whole: boolean): Promise<THREE.Mesh | null> {
  const known = at.filter((q) => (cells as Record<string, number[]>)[q[7]]);
  if (!known.length) return null;
  const art = await loadKtx2(renderer, [`${import.meta.env.BASE_URL}textures/mall_boards${whole ? '' : '_small'}.ktx2`], { aniso: 8 });
  memory.add('mall boards', art.gpuBytes);
  const n = known.length * 4, pos = new Float32Array(n * 3), nrm = new Int8Array(n * 4), cell = new Float32Array(n * 4), index = new Uint16Array(known.length * 6);
  known.forEach(([x, y, z, dx, dy, w, h, id], i) => {
    const q = (cells as Record<string, number[]>)[id], o = i * 4, lean = LEANS[id] ?? 0, up = Math.hypot(1, lean);
    for (let k = 0; k < 4; k++) { const a = k === 1 || k === 2 ? 1 : -1, b = k > 1 ? 1 : -1, back = (lean * b * h) / 2; pos.set([x + (dx * a * w) / 2 - dy * back, z + (b * h) / 2, -(y + (dy * a * w) / 2 + dx * back)], (o + k) * 3); nrm.set([(dy * 127) / up, (lean * 127) / up, (dx * 127) / up, 0], (o + k) * 4); cell.set([q[1] + (a > 0 ? q[3] : 0), q[2] + (b > 0 ? 0 : q[4]), q[0], glow(id)], (o + k) * 4); }
    index.set([o, o + 1, o + 2, o, o + 2, o + 3], i * 6);
  });
  const geo = new THREE.BufferGeometry(), m = new THREE.MeshStandardMaterial({ roughness: 0.55 });
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 4, true)); geo.setAttribute('cell', new THREE.BufferAttribute(cell, 4)); geo.setIndex(new THREE.BufferAttribute(index, 1));
  m.onBeforeCompile = (s) => {
    s.uniforms.uBoards = { value: art.textures[0] }; s.uniforms.uMallLamps = lamps;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 cell; varying vec4 vCell;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCell = cell;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform highp sampler2DArray uBoards; uniform float uMallLamps; varying vec4 vCell;')
      .replace('#include <color_fragment>', 'vec3 bC = texture(uBoards, vec3(vCell.xy, floor(vCell.z + 0.5))).rgb; diffuseColor.rgb *= bC;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += bC * vCell.w * uMallLamps;');
  };
  m.customProgramCacheKey = () => 'mall-boards';
  const mesh = new THREE.Mesh(geo, m); mesh.name = 'mall boards'; mesh.matrixAutoUpdate = false; mesh.receiveShadow = true;
  return mesh;
}
