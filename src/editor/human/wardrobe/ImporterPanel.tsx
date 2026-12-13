// The Wardrobe's Importer (I3, PROMPT §10 "The same flow is available in the editor"): a garment file brought in by
// the steps the Node importer takes (importer/worker.ts runs them, the same TypeScript), each shown and confirmed:
//   1. the file: GLB, glTF, OBJ (with its .mtl and textures, or a MakeHuman asset with its .mhclo), or a zip of one;
//   2. what it is: its name, category (suggested from what it covers), bands, fit, and its licence (I8: required);
//   3. detect: read, aligned on the band's reference (ICP), its openings and rigid groups found; the rigid groups can
//      be painted on it here (a brush adds to a group or makes one, another takes back to the cloth);
//   4. compute: the binding, the skin, the cages, the hide masks and the levels;
//   5. try on: fitted to the band's targets at rest and over the range of motion (§14's gates), the grid of pictures;
//   6. package: written into the library (the sandbox server's /__garment: imported/<name> only), listed and
//      credited; a failed QA only when forced, its report beside it.
import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Icon } from '@sculptor/ui/icons';
import { Panel } from '../../ui/panel/Panel';
import { custom, group, note, row, type Items } from '../../ui/panel/items';
import { AGE_BANDS, CATEGORIES, FIT_TEMPLATES, type AgeBand, type Category, type FitTemplate } from '../../../human/wardrobe/format/types';
import { categorySpec, fillsOf } from '../../../human/wardrobe/format/registry';
import type { Report } from '../../../human/wardrobe/import/pipeline';
import type { QaReport } from '../../../human/wardrobe/import/qa';
import { PACK_URL, useHuman, type HumanEditor } from '../model';
import type { WardrobeDriver } from './driver';
import { asManifest, outfitOf, wardrobeOf } from '../../../human/wardrobe/look/library';
import { wearItem } from '../../../human/wardrobe/format/outfit';
import type { DetectView, ImportAsk, ImportForm, ImportReply, RigidGroup, Shot } from './importer/protocol';

// ---- the worker, from the page's side
class ImportClient {
  readonly worker = new Worker(new URL('./importer/worker.ts', import.meta.url), { type: 'module' });
  private next = 1;
  private readonly wait = new Map<number, (r: ImportReply) => void>();
  onProgress: ((stage: string, note?: string) => void) | null = null;
  constructor() {
    this.worker.onmessage = (ev: MessageEvent<ImportReply>) => {
      const r = ev.data;
      if (r.type === 'progress') { this.onProgress?.(r.stage, r.note); return; }
      this.wait.get(r.id)?.(r);
      this.wait.delete(r.id);
    };
  }
  ask(m: ImportAsk, transfer: Transferable[] = []): Promise<ImportReply> {
    const id = this.next++;
    return new Promise((ok) => { this.wait.set(id, ok); this.worker.postMessage({ ...m, id }, transfer); });
  }
  terminate(): void { this.worker.terminate(); }
}
export function want<T extends ImportReply['type']>(r: ImportReply, t: T): Extract<ImportReply, { type: T }> {
  if (r.type === t) return r as Extract<ImportReply, { type: T }>;
  const e = new Error(r.type === 'error' ? r.message : `${t}: got ${r.type}`) as Error & { report?: Report };
  if (r.type === 'error') e.report = r.report;
  throw e;
}

