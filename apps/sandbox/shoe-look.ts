// The shoes' look check (13 Dec 2026): a shoe as made beside its lightened levels (tools/human/wardrobe/shoes/
// lighten.mjs: L0 the close one, L1, L2 the far), the left side from eight sides and the right (drawn as the left
// mirrored) from four, with the textures the street draws (small/ where the model has them). The as-made shoe is read
// from /__asmade/<model>/ (the look tool, tools/human/wardrobe/shoes/lookcheck.mjs, serves .cache/shoes-asmade there).
//   /shoe-look.html?shoe=<model>[&look=<id>][&px=<n>]
// px: each view drawn as the street draws it at that size (the shoe's length n pixels on the screen, its textures'
// mips as they would be), then shown enlarged pixel for pixel: a level judged at the size it is drawn at (shoe.ts
// ladder.ts Rung.shoe: L1 at the near level and the middle's upper part, people 60 to 200 px tall, a shoe 9 to 30 px; L2 under that)
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import * as S from '../../src/human/wardrobe/shoes/shoe';
import { SHOES_URL } from '../../src/human/wardrobe/look/library';

const q = new URLSearchParams(location.search), model = q.get('shoe') ?? 'sneakers', lookId = q.get('look'), px = Number(q.get('px') ?? 0);
// (tests: nomap, the normal maps left off; tan, the levels drawn with tangents a vertex, three's computeTangents;
// facen, each mesh's normals made from its own faces, three's computeVertexNormals)
const noMap = q.has('nomap'), vtan = q.has('tan'), faceN = q.has('facen');
const COLS = 4, CW = 400, CH = 250;
/** each row: which side, where the camera stands from the shoe's middle (its own frame: x across, y up, z along) */
const VIEWS: { side: 0 | 1; dir: [number, number, number]; name: string }[] = [
  { side: 0, dir: [-1, 0.15, 0], name: 'L −x' }, { side: 0, dir: [1, 0.15, 0], name: 'L +x' },
  { side: 0, dir: [0, 0.15, 1], name: 'L +z' }, { side: 0, dir: [0, 0.15, -1], name: 'L −z' },
  { side: 0, dir: [0.001, 1, 0.2], name: 'L top' }, { side: 0, dir: [0.001, -1, 0.2], name: 'L below' },
  { side: 0, dir: [-1, 0.7, 1], name: 'L ¾ −x+z' }, { side: 0, dir: [1, 0.7, -1], name: 'L ¾ +x−z' },
  { side: 1, dir: [-1, 0.15, 0], name: 'R −x' }, { side: 1, dir: [1, 0.15, 0], name: 'R +x' },
  { side: 1, dir: [0, 0.15, -1], name: 'R −z' }, { side: 1, dir: [0.001, 1, 0.2], name: 'R top' }, { side: 1, dir: [1, 0.7, 1], name: 'R ¾ +x+z' },
];

const canvas = document.getElementById('c') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(COLS * CW, VIEWS.length * CH);
renderer.setScissorTest(true);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const pmrem = new THREE.PMREMGenerator(renderer);
const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

async function pack(base: URL, texBase: URL, small: boolean) {
  const [mr, br] = await Promise.all([fetch(new URL('shoe.json', base)), fetch(new URL('mesh.bin', base))]);
  if (!mr.ok || !br.ok) throw new Error(`${base}: HTTP ${mr.status}/${br.status}`);
  const m = (await mr.json()) as S.ShoeManifest, buf = await br.arrayBuffer(), sides = S.readShoeMesh(buf, m);
  const levels: [S.ShoeGeo, S.ShoeGeo][] = [[{ ...sides[0], groups: sides[0].data.groups }, { ...sides[1], groups: sides[1].data.groups }], ...S.readShoeLevels(buf, m)];
  const lk = m.looks.find((l) => l.id === lookId) ?? m.looks[0], sm = small && m.small ? new Set(m.small.files) : null;
  const loader = new THREE.TextureLoader();
  const tex = async (file: string | undefined, colour: boolean) => {
    if (!file) return null;
    const t = await loader.loadAsync(new URL(sm?.has(file) ? `small/${file}` : file, texBase).href).catch(() => null);
    if (t) { if (colour) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; }
    return t;
  };
  const materials = await Promise.all(m.materials.map(async (x, i) => {
    const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: x.roughness ?? 0.7, metalness: x.metalness ?? 0, envMap: env });
    mat.color.setRGB(x.color[0], x.color[1], x.color[2]);
    mat.map = await tex(lk?.maps?.[String(i)] ?? x.map, true);
    mat.normalMap = noMap ? null : await tex(x.normalMap, false);
    mat.roughnessMap = await tex(x.roughnessMap, false);
    mat.metalnessMap = await tex(x.metalnessMap, false);
    return mat;
  }));
  return { m, levels, materials };
}

