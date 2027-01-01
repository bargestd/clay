// His dock (Kobina, 1 Jan 2027: "since it's a beach house, he should have his own boat docked and a jet ski"): the stair down the bluff, the jetty and its two landings, made and lit with the
// house (wasm/accra-home make/dock.rs) and drawn in its material. The boat and the jet ski are the game's own craft (src/render/craft.ts), placed like any other: F takes them.
//
// Cost: one draw; past the house's own reach its far form, a few hundred triangles, one draw. Its lanterns are baked, and told to the light system for what has no baked light.
import * as THREE from 'three';
import { F_BAKED, F_NIGHT, F_SIDE_GLOW } from '../render/lights/records';
import type { SharedUniforms } from '../render/materials';
import { stationMaterial, told, type StationTold } from '../rail/stationLook';
import { HomeWork } from '../wasm/home/accra_home.js';
import { LIST, type House } from './house';

const flat = (a: number[][]): Float32Array => Float32Array.from(a.flat());
export class Dock {
  /** hidden in the editor */ off = false; readonly root = new THREE.Group(); readonly work: HomeWork; readonly at: [number, number, number, number]; private readonly t: StationTold; private readonly near: THREE.Mesh; private readonly far: THREE.Mesh;
  /** before the house as it stands, its heights from the sea's own level */
  constructor(private readonly scene: THREE.Scene, shared: SharedUniforms, private readonly house: House, shadows: boolean, /** where it stands, when it was moved by hand: east, north, its turn */ at?: [number, number, number]) {
    const { out, side, scale, area } = LIST.dock, own = house.world(side, -out, 0), [e, n, turn] = at ?? [own[0], own[1], house.at[3]], s = 1 / scale; this.at = [e, n, 0, turn]; this.work = new HomeWork(flat(LIST.dockBlocks), flat(LIST.dockFloors), new Float32Array(0), Float32Array.from(area));
    this.root.name = 'hero_dock'; this.root.position.set(e, 0, -n); this.root.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn); this.root.updateMatrixWorld(true); this.t = told(shared); this.t.uStLight.value = house.t.uStLight.value; this.t.uStWay.value.setFromMatrix4(this.root.matrixWorld);
    const look = stationMaterial(this.t, [s, 0]), mesh = (name: string): THREE.Mesh => { const o = new THREE.Mesh(house.geometry(house.bin!, name), look); o.name = `hero_${name}`; o.castShadow = shadows; o.receiveShadow = true; o.matrixAutoUpdate = false; o.matrix.makeScale(s, s, s); o.geometry.computeBoundingSphere(); this.root.add(o); o.updateMatrixWorld(true); return o; };
    this.near = mesh('dock'); this.far = mesh('dockfar'); scene.add(this.root); }
  /** what is moored at it, as the world's placed things are written */
  boats(): { id: string; asset: string; name: string; x: number; y: number; dz: number; turn: number; scale: [number, number, number] }[] { const c = Math.cos(this.at[3]), s = Math.sin(this.at[3]); return LIST.dock.boats.map((asset, i) => { const [x, y, a] = LIST.dockBoats[i]; return { id: i ? 'hero-jetski' : 'hero-boat', asset: i ? `${asset}#0` : asset, name: i ? 'His jet ski' : 'His boat', x: +(this.at[0] + x * c - y * s).toFixed(2), y: +(this.at[1] + x * s + y * c).toFixed(2), dz: 0, turn: +(a + this.at[3]).toFixed(4), scale: [1, 1, 1] }; }); }
  lights(): Float32Array { const o: number[] = [], c = Math.cos(this.at[3]), s = Math.sin(this.at[3]); for (const [x, y, z, , , , cd] of LIST.dockLamps) o.push(this.at[0] + x * c - y * s, z, -(this.at[1] + x * s + y * c), 9, 0, -1, 0, 0.05, cd * 1.06, cd * 0.95, cd * 0.75, 0.55, 0.15, 0, F_SIDE_GLOW | F_NIGHT | F_BAKED, 0, 0, 0, 0, 0); return Float32Array.from(o); }
  solids(): Float64Array { return this.work.solids(...this.at); }
  update(camera: THREE.Camera, night: number): void { const r = this.house.reach, d = Math.max(0, Math.hypot(camera.position.x - this.at[0], camera.position.z + this.at[1]) - 45); this.root.visible = d < r.far && !this.off; this.near.visible = d < r.whole; this.far.visible = !this.near.visible; this.t.uStLamp.value.set(0, night * 3.2, 0, this.near.castShadow ? 0 : 1); this.t.uStGate.value.z = 0; }
  dispose(): void { this.scene.remove(this.root); this.near.geometry.dispose(); this.far.geometry.dispose(); this.work.free(); }
}