type Step = 'file' | 'detect' | 'compute' | 'tryon' | 'package';
interface ImporterUi {
  busy: string; error: string; step: Step;
  file: { name: string; members: string[]; member: string; format: string; vertices: number; triangles: number; materials: number } | null;
  form: ImportForm;
  report: Report | null;
  detect: DetectView | null;
  cloth: { pos: Float32Array; tri: Uint32Array; group: Uint8Array } | null;
  body: Float32Array | null;
  painted: boolean;
  levels: { level: string; triangles: number; vertices: number; bytes: number }[] | null;
  qa: QaReport | null; shots: Shot[] | null;
  packed: string | null;
}
const FORM0: ImportForm = { name: '', id: '', category: null, bands: ['adult'], template: 'regular', licence: '', author: '', source: '', align: 'auto', pushOut: 'auto' };
const useImporter = create<ImporterUi>(() => ({
  busy: '', error: '', step: 'file', file: null, form: FORM0, report: null, detect: null, cloth: null, body: null, painted: false, levels: null, qa: null, shots: null, packed: null,
}));
const set = useImporter.setState;
const get = useImporter.getState;
const slug = (s: string) => s.toLowerCase().replace(/\.[a-z0-9]+$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'garment';

/** the importer's worker for the window (made when the tab first shows, kept while the window is open) */
let client: ImportClient | null = null;
let loaded: Promise<Uint32Array> | null = null;
export function importer(): { c: ImportClient; tri: Promise<Uint32Array> } {
  if (!client) {
    client = new ImportClient();
    client.onProgress = (stage, n) => set({ busy: `${stage}${n ? `: ${n}` : ''}` });
    const c = client;
    loaded = c.ask({ type: 'load', packUrl: new URL(PACK_URL, location.href).href }).then((r) => want(r, 'load').tri);
    loaded.catch(() => { c.terminate(); client = null; loaded = null; });
  }
  return { c: client, tri: loaded! };
}
export function disposeImporter(): void { client?.terminate(); client = null; loaded = null; }

async function run<T>(label: string, f: () => Promise<T>): Promise<T | null> {
  set({ busy: label, error: '' });
  try { return await f(); } catch (e) {
    const r = (e as { report?: Report }).report;
    set({ error: e instanceof Error ? e.message : String(e), ...(r ? { report: r } : {}) });
    return null;
  } finally { set({ busy: '' }); }
}

// ---- the steps
async function openFiles(list: FileList | File[]): Promise<void> {
  const files = [...list].filter((f) => !f.name.startsWith('._'));
  const model = files.find((f) => /\.(glb|gltf|obj|zip)$/i.test(f.name));
  if (!model) { set({ error: 'Give a GLB, glTF, OBJ or a zip holding one (with an OBJ its .mtl and textures, or a .mhclo)' }); return; }
  const beside: Record<string, Uint8Array> = {};
  for (const f of files) if (f !== model) beside[f.name] = new Uint8Array(await f.arrayBuffer());
  const bytes = new Uint8Array(await model.arrayBuffer());
  await run('Reading the file', async () => {
    const { c, tri } = importer();
    await tri;
    const r = want(await c.ask({ type: 'open', name: model.name, bytes, beside }, [bytes.buffer]), 'open');
    const name = model.name.replace(/\.[^.]+$/, '');
    set({ step: 'detect', file: { name: model.name, members: r.members, member: r.member, format: r.format, vertices: r.vertices, triangles: r.triangles, materials: r.materials },
      form: { ...get().form, name, id: `imported/${slug(name)}`, source: get().form.source || model.name, member: r.member }, report: null, detect: null, cloth: null, levels: null, qa: null, shots: null, packed: null, painted: false });
  });
}

async function detectNow(): Promise<void> {
  const f = get().form;
  if (!f.licence.trim() || !f.author.trim() || !f.source.trim()) { set({ error: 'Every garment names its source, its author and its licence (I8): the package is refused without them' }); return; }
  if (!f.bands.length) { set({ error: 'Pick the ages it is made for' }); return; }
  await run('Detecting', async () => {
    const r = want(await importer().c.ask({ type: 'detect', form: f }), 'detect');
    set({ step: 'compute', report: r.report, detect: r.detect, cloth: r.cloth, body: r.body, painted: false, levels: null, qa: null, shots: null, packed: null,
      form: { ...get().form, category: f.category ?? r.detect.category } });
  });
}

async function computeNow(): Promise<void> {
  const { cloth, detect, painted } = get();
  await run('Computing', async () => {
    const r = want(await importer().c.ask(painted && cloth && detect ? { type: 'compute', group: cloth.group.slice(), rigid: detect.rigid } : { type: 'compute' }), 'compute');
    set({ step: 'tryon', levels: r.levels, report: r.report, qa: null, shots: null, packed: null });
  });
}

async function tryOnNow(): Promise<void> {
  await run('Trying on', async () => {
    const r = want(await importer().c.ask({ type: 'tryon' }), 'tryon');
    set({ step: 'package', qa: r.qa, shots: r.shots });
  });
}

async function packageNow(driver: WardrobeDriver, force: boolean): Promise<void> {
  await run('Packaging', async () => {
    const r = want(await importer().c.ask({ type: 'package', force }), 'package');
    set({ packed: r.id2 });
    await driver.loadLibrary(true);
  });
}

// ---- the paint view: the reference body and the garment on it, the rigid groups in colour
const GROUP_COLOURS = [0x9a9a96, 0x4e79a7, 0xf28e2b, 0x59a14f, 0xb07aa1, 0x76b7b2, 0xedc948, 0xff9da7, 0x9c755f];
type Brush = 'orbit' | 'rigid' | 'cloth';

function PaintView() {
  const ref = useRef<HTMLCanvasElement>(null);
  const cloth = useImporter((s) => s.cloth), body = useImporter((s) => s.body), detect = useImporter((s) => s.detect);
  const [brush, setBrush] = useState<Brush>('orbit');
  const [radius, setRadius] = useState(1.5);
  const [target, setTarget] = useState<number>(0);
  const [tri, setTri] = useState<Uint32Array | null>(null);
  useEffect(() => { void importer().tri.then(setTri); }, []);
  const view = useRef<{ r: THREE.WebGLRenderer; cam: THREE.PerspectiveCamera; scene: THREE.Scene; ctl: OrbitControls; mesh: THREE.Mesh | null; bodyMesh: THREE.Mesh | null; draw: () => void } | null>(null);
  // the renderer (once)
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const r = new THREE.WebGLRenderer({ canvas: c, antialias: true });
    r.setPixelRatio(Math.min(2, devicePixelRatio));
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x2a2a2c);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x404048, 2.2));
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(1, 2, 2);
    scene.add(key);
    const cam = new THREE.PerspectiveCamera(30, 1, 0.01, 20);
    cam.position.set(0, 1.1, 3.6);
    const ctl = new OrbitControls(cam, c);
    ctl.target.set(0, 0.95, 0);
    const draw = () => { const w = c.clientWidth, h = c.clientHeight; if (c.width !== Math.round(w * r.getPixelRatio())) r.setSize(w, h, false); cam.aspect = w / Math.max(1, h); cam.updateProjectionMatrix(); r.render(scene, cam); };
    ctl.addEventListener('change', draw);
    view.current = { r, cam, scene, ctl, mesh: null, bodyMesh: null, draw };
    const ro = new ResizeObserver(draw);
    ro.observe(c);
    return () => { ro.disconnect(); ctl.dispose(); r.dispose(); view.current = null; };
  }, []);
  // the body and the garment
  useEffect(() => {
    const v = view.current;
    if (!v || !cloth || !body || !tri) return;
    for (const m of [v.mesh, v.bodyMesh]) if (m) { v.scene.remove(m); m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
    const bg = new THREE.BufferGeometry();
    bg.setAttribute('position', new THREE.BufferAttribute(body, 3));
    bg.setIndex(new THREE.BufferAttribute(tri, 1));
    bg.computeVertexNormals();
    v.bodyMesh = new THREE.Mesh(bg, new THREE.MeshStandardMaterial({ color: 0xc8a68a, roughness: 0.8 }));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(cloth.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(cloth.pos.length), 3));
    g.setIndex(new THREE.BufferAttribute(cloth.tri, 1));
    g.computeVertexNormals();
    v.mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 }));
    v.scene.add(v.bodyMesh, v.mesh);
    // framed on the garment
    g.computeBoundingSphere();
    const s = g.boundingSphere!;
    v.ctl.target.copy(s.center);
    v.cam.position.copy(s.center).add(new THREE.Vector3(0, s.radius * 0.3, s.radius * 3.4 + 0.2));
    v.ctl.update();
    paint();
    v.draw();
  }, [cloth, body, tri]); // eslint-disable-line react-hooks/exhaustive-deps
  const paint = () => {
    const v = view.current, cl = get().cloth;
    if (!v?.mesh || !cl) return;
    const col = (v.mesh.geometry.attributes.color.array as Float32Array), c = new THREE.Color();
    for (let i = 0; i < cl.group.length; i++) { c.set(GROUP_COLOURS[cl.group[i] % GROUP_COLOURS.length]); col[3 * i] = c.r; col[3 * i + 1] = c.g; col[3 * i + 2] = c.b; }
    v.mesh.geometry.attributes.color.needsUpdate = true;
    v.draw();
  };
  useEffect(() => { view.current && (view.current.ctl.enabled = brush === 'orbit'); }, [brush]);
  // the brush: the cloth's vertices within `radius` cm of the point under the pointer
  const stroke = (e: React.PointerEvent) => {
    const v = view.current, cl = get().cloth, d = get().detect;
    if (!v?.mesh || !cl || !d || brush === 'orbit' || !(e.buttons & 1)) return;
    const rect = (e.target as HTMLCanvasElement).getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1), v.cam);
    const hit = ray.intersectObject(v.mesh)[0];
    if (!hit) return;
    let id = 0;
    let rigid = d.rigid;
    if (brush === 'rigid') {
      id = target;
      if (!id) {
        id = Math.max(0, ...rigid.map((r) => r.id)) + 1;
        if (id > 255) return;
        rigid = [...rigid, { id, name: `part.${rigid.filter((r) => r.name.startsWith('part.')).length + 1}`, mode: 'rigid', vertices: 0 }];
        setTarget(id);
      }
    }
    const P = cl.pos, r2 = (radius / 100) ** 2, g = cl.group;
    let changed = false;
    for (let i = 0; i < g.length; i++) {
      const dx = P[3 * i] - hit.point.x, dy = P[3 * i + 1] - hit.point.y, dz = P[3 * i + 2] - hit.point.z;
      if (dx * dx + dy * dy + dz * dz <= r2 && g[i] !== id) { g[i] = id; changed = true; }
    }
    if (!changed && rigid === d.rigid) return;
    // the groups' counts again; a group painted out entirely is dropped
    const count = new Map<number, number>();
    for (const x of g) if (x) count.set(x, (count.get(x) ?? 0) + 1);
    const next: RigidGroup[] = rigid.filter((x) => count.has(x.id)).map((x) => ({ ...x, vertices: count.get(x.id)! }));
    set({ detect: { ...d, rigid: next }, painted: true });
    paint();
  };
  return (
    <div className="chm-wd-paint">
      <canvas ref={ref} className="chm-wd-paint-view" onPointerDown={stroke} onPointerMove={stroke} aria-label="The garment on the reference body" />
      <div className="chm-wd-paint-tools" role="toolbar" aria-label="Paint the rigid groups">
        {([['orbit', 'Orbit', 'chm.frame', 'Turn the view (drag), zoom (wheel)'], ['rigid', 'Rigid', 'chm.rigid', 'Paint rigid: buttons, a buckle, a sole, a brim keep their shape'], ['cloth', 'Cloth', 'chm.paint', 'Paint back to cloth']] as const).map(([id, label, icon, hint]) => (
          <button key={id} type="button" className={`tool ${brush === id ? 'tool-active' : ''}`} aria-pressed={brush === id} title={hint} onClick={() => setBrush(id)}><Icon name={icon} size={14} /><span className="chm-wd-tl">{label}</span></button>
        ))}
        {brush === 'rigid' && (
          <select aria-label="The rigid group the brush paints" value={target} onChange={(e) => setTarget(+e.target.value)} title="The group the brush adds to, or a new one">
            <option value={0}>New group</option>
            {(detect?.rigid ?? []).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        )}
        {brush !== 'orbit' && (
          <label className="chm-wd-radius" title="The brush's radius">
            <input type="range" min={0.5} max={6} step={0.5} value={radius} onChange={(e) => setRadius(+e.target.value)} aria-label="Brush radius (cm)" /> {radius} cm
          </label>
        )}
      </div>
    </div>
  );
}

