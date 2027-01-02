// The editor's UI on nothing (playground/editor.html, dev only; Kobina, 26 Dec 2026: "only load a blank canvas (no map,
// building, NOTHING) to test the UI"). The editor itself is the real one (src/editor/boot.tsx), with the host a
// project opens on too (src/editor/blank/bare.ts): a flat floor, a camera and
// the editor's own overlay, and here every row the city has. A game system that is not here is `nothing`, which takes any call and does nothing, so its rows and panels open, and what they set is not seen in the view.
// The page reloads only when a file it loaded itself changes (the dev server tells every open page to reload for any
// file that any of them uses: the game's are let pass here).
// Nothing leaves the page: the edits start empty, Save keeps none, and requests that write to the dev server are refused.
//   ?q=<preset>&qset=...   as in the game
import * as THREE from 'three';
import { accra } from '../../games/accra/editor';
import '../style.css';
import { getQuality } from '../core/quality';
import { fetchJson, type Manifest } from '../data/manifest';
import { WorldEdits } from '../data/worldEdits';
import { openBare } from '../editor/blank/bare';
import { Frame } from '../geo/frame';
import { GameLights } from '../render/lights/gameLights';
import { EditStore } from '../roads/edits';

/** the city's own lists, which the editor reads for its rows and its search: empty here (null: not there) */
const CITY: Record<string, unknown> = {
  'places.json': [], 'bookmarks.json': [], 'landmarks.json': [], 'names.json': { v: 1, cats: [], pts: [], roads: [] }, 'water.json': { bodies: [] },
  'rail/routes.json': { routes: [] }, 'ways-baked.json': {}, 'ways-edit.json': { names: [], ways: [] }, 'ground/grass_patches.bin': null,
};

const send = window.fetch.bind(window);
window.fetch = (input, init) => {
  const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
  // (no live roads here: each asking is answered as one a newer has taken the place of, which the editor passes over)
  if ((input instanceof Request ? input.url : String(input)).includes('/__roadlive')) return Promise.resolve(new Response('{"superseded":true}\n'));
  if (method === 'GET' || method === 'HEAD') {
    const file = /\/data\/[^/]+\/+([^?]+)/.exec(input instanceof Request ? input.url : String(input))?.[1];
    return file && file in CITY ? Promise.resolve(CITY[file] === null ? new Response(null, { status: 404 }) : Response.json(CITY[file])) : send(input, init);
  }
  // (the panels of playground/panels.html are this page's own to change: ?panels=samples)
  if (String(input) === '/__engine/samples') return send(input, init);
  console.info(`not sent from this page: ${method} ${input instanceof Request ? input.url : String(input)}`);
  return Promise.resolve(new Response('{"ok":false,"error":"nothing is written from this page"}', { status: 403, headers: { 'Content-Type': 'application/json' } }));
};

import.meta.hot?.on('vite:beforeFullReload', (m) => {
  const file = m.triggeredBy, loaded = (window as unknown as { __loaded: Set<string> }).__loaded;
  if (!file || [...loaded].some((p) => p.length > 1 && file.endsWith(p))) return;
  // (Vite's client passes over a reload that is for another page)
  m.path = '/another-page.html';
});

async function start(): Promise<void> {
  const manifest = await fetchJson<Manifest>('manifest.json'), level = 10, dataRoot = `${import.meta.env.BASE_URL}data/v1/`;
  const worldEdits = new WorldEdits(), cityEdits = new EditStore();
  worldEdits.save = cityEdits.save = () => Promise.resolve('browser');
  await openBare({
    q: getQuality(new URLSearchParams(location.search)), frame: new Frame(manifest.frame), manifest, dataRoot, level, shadows: false, worldEdits, cityEdits, game: accra,
    dress({ scene, camera, terrain }) {
      scene.background = new THREE.Color(0x26282b);
      const lamp = new THREE.DirectionalLight(0xffffff, 3), grid = new THREE.GridHelper(1000, 100, 0x55585c, 0x34373a);
      lamp.position.set(-2, 4, 3);
      scene.add(new THREE.HemisphereLight(0xffffff, 0x999999, 3), lamp, grid);
      let night = false;
      return {
        night: () => night, setNight: (v) => { night = v; },
        // (the placed lights' own book, with nothing that draws them)
        lights: new GameLights({ lights: null, data: () => worldEdits.data, told: (k) => worldEdits.edit(k, () => undefined), ground: (x, y) => terrain.heightAt(x, y), night: () => night, around: () => null, dataRoot }),
        // (the floor's lines go with the camera, ten metres at a time)
        frame: () => { grid.position.set(Math.round(camera.position.x / 100) * 100, level, Math.round(camera.position.z / 100) * 100); },
      };
    },
  });
}
void start();
