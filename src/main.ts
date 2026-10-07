import * as THREE from 'three';
import './style.css';
import { getQuality } from './core/quality';
import { Frame } from './geo/frame';
import { DATA_ROOT, fetchJson, type Bookmark, type Landmark, type Manifest, type Place } from './data/manifest';
import { TerrainSampler, type TerrainData } from './gen/terrainSampler';
import { GenPool } from './workers/pool';
import type { TerrainMeshData, WorldInit, WorldResponse } from './workers/protocol';
import { Streaming } from './stream/streaming';
import { buildingLayer, detailLayer, ORDER, roadLayer } from './stream/layers';
import { memory, textureBytes } from './stream/memory';
import { HAZE_FOG, HAZE_PARS, createBuildingMaterial, createTerrainMaterial, groundTexture, type SharedUniforms } from './render/materials';
import { applyDrainCut, createDecalMaterial, createDrainMaskMaterial, createRoadMaterial, createRoadUniforms, loadRoadTextures, updateRoadOrigin } from './render/roadMaterial';
import { Props } from './render/props';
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
  /** camera at local (x, y) metres, `agl` above the ground, heading (deg, clockwise from north) and pitch (deg) */
  look(x: number, y: number, agl: number, heading: number, pitch: number): void;
  /** resolves when the road texture arrays are on the GPU (or failed / disabled) */
  roadTextures: Promise<string>;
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
  // stencil: open drains cut the terrain (src/render/roadMaterial.ts)
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: q.antialias, powerPreference: 'high-performance', stencil: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, q.pixelRatioCap));
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const gl = renderer.getContext() as WebGL2RenderingContext;
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  const gpuName = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 2, 90000);
  const shared: SharedUniforms = { uNight: { value: 0 }, uNightTex: { value: null }, uGroundRect: { value: new THREE.Vector4() },
    uHaze: { value: 26000 }, uFadeR: { value: q.minLoadRadius } };
  {
    const [x0, y0, x1, y1] = frame.detail;
    shared.uGroundRect.value.set(x0, y1, 1 / (x1 - x0), 1 / (y1 - y0));
  }
  const buildingMat = createBuildingMaterial(shared);
  const roadUniforms = createRoadUniforms();
  const roadMask = { value: null as THREE.Texture | null }, roadNear = { value: 0 };
  const detailMat = createTerrainMaterial(shared, null, null, { road: roadUniforms, roadMask, roadNear });
  const ringMat = createTerrainMaterial(shared, null, null);
  applyDrainCut(detailMat);
  applyDrainCut(ringMat);
  const roadMat = createRoadMaterial(roadUniforms, shared);
  roadMat.polygonOffset = true; roadMat.polygonOffsetFactor = -1; roadMat.polygonOffsetUnits = -4;   // 5 cm above the terrain at any range
  const detailSolidMat = createRoadMaterial(roadUniforms, shared);
  const decalMat = createDecalMaterial(roadUniforms, shared);
  const drainMaskMat = createDrainMaskMaterial();
  // overhead cables: 1 px lines, so they fade out with distance instead of turning into black scribbles from the air
  const cableMat = new THREE.LineBasicMaterial({ color: 0x15161a, transparent: true, depthWrite: false });
  cableMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vCamD;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCamD = length((modelMatrix * vec4(transformed, 1.0)).xyz - cameraPosition);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vCamD;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= 1.0 - smoothstep(70.0, 190.0, vCamD);');
  };
  const sky = new Sky(renderer, scene, shared, [detailMat, ringMat]);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(160000, 160000),
    new THREE.MeshStandardMaterial({ color: 0x1d5566, roughness: 0.12, metalness: 0.0, envMapIntensity: 0.9 }));
  (sea.material as THREE.MeshStandardMaterial).onBeforeCompile = (sh) => {
    sh.uniforms.uHaze = shared.uHaze;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHazeW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHazeW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vHazeW;\n${HAZE_PARS}`)
      .replace('#include <fog_fragment>', HAZE_FOG);
  };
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
        shared.uNightTex.value = night;
        ringMat.map = ring; ringMat.color.set(0xffffff); ringMat.needsUpdate = true;
        roadMask.value = groundTexture(m.roads, renderer, false);
        detailMat.needsUpdate = true;
        memory.add('ground', textureBytes(m.day.width, m.day.height) + textureBytes(m.night.width, m.night.height) + textureBytes(m.ring.width, m.ring.height)
          + textureBytes(m.roads.width, m.roads.height));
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
    mesh.renderOrder = ORDER.cut;           // after the drain masks
    scene.add(mesh);
    memory.add(kind, d.positions.byteLength + d.normals.byteLength + d.uvs.byteLength + d.indices.byteLength);
  }

  const tdata = await terrainData;
  tdata.meshStride = q.terrainStride;      // roads drape on the rendered triangles (TerrainSampler.meshHeightAt)
  const terrain = new TerrainSampler(tdata);
  setProgress(0.35, 'starting the builders…');
  const pool = new GenPool(q.workers);
  pool.init({ type: 'init', dataRoot: DATA_ROOT, terrain: tdata, detail: frame.detail, chunk: frame.chunk });
  const props = new Props(scene, shared);
  const streaming = new Streaming(frame, manifest, pool, scene, [
    buildingLayer(buildingMat, q),
    roadLayer(roadMat, decalMat, q),
    detailLayer(detailSolidMat, drainMaskMat, cableMat, props, q),
  ], q);
  streaming.held.add('roads').add('detail');      // first the buildings around the start: flyable sooner
  // compile the road, decal, mask, cable and prop programs now (in parallel where KHR_parallel_shader_compile exists),
  // not on the frame the first road chunk appears
  {
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.Float32BufferAttribute([0, -1000, 0, 1, -1000, 0, 0, -1000, 1], 3));
    tri.setAttribute('color', new THREE.Uint8BufferAttribute([255, 255, 255, 255, 255, 255, 255, 255, 255], 3, true));
    tri.setAttribute('aLayer', new THREE.Uint8BufferAttribute([0, 0, 0], 1));
    tri.setAttribute('aUv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1], 2));
    tri.setAttribute('aPrm', new THREE.Uint8BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4));
    const warm: THREE.Object3D[] = [roadMat, detailSolidMat, decalMat, drainMaskMat].map((m: THREE.Material) => new THREE.Mesh(tri, m));
    warm.push(new THREE.LineSegments(tri, cableMat));
    const group = new THREE.Group();
    group.add(...warm);
    scene.add(group);
    renderer.compileAsync(scene, camera).catch(() => {}).finally(() => { scene.remove(group); });
  }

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
  buildMenu($<HTMLInputElement>('jump'), $<HTMLUListElement>('jumplist'), bookmarks, landmarks, places, (t) => {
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
  // road textures load after the city is flyable: from the air the flat colours read the same
  let roadTexInfo = 'pending';
  const roadTextures = ready.then(async () => {
    if (q.roadTex === 'none') return (roadTexInfo = 'off');
    const t0 = performance.now();
    try {
      const r = await loadRoadTextures(renderer, roadUniforms, q.roadTex === 'uastc' ? 'uastc' : 'etc1s');
      memory.add('roadTextures', r.gpuBytes);
      timings.roadTextures = Math.round(performance.now() - t0);
      return (roadTexInfo = `${q.roadTex} ${(r.bytes / 1048576).toFixed(1)} MB, gpu ${(r.gpuBytes / 1048576).toFixed(1)} MB, format ${r.format}`);
    } catch (e) {
      console.error('road textures', e);
      return (roadTexInfo = 'failed');
    }
  });
  const api: AccraApi = {
    ready, flyableMs: null, flyableBytes: null, gpu: gpuName, roadTextures,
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
        gpuMemMB: memory.total() / 1048576, memory: memory.byKind(), flyableMs: api.flyableMs, timings, preset: q.preset, gpu: gpuName,
        props: props.count, propDraws: props.drawCalls, roadTex: roadTexInfo, near: camera.near };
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
    look(x, y, agl, heading, pitch) {
      const g = Math.max(terrain.heightAt(x, y), terrain.meshHeightAt(x, y));
      cam.set({ x, y: g + agl, z: -y, yaw: (-heading * Math.PI) / 180, pitch: (pitch * Math.PI) / 180 });
      streamT = 1;
    },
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
    // near plane follows the height above ground: 25 cm at eye level (kerbs, drains), 2 m from the air (depth precision)
    const near = Math.min(2, Math.max(0.2, (p.y - Math.max(ground, terrain.meshHeightAt(p.x, -p.z))) * 0.12));
    if (Math.abs(near - camera.near) > camera.near * 0.08) { camera.near = near; camera.updateProjectionMatrix(); }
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
      shared.uFadeR.value += (R - shared.uFadeR.value) * 0.25;
    }
    streaming.pump();
    props.update();
    roadUniforms.uTime.value = now / 1000;
    roadNear.value = p.y - ground < q.roadMaxAgl ? q.roadRadius : 0;
    updateRoadOrigin(roadUniforms, camera);
    sky.follow(camera);
    gpuTimer.begin();
    renderer.render(scene, camera);
    gpuTimer.end();
    gpuMemMax = Math.max(gpuMemMax, memory.total() / 1048576);
    if ((frameNo++ & 1) === 0) labels.update(camera, p.y - ground);

    if (!loaded) {
      const s = streaming.stats();
      setProgress(0.35 + 0.65 * Math.min(1, s.ready / Math.max(8, s.ready + s.queued + s.inFlight)),
        `building the city… ${s.buildings.toLocaleString()} buildings`);
      if (terrainReady && groundReady && (streaming.idle(['buildings']) || now - loadStart > 12000)) {
        loaded = true;
        api.flyableMs = Math.round(performance.now());
        const mainBytes = performance.getEntriesByType('resource').reduce((a, e) => a + ((e as PerformanceResourceTiming).transferSize || 0), 0);
        api.flyableBytes = mainBytes + workerBytes + streaming.packBytes;
        streaming.held.clear();
        streamT = 1;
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
    if (perf.due(dt)) {
      const s = streaming.stats(), r = s.layers.roads, d = s.layers.detail;
      perf.update(renderer.info, s, {
        preset: q.preset, flyable: api.flyableMs ? (api.flyableMs / 1000).toFixed(1) + ' s' : '…',
        roads: `${r.ready} chunks ${(r.tris / 1e6).toFixed(2)} M tris r ${(r.radius / 1000).toFixed(1)} km ${r.genMsAvg.toFixed(0)} ms/chunk`,
        detail: `${d.ready} chunks ${(d.tris / 1e3).toFixed(0)} k tris, ${props.count} props (${props.drawCalls} draws) ${d.genMsAvg.toFixed(0)} ms/chunk`,
        near: camera.near.toFixed(2) + ' m',
      });
    }
  });
}

main().catch((e: unknown) => fail(e instanceof Error ? e.message : String(e)));