// ---- the try-on grid: the shots drawn once, a small picture each
function useTiles(shots: Shot[] | null, category: string | undefined): { label: string; url: string }[] {
  const tri = useRef<Uint32Array | null>(null);
  const [tiles, setTiles] = useState<{ label: string; url: string }[]>([]);
  useEffect(() => {
    let live = true;
    if (!shots?.length) { setTiles([]); return; }
    void importer().tri.then((t) => {
      if (!live) return;
      tri.current = t;
      const W = 150, H = 220;
      const canvas = document.createElement('canvas');
      const r = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
      r.setSize(W, H, false);
      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0xf0eee9);
      scene.add(new THREE.HemisphereLight(0xffffff, 0x707078, 2.0));
      const key = new THREE.DirectionalLight(0xffffff, 1.4);
      key.position.set(1, 2, 3);
      scene.add(key);
      const cam = new THREE.PerspectiveCamera(24, W / H, 0.01, 30);
      const bodyMat = new THREE.MeshStandardMaterial({ color: 0xc49676, roughness: 0.8 });
      const clothMat = new THREE.MeshStandardMaterial({ color: 0x466ec8, roughness: 0.85, side: THREE.DoubleSide });
      const out: { label: string; url: string }[] = [];
      const VIEWS: [number, string][] = [[0, 'front'], [90, 'side'], [180, 'back']];
      for (const s of shots) {
        const bg = new THREE.BufferGeometry();
        bg.setAttribute('position', new THREE.BufferAttribute(s.body, 3));
        bg.setIndex(new THREE.BufferAttribute(t, 1));
        bg.computeVertexNormals();
        const cg = new THREE.BufferGeometry();
        cg.setAttribute('position', new THREE.BufferAttribute(s.P, 3));
        cg.setIndex(new THREE.BufferAttribute(s.tri, 1));
        cg.computeVertexNormals();
        const bm = new THREE.Mesh(bg, bodyMat), cm = new THREE.Mesh(cg, clothMat);
        scene.add(bm, cm);
        cg.computeBoundingBox();
        const box = cg.boundingBox!;
        // framed on the garment (a hat or glasses by the head, shoes by the feet, a body garment by the body)
        const c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
        const h = category === 'eyewear' || category === 'headwear.hat' ? 0.36 : category === 'footwear' ? 0.4 : Math.max(0.6, size.y * 1.35);
        const dist = h / 2 / Math.tan((cam.fov * Math.PI) / 360);
        for (const [yaw, name] of s.views ? VIEWS : [[0, s.label] as [number, string]]) {
          const a = (yaw * Math.PI) / 180;
          cam.position.set(c.x + Math.sin(a) * dist, c.y + h * 0.05, c.z + Math.cos(a) * dist);
          cam.lookAt(c);
          r.render(scene, cam);
          out.push({ label: s.views ? `${s.label} ${name}` : name, url: canvas.toDataURL('image/png') });
        }
        scene.remove(bm, cm);
        bg.dispose(); cg.dispose();
      }
      bodyMat.dispose(); clothMat.dispose(); r.dispose();
      r.forceContextLoss();
      if (live) setTiles(out);
    });
    return () => { live = false; };
  }, [shots, category]);
  return tiles;
}

