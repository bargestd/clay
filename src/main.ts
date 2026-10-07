import * as THREE from 'three';
import './style.css';
import { getQuality } from './core/quality';
import { Frame } from './geo/frame';
import { DATA_ROOT, fetchJson, type Bookmark, type Landmark, type Manifest, type Place } from './data/manifest';
import { TerrainSampler, type TerrainData } from './gen/terrainSampler';
import { GenPool } from './workers/pool';
import type { TerrainMeshData, WorldInit, WorldResponse } from './workers/protocol';
import { Streaming } from './stream/streaming';
import { memory, textureBytes } from './stream/memory';
import { createBuildingMaterial, createTerrainMaterial, groundTexture, type SharedUniforms } from './render/materials';
import { Sky } from './render/sky';
import { FreeCamera, type View } from './camera/freecam';
import { MouseNav } from './camera/mouseNav';
import { Picker } from './render/picker';
import { Labels } from './ui/labels';
import { buildMenu } from './ui/menu';
import { FrameStats, GpuTimer, PerfOverlay } from './ui/perf';
import { BenchFlight, type BenchResult } from './debug/bench';

interface AccraApi {
  ready: Promise<void>;
  flyableMs: number | null;
  /** compressed bytes downloaded (main thread + workers) when the loading screen went away */
  flyableBytes: number | null;
  gpu: string;
  goto(id: string, view?: 'overview' | 'low'): boolean;
  /** camera pose of a bookmark view as lat/lon/agl/heading/pitch (the reference viewer's #@ hash format) */
  viewParams(id: string, view?: 'overview' | 'low'): { lat: number; lon: number; agl: number; heading: number; pitch: number } | null;
  idle(timeoutMs?: number): Promise<boolean>;
  stats(): Record<string, unknown>;
  bench(): Promise<BenchResult>;
  /** M0 A/B: TypeScript vs Rust/wasm extrusion on the same packs (runs in a worker) */
  genbench(files?: string[], runs?: number): Promise<Record<string, unknown>>;
  setNight(on: boolean): void;
}
declare global { interface Window { __accra: AccraApi } }

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const setProgress = (p: number, msg?: string) => {
  $('bar').style.width = Math.round(p * 100) + '%';
  if (msg) $('msg').textContent = msg;
};
const fail = (msg: string) => {
  $('loading').querySelector('.big')!.textContent = 'Could not start';
  $('msg').textContent = msg;
  console.error(msg);
};