function mesh(g: S.ShoeGeo, materials: THREE.Material[]): THREE.Mesh {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(g.pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(g.nrm, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(g.uv, 2));
  geo.setIndex(new THREE.BufferAttribute(g.index, 1));
  for (const gr of g.groups) geo.addGroup(3 * gr.first, 3 * gr.count, gr.material);
  geo.computeBoundingBox();
  if (faceN) geo.computeVertexNormals();
  if (vtan) geo.computeTangents();
  return new THREE.Mesh(geo, materials);
}

async function main() {
  const live = new URL(`${model}/`, new URL(SHOES_URL, location.href)), made = new URL(`/__asmade/${model}/`, location.href);
  const [a, b] = await Promise.all([pack(made, live, false), pack(live, live, true)]);
  // the columns: as made, then the lightened levels
  const cols: { label: string; side: [THREE.Mesh, THREE.Mesh] }[] = [
    { label: `as made ${a.m.sides[0].triangles}`, side: [mesh(a.levels[0][0], a.materials), mesh(a.levels[0][1], a.materials)] },
    ...b.levels.slice(0, 3).map((l, k) => ({ label: `L${k} ${l[0].index.length / 3}`, side: [mesh(l[0], b.materials), mesh(l[1], b.materials)] as [THREE.Mesh, THREE.Mesh] })),
  ];
  const info = { model, asMade: a.m.sides.map((s) => s.triangles), lightened: b.m.lightened ?? null, levels: b.m.sides[0].levels?.map((l) => ({ tris: l.triangles, dev: l.deviationMm })) ?? [], mirrored: b.m.sides[1].mirrorOf ?? null };
  const H = VIEWS.length * CH;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x8a8780);
  scene.environment = env;
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  scene.add(sun, sun.target, new THREE.HemisphereLight(0xffffff, 0x404040, 0.5));
  const cam = new THREE.PerspectiveCamera(28, CW / CH, 0.005, 10);
  // (px: the view drawn small, its shoe about px long: the fitted sphere fills 0.82 of the view's height, the shoe some
  // 0.95 of the sphere, so a shoe is about 290 px long in a full cell)
  const small = px > 0 ? new THREE.WebGLRenderTarget(Math.max(4, Math.round((CW * px) / 290)), Math.max(4, Math.round((CH * px) / 290)), { samples: 4, colorSpace: THREE.SRGBColorSpace }) : null;
  if (small) small.texture.magFilter = small.texture.minFilter = THREE.NearestFilter;
  const blit = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: small?.texture ?? null, toneMapped: false }));
  const blitScene = new THREE.Scene(), blitCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  blitScene.add(blit);
  for (let c = 0; c < cols.length; c++) {
    for (let r = 0; r < VIEWS.length; r++) {
      const v = VIEWS[r], m = cols[c].side[v.side], box = m.geometry.boundingBox!, mid = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
      // (every column's camera fitted to the as-made shoe's box, so the levels stand the same size)
      const ref = cols[0].side[v.side].geometry.boundingBox!, rs = ref.getSize(new THREE.Vector3()), rmid = ref.getCenter(new THREE.Vector3());
      const radius = 0.5 * rs.length(), d = new THREE.Vector3(...v.dir).normalize(), dist = (radius / Math.sin(THREE.MathUtils.degToRad(cam.fov / 2))) * 0.82;
      cam.position.copy(rmid).addScaledVector(d, dist);
      cam.up.set(0, Math.abs(d.y) > 0.9 ? 0 : 1, Math.abs(d.y) > 0.9 ? 1 : 0);
      cam.lookAt(rmid);
      sun.position.copy(rmid).add(new THREE.Vector3(0.4, 1, 0.6).multiplyScalar(dist));
      sun.target.position.copy(rmid);
      void size; void mid;
      scene.add(m);
      const x = c * CW, y = H - (r + 1) * CH;
      if (small) {
        renderer.setRenderTarget(small);
        renderer.setViewport(0, 0, small.width, small.height);
        renderer.setScissor(0, 0, small.width, small.height);
        renderer.render(scene, cam);
        renderer.setRenderTarget(null);
      }
      renderer.setViewport(x, y, CW, CH);
      renderer.setScissor(x, y, CW, CH);
      renderer.render(small ? blitScene : scene, small ? blitCam : cam);
      scene.remove(m);
    }
  }
  // the labels, over the canvas
  const lab = document.createElement('div');
  lab.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none';
  for (let c = 0; c < cols.length; c++) for (let r = 0; r < VIEWS.length; r++) {
    const t = document.createElement('div');
    t.textContent = `${cols[c].label} · ${VIEWS[r].name}${px ? ` · ${px} px` : ''}`;
    t.style.cssText = `position:absolute;left:${c * CW + 6}px;top:${r * CH + 4}px;color:#111;background:#fff8;padding:0 4px`;
    lab.appendChild(t);
  }
  document.body.appendChild(lab);
  (window as unknown as { __shoe: unknown }).__shoe = info;
}

main().catch((e) => { (window as unknown as { __shoe: unknown }).__shoe = { error: String(e) }; console.error(e); });
