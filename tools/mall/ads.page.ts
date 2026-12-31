// What the picture maker is given for the shops' posters (tools/mall/ads.mjs runs this in the playground's page): each shop's sign as it hangs over its
// door, and a photograph of each thing the posters show, the pieces the shops are stocked with, drawn in the game's own materials.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import shops from '../../src/mall/shops.json';
import { MARKS } from '../../src/mall/marks';
import { mallMaterial } from '../../src/mall/material';
import { noShine } from '../../src/mall/shine';
import { geometry } from '../../src/mall/fitout';
import { Goods, numberOf } from '../../src/mall/goods';
import { Home } from '../../src/mall/home';
import { Piece } from '../../src/wasm/mall/accra_mall.js';
import { FACES, FILES, fitText } from './boards.page';

// (the pieces: wasm/accra-mall wares.rs and fit.rs; M: the packs' own meshes)
const M = 1000, BAG = 15, HAT = 16, CUSHION = 17, VASE = 18, BEAR = 19, BALL = 20, SCENT = 21, WIG = 22, WATCH = 23, RINGS = 24, BUST = 25, LAMP = 27, WOVEN = 28, CAR = 29, DRUM = 30, CAMERA = 31, POT = 32, WEIGHT = 33, SHOWN = 34, SUIT = 35, DUMMY = 36, GOWN = 37, BOLT = 38, TESTER = 39, JACKET = 1, FOLDED = 2;
// (pieces once made by hand that the shops sell as outside models now, as shops.rs `real` has them)
const REAL: Record<number, string> = { [HAT]: 'hat-bucket', [WATCH]: 'watch-gold', [CAMERA]: 'camera-slr', [POT]: 'casserole', 40: 'shoe-sneakers', 41: 'shoe-derby', 42: 'shoe-heels' };
/** one thing in a picture: which, its colour, where (x, y up, z towards who looks), its turn, its size */
type Thing = [number, number, number, number, number, number, number];
const W1 = 0xffffff, own = (id: string, turn = 0.5, c = W1, x = 0, z = 0, size = 1): Thing => [M + numberOf(id), c, x, 0, z, turn, size];
const SHOTS: Record<string, () => Thing[]> = {
  dumbbell: () => [[WEIGHT, 0xd62e32, 0, 0, 0, 2.2, 1]], trainers: () => [own('shoe-sneakers', 0.9, 0xe8e8e0), own('shoe-sneakers', 0.6, 0xe8e8e0, 0.13, -0.12)], jeans: () => [own('wear-jeans-dark', 0.15)], pot: () => [own('casserole', 0.4, 0xa82026)],
  bag: () => [[BAG, 0x7a4a2c, 0, 0, 0, 0.35, 1]], redbag: () => [[BAG, 0xb2283c, 0, 0, 0, 0.35, 1]], hat: () => [own('hat-bucket', 0.3, 0x202226)], shirt: () => [own('wear-shirt-white', 0.1)], bed: () => [own('bed-ribbed', 0.6)], derby: () => [own('shoe-derby', 0.9), own('shoe-derby', 0.7, W1, 0.13, -0.1)],
  heels: () => [own('shoe-heels', 1.2, 0xba1c2a), own('shoe-heels', 0.9, 0xba1c2a, 0.12, -0.1)], janes: () => [own('shoe-janes', 0.9), own('shoe-janes', 0.7, W1, 0.12, -0.1)], slides: () => [own('shoe-slides', 0.9), own('shoe-slides', 0.7, W1, 0.14, -0.1)], scent: () => [[SCENT, 0xe8b060, 0, 0, 0, 0.3, 1]],
  necklace: () => [[BUST, 0x181c22, 0, 0, 0, 0.2, 1]], waxdress: () => [own('wear-dress-wax', 0.15)], kaba: () => [own('wear-kaba', 0.15)], smock: () => [own('wear-smock', 0.15)], waxskirt: () => [own('wear-skirt-wax', 0.15)], goldwatch: () => [own('watch-gold', 0.12)], strapwatch: () => [own('watch-strap', 0.2)], cushion: () => [[CUSHION, 0xb06040 | 3, 0, 0, 0, 0.15, 1]], sofa: () => [own('pack-sofa', 0.5)],
};