function TryOn() {
  const qa = useImporter((s) => s.qa), shots = useImporter((s) => s.shots), form = useImporter((s) => s.form);
  const tiles = useTiles(shots, form.category ?? undefined);
  if (!qa) return null;
  const pct = (x?: number) => (x === undefined ? '–' : `${(x * 100).toFixed(2)} %`);
  return (
    <div className="chm-wd-qa">
      <p className={`chm-wd-verdict ${qa.status}`}><Icon name="chm.qa" size={14} /> <b>{qa.status.toUpperCase()}</b> · {qa.fits.length} bod{qa.fits.length === 1 ? 'y' : 'ies'} in {(qa.ms / 1000).toFixed(1)} s</p>
      {qa.issues.length > 0 && <ul className="chm-wd-issues">{qa.issues.map((i, k) => <li key={k} className={i.level}>{i.message}</li>)}</ul>}
      <div className="chm-wd-grid" role="list" aria-label="The try-on grid">
        {tiles.map((t) => <figure key={t.label} role="listitem"><img src={t.url} alt={t.label} width={150} height={220} /><figcaption>{t.label}</figcaption></figure>)}
      </div>
      <table className="chm-wd-fits">
        <thead><tr><th>Body</th>{qa.category === 'eyewear' ? <><th>Scale</th><th>Front</th><th>Temples</th></> : <><th>Strain &gt; 0.5</th><th>Inside</th><th>Poses (worst)</th><th>Rigid</th></>}</tr></thead>
        <tbody>
          {qa.fits.map((f) => (
            <tr key={f.body}>
              <td>{f.body}</td>
              {qa.category === 'eyewear' ? <><td>{f.scale}</td><td>{f.frontClearMm} mm</td><td>{f.templeClearMm} mm</td></> : <>
                <td>{pct(f.strainFailArea)}</td><td>{pct(f.restPenetration)}</td>
                <td>{f.poses ? pct(Math.max(...Object.values(f.poses))) : '–'}</td><td>{f.rigidMm} mm</td></>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ---- the panel
function Form() {
  const f = useImporter((s) => s.form), file = useImporter((s) => s.file), detect = useImporter((s) => s.detect);
  const put = (patch: Partial<ImportForm>) => set({ form: { ...get().form, ...patch } });
  const cat = f.category;
  const tuckable = cat ? categorySpec(cat).tuckable : false;
  return (
    <div className="chm-wd-form">
      <label><span>Name</span><input value={f.name} onChange={(e) => put({ name: e.target.value, id: `imported/${slug(e.target.value)}` })} aria-label="The garment's name" /></label>
      <p className="hint">Packed as <code>{f.id || 'imported/…'}</code></p>
      {file && file.members.length > 1 && (
        <label><span>Model</span><select value={f.member ?? file.member} onChange={(e) => put({ member: e.target.value })} aria-label="The zip's model">{file.members.map((m) => <option key={m}>{m}</option>)}</select></label>
      )}
      <label><span>Category</span>
        <select value={cat ?? ''} onChange={(e) => put({ category: (e.target.value || null) as Category | null, layer: undefined })} aria-label="Category">
          <option value="">Suggest from what it covers</option>
          {CATEGORIES.map((c) => <option key={c} value={c}>{c}{detect?.suggested[0]?.category === c ? ' (suggested)' : ''}</option>)}
        </select></label>
      <div className="chm-wd-bands" role="group" aria-label="The ages it is made for">
        <span>Ages</span>
        {AGE_BANDS.map((b) => (
          <label key={b} className="chm-wd-check"><input type="checkbox" checked={f.bands.includes(b)} onChange={(e) => put({ bands: e.target.checked ? [...f.bands, b] : f.bands.filter((x) => x !== b) as AgeBand[] })} />{b}</label>
        ))}
      </div>
      <label><span>Fit</span><select value={f.template} onChange={(e) => put({ template: e.target.value as FitTemplate })} aria-label="Fit template">{FIT_TEMPLATES.map((t) => <option key={t}>{t}</option>)}</select></label>
      {tuckable && (
        <label className="chm-wd-check" title="Worn tucked in by default (Q7: the garment sets its tuck)"><input type="checkbox" checked={!!f.defaultTucked} onChange={(e) => put({ tuckable: true, defaultTucked: e.target.checked })} />Tucked in by default</label>
      )}
      <label><span>Licence</span><input value={f.licence} placeholder="CC-BY-4.0, CC0-1.0, as bought…" onChange={(e) => put({ licence: e.target.value })} aria-label="Licence" required /></label>
      <label><span>Author</span><input value={f.author} onChange={(e) => put({ author: e.target.value })} aria-label="Author" required /></label>
      <label><span>Source</span><input value={f.source} onChange={(e) => put({ source: e.target.value })} aria-label="Source" required /></label>
      <label><span>Link</span><input value={f.url ?? ''} placeholder="optional" onChange={(e) => put({ url: e.target.value || undefined })} aria-label="Link" /></label>
    </div>
  );
}

function Drop() {
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const file = useImporter((s) => s.file);
  return (
    <div className={`chm-wd-drop${over ? ' over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); void openFiles(e.dataTransfer.files); }}>
      <Icon name="chm.importer" size={18} />
      <p>{file ? <><b>{file.name}</b> · {file.format.toUpperCase()}, {file.vertices.toLocaleString()} vertices, {file.triangles.toLocaleString()} triangles, {file.materials} material{file.materials === 1 ? '' : 's'}</> : 'Drop a garment here: GLB, glTF, OBJ (with its .mtl and textures), or a zip'}</p>
      <button type="button" className="car-btn" onClick={() => input.current?.click()}>{file ? 'Another file…' : 'Choose a file…'}</button>
      <input ref={input} type="file" multiple hidden accept=".glb,.gltf,.obj,.mtl,.zip,.png,.jpg,.jpeg,.mhclo,.mhmat,.bin" onChange={(e) => e.target.files && void openFiles(e.target.files)} />
    </div>
  );
}

export function ImporterPanel({ editor, driver }: { editor: HumanEditor; driver: WardrobeDriver }) {
  const s = useImporter();
  const qaFail = s.qa?.status === 'fail';
  const wear = () => {
    const dna = useHuman.getState().dna, g = s.packed ? driver.garment(s.packed) : undefined;
    if (!dna || !g) return;
    const o = outfitOf(dna);
    void editor.commit(`Wear ${g.name}`, { ...dna, wardrobe: wardrobeOf(dna, { items: [...o.items.filter((i) => i.slot !== g.layer || !fillsOf(driver.garment(i.garment)?.category ?? g.category).some((f) => fillsOf(g.category).includes(f))), wearItem(asManifest(g))] }) });
  };
  const report = s.report;
  const items: Items = [
    custom('drop', () => <Drop />),
    s.busy && custom('busy', () => <p className="chm-wd-status" role="status"><Icon name="chm.bake" size={13} /> {s.busy}…</p>),
    s.error && note(s.error, { tone: 'warn', inline: true }),
    s.file && group('What it is', [custom('form', () => <Form />)], { key: 'imp-form', open: s.step === 'detect' }),
    s.file && custom('detect-btn', () => <button type="button" className="car-btn chm-wd-go" disabled={!!s.busy} onClick={() => void detectNow()}>{s.detect ? 'Detect again' : 'Detect'}</button>),
    report && group('Read and aligned', [
      row('Frame', report.frame.chosen),
      report.align && row('Aligned', report.align.note),
      row('Cloth', `${report.cloth.vertices.toLocaleString()} vertices, ${report.cloth.triangles.toLocaleString()} triangles, ${report.cloth.pieces} piece${report.cloth.pieces === 1 ? '' : 's'}`),
      ...report.issues.map((i, k) => note(i.message, { tone: i.level === 'error' ? 'warn' : 'info', inline: true, key: `ri-${k}` })),
    ], { key: 'imp-read' }),
    s.detect && group('Structure', [
      row('Category', s.detect.category),
      row('Openings', s.detect.openings.map((o) => o.name).join(', ') || 'none'),
      s.detect.unmatchedLoops > 0 && row('Unnamed loops', String(s.detect.unmatchedLoops)),
      row('Rigid groups', s.detect.rigid.map((r) => `${r.name} (${r.vertices})`).join(', ') || 'none'),
      custom('paint', () => <PaintView />),
      s.painted && note('Painted: the levels are computed with the groups as painted.', { inline: true }),
    ], { key: 'imp-structure' }),
    s.detect && custom('compute-btn', () => <button type="button" className="car-btn chm-wd-go" disabled={!!s.busy} onClick={() => void computeNow()}>{s.levels ? 'Compute again' : 'Compute the levels'}</button>),
    s.levels && group('Levels', s.levels.map((l) => row(l.level, `${l.triangles.toLocaleString()} triangles · ${(l.bytes / 1024).toFixed(0)} KB`)), { key: 'imp-levels' }),
    s.levels && custom('tryon-btn', () => <button type="button" className="car-btn chm-wd-go" disabled={!!s.busy} onClick={() => void tryOnNow()}><Icon name="chm.tryOn" size={13} /> {s.qa ? 'Try on again' : 'Try on'}</button>),
    s.qa && group('Try-on QA', [custom('tryon', () => <TryOn />)], { key: 'imp-qa' }),
    s.qa && custom('pack-btn', () => (
      <div className="chm-wd-pack">
        <button type="button" className="car-btn chm-wd-go" disabled={!!s.busy} onClick={() => void packageNow(driver, qaFail)}
          title={qaFail ? 'The QA failed: it is packed with its report beside it (qa-report.json), and listed with QA fail' : 'Into the library: public/data/v1/npc/garments/'}>
          <Icon name="chm.pack" size={13} /> {qaFail ? 'Package with its report' : 'Package'}
        </button>
        {s.packed && <span><b>{s.packed}</b> is in the library. <button type="button" className="chm-link" onClick={wear}>Wear it</button></span>}
      </div>
    )),
    note('The importer runs the same steps as tools/human/wardrobe/import.mjs, on the pack this window reads. The file is read by our own readers, never run; nothing is written but the package, into this repo\'s library.', { tone: 'tip' }),
  ];
  return <Panel body items={items} />;
}

/** (for the checks and the shots) */
export const importerState = () => get();
