// Where in the picture sky can show: what draws a sky or something in it (src/sky/volumetricSky.ts, src/systems/clouds) works those rows out and no others.
import * as THREE from 'three';

/** The sea plane and the terrain cover every direction that meets them within this distance (m; the far plane is at
 *  90 km and the sea reaches 88 km from the camera), and beyond it the Earth's own horizon does. */
const COVERED_TO = 85000;
const EARTH_R = 6360000;
/** kept below the lowest direction that can show sky (rad): the rows in it are computed but never seen, so the edge
 *  of the scissored region, where the temporal history is a frame late, stays out of the picture */
const FLOOR_MARGIN = THREE.MathUtils.degToRad(1.5);
/** sample grid for the lowest sky row */
const FLOOR_COLS = 17, FLOOR_ROWS = 64;

/** The lowest row of the screen (NDC y, -1 bottom to 1 top) with a direction that can show sky; 2 = none. Every
 *  direction lower than the sea's far edge and the Earth's horizon (whichever is lower) ends on the ground, which
 *  the city's own render covers. Sampled on a grid, so any camera orientation works; a camera without roll gets a
 *  band across the top of the screen. */
export function lowestSkyRow(camera: THREE.PerspectiveCamera): number {
  const e = camera.matrixWorld.elements, p = camera.projectionMatrix.elements;
  const ry = e[1], uy = e[5], fy = -e[9];               // world-up components of the camera's right, up and forward
  const ta = 1 / p[0], t = 1 / p[5];                    // tan of half the horizontal and vertical fields of view
  const h = Math.max(camera.position.y, 1);
  const dip = Math.max(Math.atan(h / COVERED_TO), Math.acos(EARTH_R / (EARTH_R + h)));
  const s = Math.sin(dip + FLOOR_MARGIN);
  for (let j = 0; j <= FLOOR_ROWS; j++) {
    const y = (-1 + (2 * j) / FLOOR_ROWS) * t;
    for (let i = 0; i < FLOOR_COLS; i++) {
      const x = (-1 + (2 * i) / (FLOOR_COLS - 1)) * ta;
      if (fy + ry * x + uy * y >= -s * Math.sqrt(1 + x * x + y * y)) return j < 2 ? -1 : -1 + (2 * (j - 2)) / FLOOR_ROWS;
    }
  }
  return 2;
}