/** the pictures, each a name and a JPEG */
export async function inputs(signs: number[]): Promise<[string, string][]> {
  await Promise.all(Object.entries(FILES).map(async ([n, f]) => { const q = new FontFace(n, `url("/__fonts/${encodeURIComponent(f)}.ttf")`, { weight: '200 900' }); document.fonts.add(await q.load()); }));
  const PX = 2, W = 256 * PX, H = 341 * PX, r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(W * 2, H * 2); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(22, W / H, 0.01, 40), key = new THREE.DirectionalLight(0xfff2e0, 3.2), solid = mallMaterial({ lamps: { value: 0.1 }, shine: noShine(), level: 0 }), goods = await Goods.load(r, 4096, { value: 0.4 }), made = Piece.count();
  goods.join(await Home.load(r, 2, { value: 0.4 }, noShine(), 0)); scene.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.03).texture; scene.environmentIntensity = 0.75; key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.normalBias = 0.004; key.shadow.radius = 5; scene.add(key, key.target);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(30, 30).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.38 })); ground.receiveShadow = true; scene.add(ground);
  const photo = (things: Thing[]): HTMLCanvasElement => {
    const g = new THREE.Group();
    const all = things.flatMap((t): Thing[] => {
      const [k, c, x, y, z, turn, size] = t; if (k !== WEIGHT) return [REAL[k] ? [M + numberOf(REAL[k]), c, x, y, z, turn, size] : t];
      // (a dumbbell is a bar and two sides: shops.rs `bell`)
      const n = (id: string): number => M + numberOf(id), e = 0.0935 * size, dx = Math.cos(Math.PI + turn) * e, dz = -Math.sin(Math.PI + turn) * e;
      return [[n('bell-bar'), 0xffffff, x, y + 0.0365 * size, z, turn, size], [n('bell-10'), c, x + dx, y, z + dz, turn, size], [n('bell-10'), c, x - dx, y, z - dz, turn + Math.PI, size]];
    });
    for (const [k, c, x, y, z, turn, size] of all) {
      let geo = goods.near[k - M]; if (k < M) { const p = new Piece(k, false); geo = geometry(p.positions(), p.normals(), p.colours(), p.index()); }
      const m = new THREE.InstancedMesh(geo, k < M ? solid : goods.own[k - M] ?? goods.things, 1); m.setMatrixAt(0, new THREE.Matrix4()); m.instanceColor = new THREE.InstancedBufferAttribute(Uint8Array.of(c >> 16, (c >> 8) & 255, c & 255, 255), 4, true);
      // (made facing away along -z: turned to the camera)
      m.position.set(x, y, z); m.rotation.y = Math.PI + turn; m.scale.setScalar(size); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; g.add(m);
    }
    const box = new THREE.Box3(); g.updateMatrixWorld(true); for (const m of g.children as THREE.InstancedMesh[]) { m.geometry.computeBoundingBox(); box.union(m.geometry.boundingBox!.clone().applyMatrix4(m.matrixWorld)); }
    const s = box.getSize(new THREE.Vector3()), o = box.getCenter(new THREE.Vector3()), hung = box.max.y < 0.2 && s.y > 0.5, reach = Math.max(s.y * 1.12, (s.x * 1.18) / cam.aspect, s.z), d = reach / 2 / Math.tan((11 * Math.PI) / 180) + s.z / 2;
    ground.visible = !hung; ground.position.y = box.min.y; cam.near = d * 0.2; cam.far = d * 4; cam.position.set(o.x, o.y + d * (hung ? 0.02 : 0.2), o.z + d); cam.lookAt(o.x, o.y - reach * 0.02, o.z); cam.updateProjectionMatrix();
    key.target.position.copy(o); key.position.copy(o).add(new THREE.Vector3(-0.6, 1.1, 0.9).multiplyScalar(reach * 2)); const c = key.shadow.camera; c.left = c.bottom = -reach * 1.4; c.right = c.top = reach * 1.4; c.near = reach * 0.2; c.far = reach * 7; c.updateProjectionMatrix();
    scene.add(g); r.render(scene, cam); scene.remove(g);
    const out = document.createElement('canvas'); out.width = W * 2; out.height = H * 2; out.getContext('2d')!.drawImage(r.domElement, 0, 0); return out;
  };

  const out: [string, string][] = [], flat = (w: number, h: number, paper: string): [HTMLCanvasElement, CanvasRenderingContext2D] => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!; g.fillStyle = paper; g.fillRect(0, 0, w, h); return [c, g]; };
  for (const [name, things] of Object.entries(SHOTS)) { const p = photo(things()), [c, g] = flat(p.width, p.height, '#e9e9ea'); g.drawImage(p, 0, 0); out.push([name, c.toDataURL('image/jpeg', 0.93)]); }
  for (const i of signs) {
    const s = shops[i], [c, g] = flat(1200, 420, s.bg), k = MARKS[s.mark], face = FACES[s.face] ?? 'PlusJakartaSans', z = 9.5, slant = s.face === 'italic' ? 'italic ' : '', weight = s.face === 'thin' ? 400 : 800;
    g.save(); g.translate(70, 96); g.scale(z, z); g.lineCap = g.lineJoin = 'round'; g.lineWidth = 1.7; g.strokeStyle = g.fillStyle = s.fg; if (k?.s) g.stroke(new Path2D(k.s)); if (k?.f) g.fill(new Path2D(k.f)); g.fillStyle = s.accent; if (k?.a) g.fill(new Path2D(k.a)); g.restore();
    g.textBaseline = 'middle'; g.fillStyle = s.fg; fitText(g, s.name, (p) => `${slant}${weight} ${p}px ${face}`, 150, 790); g.fillText(s.name, 350, 216); out.push([`sign-${i}`, c.toDataURL('image/jpeg', 0.95)]);
  }
  r.dispose(); return out;
}