async function main(): Promise<void> {
  const params = new URLSearchParams(location.search);
  const q = getQuality(params);
  const harness = params.has('harness');
  document.body.classList.toggle('harness', harness);

  setProgress(0.05, 'reading the manifest…');
  const manifest = await fetchJson<Manifest>('manifest.json');
  const frame = new Frame(manifest.frame);
  const [places, bookmarks, landmarks] = await Promise.all([
    fetchJson<Place[]>(manifest.files.places), fetchJson<Bookmark[]>(manifest.files.bookmarks), fetchJson<Landmark[]>(manifest.files.landmarks),
  ]);
  $('attr').textContent = manifest.attribution.join(' · ');

  // ------------------------------------------------------------------ renderer
  const canvas = $<HTMLCanvasElement>('c');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: q.antialias, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, q.pixelRatioCap));
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const gl = renderer.getContext() as WebGL2RenderingContext;
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  const gpuName = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 2, 90000);
  const shared: SharedUniforms = { uNight: { value: 0 } };
  const buildingMat = createBuildingMaterial(shared);
  const detailMat = createTerrainMaterial(shared, null, null);
  const ringMat = createTerrainMaterial(shared, null, null);
  const sky = new Sky(renderer, scene, shared, [detailMat, ringMat]);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(160000, 160000),
    new THREE.MeshStandardMaterial({ color: 0x1d5566, roughness: 0.12, metalness: 0.0, envMapIntensity: 0.9 }));
  sea.rotation.x = -Math.PI / 2;
  sea.updateMatrix();
  sea.matrixAutoUpdate = false;
  scene.add(sea);

  // ------------------------------------------------------------------ world worker: terrain, meshes, painted ground
  setProgress(0.15, 'decoding terrain…');
  const maxTex = renderer.capabilities.maxTextureSize;
  const world = new Worker(new URL('./workers/world.worker.ts', import.meta.url), { type: 'module', name: 'world' });
  let terrainReady = false, groundReady = false, workerBytes = 0;
  const timings: Record<string, number> = {};
  const terrainData = new Promise<TerrainData>((resolve, reject) => {
    world.onmessage = (e: MessageEvent) => {
      const m = e.data as WorldResponse;
      if (m.type === 'terrain') {
        timings.terrainDecode = m.ms;
        workerBytes += m.bytes;
        resolve(m.data);
      } else if (m.type === 'terrainMesh') {
        addTerrain(m.detail, detailMat, 'terrain');
        addTerrain(m.ring, ringMat, 'terrain');
        terrainReady = true;
        timings.terrainMesh = m.ms;
      } else if (m.type === 'ground') {
        const day = groundTexture(m.day, renderer), night = groundTexture(m.night, renderer), ring = groundTexture(m.ring, renderer);
        detailMat.map = day; detailMat.emissiveMap = night; detailMat.color.set(0xffffff); detailMat.needsUpdate = true;
        ringMat.map = ring; ringMat.color.set(0xffffff); ringMat.needsUpdate = true;
        memory.add('ground', textureBytes(m.day.width, m.day.height) + textureBytes(m.night.width, m.night.height) + textureBytes(m.ring.width, m.ring.height));
        groundReady = true;
        workerBytes += m.bytes;
        timings.ground = m.ms;
      } else if (m.type === 'error') {
        reject(new Error(m.message));
      }
    };
  });
  const init: WorldInit = {
    type: 'init', dataRoot: DATA_ROOT, files: { overview: manifest.files.overview, terrain: manifest.files.terrain },
    groundTexWidth: Math.min(q.groundTexWidth, maxTex), terrainStride: q.terrainStride,
  };
  world.postMessage(init);

  function addTerrain(d: TerrainMeshData, mat: THREE.Material, kind: string): void {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(d.positions, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(d.normals, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(d.uvs, 2));
    g.setIndex(new THREE.BufferAttribute(d.indices, 1));
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, mat);
    mesh.matrixAutoUpdate = false;
    scene.add(mesh);
    memory.add(kind, d.positions.byteLength + d.normals.byteLength + d.uvs.byteLength + d.indices.byteLength);
  }

  const tdata = await terrainData;
  const terrain = new TerrainSampler(tdata);
  setProgress(0.35, 'starting the builders…');
  const pool = new GenPool(q.workers);
  pool.init({ type: 'init', dataRoot: DATA_ROOT, terrain: tdata, detail: frame.detail, chunk: frame.chunk });
  const streaming = new Streaming(frame, manifest, pool, scene, buildingMat, q);

  // ------------------------------------------------------------------ camera, UI
  const cam = new FreeCamera(camera, terrain, frame.ring);
  const nav = new MouseNav(cam, canvas, new Picker(renderer, scene, [sky.mesh]), terrain);
  const bmView = (b: Bookmark, v: 'overview' | 'low'): View => cam.viewOf(b.x, b.y, b.heading, b.views[v].agl, b.views[v].back);
  const startBm = bookmarks.find((b) => b.id === (params.get('bm') ?? '')) ?? null;
  const hash = location.hash.match(/^#@(-?[\d.]+),(-?[\d.]+)(?:,([\d.]+))?(?:,(-?[\d.]+))?(?:,(-?[\d.]+))?/);
  if (startBm) cam.set(bmView(startBm, (params.get('view') as 'overview' | 'low') ?? 'overview'));
  else if (hash) {
    const { x, y } = frame.toLocal(+hash[1], +hash[2]);
    cam.set({ x, y: terrain.heightAt(x, y) + (hash[3] ? +hash[3] : 150), z: -y, yaw: hash[4] ? (-(+hash[4]) * Math.PI) / 180 : 0,
      pitch: hash[5] ? ((+hash[5]) * Math.PI) / 180 : -0.25 });
  } else {
    const mk = bookmarks.find((b) => b.id === 'makola');
    cam.set(mk ? cam.viewOf(mk.x, mk.y, 15, 420, 1500) : { x: 0, y: 400, z: 0, yaw: 0, pitch: -0.3 });
  }
  cam.bindTouch($('touch'));
  const labels = new Labels($('labels'), places, terrain);
  buildMenu($<HTMLSelectElement>('jump'), bookmarks, landmarks, places, (t) => {
    if (t.kind === 'bookmark') cam.flyTo(bmView(t.b, 'overview'));
    else cam.flyTo(cam.viewOf(t.p.x, t.p.y, 200, t.p.t === 3 ? 170 : 330, t.p.t === 3 ? 450 : 950));
  });
  const setNight = (on: boolean) => { sky.set(on); $('nightBtn').textContent = on ? 'Day' : 'Night'; };
  $('nightBtn').addEventListener('click', () => setNight(!sky.night));
  const frames = new FrameStats();
  const gpuTimer = new GpuTimer(gl);
  const perf = new PerfOverlay(document.body, frames, gpuTimer, params.has('perf') && !harness);
  cam.onKey = (code) => {
    if (code === 'KeyN') setNight(!sky.night);
    if (code === 'KeyP' || code === 'Backquote') perf.toggle();
    if (code === 'KeyL') labels.visible = !labels.visible;
  };
  if (params.get('night') === '1') setNight(true);

  // ------------------------------------------------------------------ harness API
  let benchRun: { flight: BenchFlight; resolve: (r: BenchResult) => void; warm: boolean } | null = null;
  let gpuMemMax = 0;
  let readyResolve!: () => void;
  const ready = new Promise<void>((r) => (readyResolve = r));
  const api: AccraApi = {
    ready, flyableMs: null, flyableBytes: null, gpu: gpuName,
    goto(id, view = 'overview') {
      const b = bookmarks.find((x) => x.id === id);
      if (!b) return false;
      cam.set(bmView(b, view));
      streamT = 1;
      return true;
    },
    viewParams(id, view = 'overview') {
      const b = bookmarks.find((x) => x.id === id);
      if (!b) return null;
      const v = bmView(b, view);
      const ll = frame.toLatLon(v.x, -v.z);
      return { lat: ll.lat, lon: ll.lon, agl: v.y - terrain.heightAt(v.x, -v.z), heading: (-v.yaw * 180) / Math.PI, pitch: (v.pitch * 180) / Math.PI };
    },
    idle(timeoutMs = 60000) {
      return new Promise<boolean>((resolve) => {
        const start = performance.now();
        let settled = 0;
        const tick = () => {
          const ok = terrainReady && groundReady && streaming.idle() && !cam.flying;
          settled = ok ? settled + 1 : 0;
          if (settled >= 30) resolve(true);
          else if (performance.now() - start > timeoutMs) resolve(false);
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
    },
    stats() {
      const s = streaming.stats(), f = frames.summary();
      return { ...s, fps: f.fps, low1: f.low1, calls: renderer.info.render.calls, tris: renderer.info.render.triangles,
        gpuMemMB: memory.total() / 1048576, memory: memory.byKind(), flyableMs: api.flyableMs, timings, preset: q.preset, gpu: gpuName };
    },
    bench() {
      return new Promise<BenchResult>((resolve) => {
        const flight = new BenchFlight(terrain);
        flight.start(camera);
        cam.enabled = false;
        nav.enabled = false;
        benchRun = { flight, resolve, warm: true };
        streamT = 1;
        // pre-stream the start so the run measures streaming at speed, not the initial load
        api.idle(90000).then(() => { if (benchRun) { benchRun.warm = false; gpuMemMax = 0; } });
      });
    },
    genbench(files, runs = 5) {
      const pick = files ?? [...manifest.packs].sort((a, b) => b.buildings - a.buildings).slice(0, 8).map((p) => p.file);
      return new Promise((resolve) => {
        const w = new Worker(new URL('./workers/genbench.worker.ts', import.meta.url), { type: 'module', name: 'genbench' });
        w.onmessage = (e: MessageEvent) => { resolve({ packs: pick, ...(e.data as Record<string, unknown>) }); w.terminate(); };
        w.postMessage({ dataRoot: DATA_ROOT, files: pick, terrain: tdata, detail: frame.detail, chunk: frame.chunk, runs });
      });
    },
    setNight,
  };
  window.__accra = api;

  // ------------------------------------------------------------------ loop
  const hudWhere = $('hud').querySelector('.where') as HTMLElement, hudStats = $('hud').querySelector('.stats') as HTMLElement;
  let last = performance.now(), streamT = 1, hudT = 1, frameNo = 0, loaded = false;
  const camVel = new THREE.Vector3(), prevPos = camera.position.clone(), tmpV = new THREE.Vector3();
  let lastStreamPass = false;
  const loadStart = performance.now();
  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  });

  renderer.setAnimationLoop(() => {
    const now = performance.now();
    const rawMs = now - last;
    last = now;
    const dt = Math.min(rawMs / 1000, 0.1);
    if (loaded) frames.push(rawMs);

    if (benchRun && !benchRun.warm) {
      const s = streaming.stats();
      const heap = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? 0;
      benchRun.flight.update(camera, dt, { ms: rawMs, calls: renderer.info.render.calls, tris: renderer.info.render.triangles,
        buildings: s.buildings, ready: s.ready, queued: s.queued + s.inFlight, upMB: s.uploadedMBFrame, gpuMs: gpuTimer.last,
        attached: streaming.attachedFrame, streamPass: lastStreamPass, heapMB: Math.round(heap / 1048576) });
      if (benchRun.flight.done) {
        const r = benchRun.flight.result({ preset: q.preset, gpuMemMaxMB: gpuMemMax, genUsPerBuilding: s.usPerBuilding,
          gpu: gpuName, pixelRatio: renderer.getPixelRatio() });
        console.log('BENCH ' + JSON.stringify(r));
        benchRun.resolve(r);
        benchRun = null;
        cam.enabled = true;
        nav.enabled = true;
      }
    } else if (!benchRun) {
      cam.update(dt);
    }
    const p = camera.position;
    const ground = terrain.heightAt(p.x, -p.z);
    // velocity from the camera itself (free flight, fly-to, bench rails): feeds the streaming prefetch
    if (dt > 0) {
      tmpV.subVectors(p, prevPos).divideScalar(dt);
      if (tmpV.lengthSq() > 4e6) tmpV.set(0, 0, 0);          // teleports are not velocity
      camVel.lerp(tmpV, 0.15);
    }
    prevPos.copy(p);
    streamT += dt;
    lastStreamPass = false;
    if (streamT > 0.25) {
      streamT = 0;
      lastStreamPass = true;
      streaming.update(camera, camVel, p.y - ground);
      const R = streaming.loadRadius;
      sky.fog.near += (R * 0.38 - sky.fog.near) * 0.25;
      sky.fog.far += (R * 1.02 - sky.fog.far) * 0.25;
    }
    streaming.pump();
    sky.follow(camera);
    gpuTimer.begin();
    renderer.render(scene, camera);
    gpuTimer.end();
    gpuMemMax = Math.max(gpuMemMax, memory.total() / 1048576);
    if ((frameNo++ & 1) === 0) labels.update(camera);

    if (!loaded) {
      const s = streaming.stats();
      setProgress(0.35 + 0.65 * Math.min(1, s.ready / Math.max(8, s.ready + s.queued + s.inFlight)),
        `building the city… ${s.buildings.toLocaleString()} buildings`);
      if (terrainReady && groundReady && (streaming.idle() || now - loadStart > 12000)) {
        loaded = true;
        api.flyableMs = Math.round(performance.now());
        const mainBytes = performance.getEntriesByType('resource').reduce((a, e) => a + ((e as PerformanceResourceTiming).transferSize || 0), 0);
        api.flyableBytes = mainBytes + workerBytes + streaming.packBytes;
        $('loading').style.display = 'none';
        readyResolve();
      }
    }
    hudT += dt;
    if (hudT > 0.5) {
      hudT = 0;
      const area = labels.nearestArea(p.x, p.z);
      hudWhere.innerHTML = area ? `Over <span>${area.replace(/[<>&]/g, '')}</span>` : 'Greater Accra';
      const ll = frame.toLatLon(p.x, -p.z);
      const s = streaming.stats();
      hudStats.textContent = `${Math.round(p.y - ground)} m up · ${Math.round(cam.flySpeed)} m/s · ${frames.summary().fps.toFixed(0)} fps\n`
        + `${s.buildings.toLocaleString()} of ${streaming.totalBuildings.toLocaleString()} buildings loaded\n`
        + `${ll.lat.toFixed(4)}°N, ${Math.abs(ll.lon).toFixed(4)}°${ll.lon < 0 ? 'W' : 'E'}`;
    }
    if (perf.due(dt)) perf.update(renderer.info, streaming.stats(), { preset: q.preset, flyable: api.flyableMs ? (api.flyableMs / 1000).toFixed(1) + ' s' : '…' });
  });
}

main().catch((e: unknown) => fail(e instanceof Error ? e.message : String(e)));
