// The fountains: from their specs, one nozzle table and one program texture for all of them, and for each fountain
// its stone, its pool (simulation, surface, underwater material), its tier bowls' water, and four draws of moving
// water (columns, sheets, drops, mist) whose shaders do all the motion. A frame on the CPU: the shared uniforms, each
// fountain's detail by distance (a prefix of its drops and mist), and the landing zones of its pool (a few numbers a
// nozzle). Nothing is allocated in the frame.
import * as THREE from 'three';
import type { Quality } from '../quality';
import { basinGeometry, mergeGeometries } from './basin';
import { dropMaterial, dropMesh, impactMaterial, impactPoints, mistMaterial, spreadInstances } from './drops';
import { NOZ_TEXELS } from './glsl';
import { MAX_LAMPS, MAX_ZONES, PoolSim, patchFilm, patchUnderwater, surfaceGeometry, waterMaterial, type WaterLook } from './pool';
import { ProgramReader, programTexture } from './program';
import { COLUMN_KINDS, KIND_ID, SHEET_KINDS, type FountainSpec, type Nozzle } from './spec';
import { columnMaterial, gridTemplate, sheetMaterial, streamMesh } from './streams';

const G = 9.81;
/** drops are drawn this many times their size: each stands for a cluster of the real ones, which are far more */
const DROP_BASE = 7;
/** the part of the drops whose landing is drawn into the ripple simulation */
const IMPACT_SHARE = 0.4;

/** the column's air drag (1/s) by kind: aerated water is slowed far more than a glass stream */
function columnDrag(n: Nozzle): number {
  const aer = n.aeration ?? 0;
  switch (n.kind) {
    case 'laminar': return 0.035;
    case 'foam': return 0.2 + aer * 0.25;
    case 'spray': return 0.14;
    case 'bell': return 0.08;
    case 'weir': return 0.06 + aer * 0.2;
    default: return 0.05;
  }
}

const apexTime = (vy: number, k: number) => Math.log(1 + (k * Math.max(vy, 0)) / G) / k;
const apexHeight = (vy: number, k: number) => (vy - G * apexTime(vy, k)) / k;
/** the upward speed that reaches height h with drag k */
function speedFor(h: number, k: number): number {
  let lo = 0, hi = 200;
  for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (apexHeight(m, k) < h) lo = m; else hi = m; }
  return (lo + hi) / 2;
}

/** where water comes down on the CPU (the same as the shader's landY) */
interface Land { cx: number; cz: number; round: boolean; rx: number; rz: number; waterY: number; ground: number; bowlR: number[]; bowlY: number[]; c?: number; s?: number }
function landY(L: Land, x: number, z: number): number {
  // ACCRA: a turned fountain's pool tested in its own frame (c, s: its yaw's cosine and sine)
  const ex = x - L.cx, ez = z - L.cz, c = L.c ?? 1, s = L.s ?? 0;
  const dx = ex * c - ez * s, dz = ex * s + ez * c, r = Math.hypot(dx, dz);
  const pool = L.round ? r < L.rx : Math.abs(dx) < L.rx && Math.abs(dz) < L.rz;
  let y = pool ? L.waterY : L.ground;
  for (let i = 0; i < 3; i++) if (r < L.bowlR[i]) y = Math.max(y, L.bowlY[i]);
  return y;
}

interface NozzleRow {
  n: Nozzle; row: number; kind: number; pos: THREE.Vector3; dir: THREE.Vector3; vmax: number; k: number;
  flight: number; land: THREE.Vector3; landR: number; chRow: number; len: number; phase: number; inPool: boolean;
}

interface Live {
  spec: FountainSpec;
  centre: THREE.Vector3;
  sphere: THREE.Sphere;
  rows: NozzleRow[];
  land: Land;
  objects: THREE.Object3D[];
  waterObjects: THREE.Object3D[];
  fxObjects: THREE.Object3D[];
  drops: THREE.Mesh | null;
  mist: THREE.Mesh | null;
  dropsN: number;
  mistN: number;
  dropU: { uDropSize: THREE.IUniform; uGain: THREE.IUniform };
  mistU: { uMistSize: THREE.IUniform; uGain: THREE.IUniform };
  sim: PoolSim | null;
  impacts: THREE.Points | null;
  impactU: { uBox: THREE.IUniform; uPoolY: THREE.IUniform; uDt: THREE.IUniform; uImpBoost: THREE.IUniform } | null;
  water: THREE.Mesh | null;
  simU: THREE.IUniform;
  simTexelU: THREE.IUniform;
  /** the nozzle rows that come down in the pool, for its landing zones */
  zoneRows: NozzleRow[];
  /** its distance from the camera this frame, and the time its simulation has not yet stepped */
  dist: number;
  simOwed: number;
  /** its underwater material's uniforms (for a page's own ground under a natural pool) */
  uw?: Record<string, THREE.IUniform>;
  /** a wall's film of water: its flow uniform and program row */
  film?: { u: THREE.IUniform; row: number };
}

export interface SystemDeps {
  envCube: THREE.IUniform;
  refr: THREE.IUniform;
  refrA: THREE.IUniform;
  res: THREE.IUniform;
  /** the size of the target the mist is drawn into */
  mistRes: THREE.IUniform;
  noise: THREE.Texture;
  rippleN: THREE.Texture;
  caustic: THREE.Texture;
  mosaic: THREE.Texture;
  granite: THREE.Texture;
  /** a wall's stone (ledgestone), when there are walls */
  slate?: THREE.Texture;
  sun: THREE.DirectionalLight;
}

export class FountainSystem {
  readonly world = new THREE.Group();
  readonly waterScene = new THREE.Scene();
  readonly fxScene = new THREE.Scene();
  /** the mist: drawn after the rest of the moving water, at half resolution where the preset says */
  readonly mistScene = new THREE.Scene();
  /** shared by every fountain material: the clock, the wind, the light */
  readonly u = {
    uNoz: { value: null as THREE.Texture | null }, uProg: { value: null as THREE.Texture | null }, uProgRows: { value: 1 },
    uTime: { value: 0 }, uWind: { value: new THREE.Vector2(0.8, 0.3) }, uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uSunCol: { value: new THREE.Color(3, 3, 3) }, uSkyCol: { value: new THREE.Color(0.4, 0.5, 0.7) },
    uGroundCol: { value: new THREE.Color(0.3, 0.28, 0.25) }, uNight: { value: 0 }, uRainbow: { value: 1 },
  };
  private readonly live: Live[] = [];
  private reader: ProgramReader | null = null;
  private progTex: THREE.DataTexture | null = null;
  private nozTex: THREE.DataTexture | null = null;
  private readonly quad: THREE.Mesh;
  private readonly quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly bowlWater: THREE.ShaderMaterial;
  /** ACCRA: holds the simulation's program from one set of fountains to the next (compile) */
  private simKept: THREE.ShaderMaterial | null = null;
  private readonly tmp = new THREE.Vector3();
  private readonly frustum = new THREE.Frustum();
  private readonly pv = new THREE.Matrix4();
  private readonly clear = new THREE.Color();
  /** splashes made by a click: where, which pool, until when */
  private readonly splashes = Array.from({ length: 4 }, () => ({ f: -1, x: 0, z: 0, until: 0 }));
  private readonly plane = new THREE.Plane();
  /** a page's own water surfaces (rivers), drawn in the pools' pass */
  private readonly extraWater: THREE.Mesh[] = [];
  enabled = true;
  /** layers on and off, for measuring one against the rest */
  readonly layers = { columns: true, sheets: true, drops: true, mist: true, pools: true, sims: true };
  /** drawn this frame (the HUD) */
  stats = { drops: 0, mist: 0, sims: 0 };
  /** any fountain in view this frame: none, and the frame skips the pools' and the jets' passes and copies */
  anyVisible = false;

  constructor(private readonly q: Quality, private readonly deps: SystemDeps) {
    this.world.name = 'fountains';
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.quad = new THREE.Mesh(tri);
    this.quad.frustumCulled = false;
    this.bowlWater = waterMaterial(this.waterShared(), { sim: false, shadows: this.shadowTaps(), agitate: 0.9, box: new THREE.Vector4(0, 0, 1, 1) });
  }

  private shadowTaps(): number { return this.q.preset === 'low' ? 1 : this.q.preset === 'medium' ? 1 : 2; }

  private waterShared() {
    const sun = this.deps.sun;
    return {
      uRefr: this.deps.refrA, uRes: this.deps.res, uEnv: this.deps.envCube, uNormN: { value: this.deps.rippleN }, uNoise: { value: this.deps.noise },
      uTime: this.u.uTime, uSunDir: this.u.uSunDir, uSunCol: this.u.uSunCol, uSkyCol: this.u.uSkyCol, uNight: this.u.uNight,
      uShadow: { value: null as THREE.Texture | null }, uShadowMat: { value: sun.shadow.matrix },
      uShadowTexel: { value: new THREE.Vector2(1 / this.q.shadowRes, 1 / this.q.shadowRes) },
    };
  }

  /** the fountains to show (replaces any before) */
  set(specs: FountainSpec[]): void {
    this.dispose();
    const { tex, first, rows: progRows } = programTexture(specs.map((s) => s.program));
    this.progTex = tex;
    this.reader = new ProgramReader(specs.map((s) => s.program));
    this.u.uProg.value = tex;
    this.u.uProgRows.value = progRows;
    const total = specs.reduce((n, s) => n + s.nozzles.length, 0);
    const table = new Float32Array(NOZ_TEXELS * 4 * Math.max(1, total));
    let row = 0;
    specs.forEach((spec, fi) => {
      const live = this.build(spec, first[fi], row, table);
      row += spec.nozzles.length;
      this.live.push(live);
    });
    const nt = new THREE.DataTexture(table, NOZ_TEXELS, Math.max(1, total), THREE.RGBAFormat, THREE.FloatType);
    nt.minFilter = nt.magFilter = THREE.NearestFilter;
    nt.generateMipmaps = false;
    nt.needsUpdate = true;
    this.nozTex = nt;
    this.u.uNoz.value = nt;
  }

  private build(spec: FountainSpec, progFirst: number, firstRow: number, table: Float32Array): Live {
    const q = this.q, [ax, az] = spec.at, b = spec.basin;
    // ACCRA: the ground it stands on: its heights are over that (wy its water's level in the world)
    const gy = spec.ground ?? 0, wy = b.waterY + gy;
    const centre = new THREE.Vector3(ax, gy, az);
    // ACCRA: which way it faces: local (x, z) to the world's as three's rotation.y turns them; azimuths less the yaw
    const yaw = spec.yaw ?? 0, yc = Math.cos(yaw), ys = Math.sin(yaw), turned = Math.abs(yaw) > 1e-4;
    const sim = q.sim > 0 && !turned;
    const land: Land = {
      cx: ax, cz: az, round: b.shape === 'round', rx: b.shape === 'round' ? b.radius! : b.halfX!, rz: b.shape === 'round' ? b.radius! : b.halfZ!,
      waterY: wy, ground: gy, bowlR: [0, 0, 0], bowlY: [0, 0, 0], c: yc, s: ys,
    };
    spec.bowls.slice(0, 3).forEach((bw, i) => { land.bowlR[i] = bw.radius + 0.1; land.bowlY[i] = bw.y + gy; });
    const len = Math.min(64, spec.program.length);
    // ---- the nozzle table
    const rows: NozzleRow[] = [];
    let top = b.rimHeight + gy;
    spec.nozzles.forEach((n, i) => {
      const r = firstRow + i, kind = KIND_ID[n.kind], k = columnDrag(n);
      const pos = new THREE.Vector3(ax + n.pos[0] * yc + n.pos[2] * ys, n.pos[1] + gy, az - n.pos[0] * ys + n.pos[2] * yc);
      const tilt = ((n.tilt ?? 0) * Math.PI) / 180, azi = ((n.azimuth ?? 0) * Math.PI) / 180 - yaw;
      const weir = n.kind === 'weir';
      // (a weir's lip faces the way of its azimuth; the shader reads that from the direction)
      const dir = weir ? new THREE.Vector3(Math.cos(azi), 0, Math.sin(azi)) : new THREE.Vector3(Math.sin(tilt) * Math.cos(azi), Math.cos(tilt), Math.sin(tilt) * Math.sin(azi));
      const sheetAng = n.kind === 'curtain' || weir ? ((n.sheetAngle ?? (weir ? -3 : -4)) * Math.PI) / 180 : ((n.sheetAngle ?? 35) * Math.PI) / 180;
      let vmax: number;
      if (n.kind === 'curtain' || weir) vmax = n.height;
      else if (n.kind === 'bell') vmax = speedFor(n.height, k) / Math.max(0.2, Math.sin(sheetAng));
      else vmax = speedFor(n.height, k) / Math.max(0.15, Math.cos(tilt));
      // fly a parcel at full speed until it comes down: how long, and where
      const v0 = weir ? dir.clone().multiplyScalar(Math.cos(sheetAng) * vmax).add(new THREE.Vector3(0, Math.sin(sheetAng) * vmax, 0))
        : n.kind === 'bell' || n.kind === 'curtain' ? new THREE.Vector3(Math.cos(sheetAng), Math.sin(sheetAng), 0).multiplyScalar(vmax) : dir.clone().multiplyScalar(vmax);
      const p0 = n.kind === 'bell' || n.kind === 'curtain' ? pos.clone().add(new THREE.Vector3(n.radius, 0, 0)) : pos.clone();
      const vt = new THREE.Vector3(0, -G / k, 0);
      let flight = 6, landP = p0.clone();
      for (let t = 0.01; t < 8; t += 0.01) {
        const e = (1 - Math.exp(-k * t)) / k;
        const p = new THREE.Vector3(p0.x + vt.x * t + (v0.x - vt.x) * e, p0.y + vt.y * t + (v0.y - vt.y) * e, p0.z + vt.z * t + (v0.z - vt.z) * e);
        top = Math.max(top, p.y);
        if (t > 0.05 && p.y < landY(land, p.x, p.z)) { flight = t; landP = p; break; }
      }
      const aer = n.aeration ?? (n.kind === 'foam' ? 0.85 : n.kind === 'spray' ? 0.3 : 0);
      const spread = n.spread ?? (n.kind === 'foam' ? 0.16 : n.kind === 'spray' ? 0.08 : n.kind === 'laminar' ? 0.03 : 0.05);
      const breakup = n.breakup ?? (n.kind === 'foam' ? 0.32 : n.kind === 'spray' ? 0.12 : n.kind === 'laminar' ? 2.5 : 1);
      // the drops' fall from the break-up: how far they spread when they land
      const fallT = Math.sqrt((2 * Math.max(0.3, n.height)) / G);
      const landR = n.kind === 'bell' || n.kind === 'curtain' || weir ? Math.hypot(landP.x - pos.x, landP.z - pos.z) : Math.min(4, spread * vmax * fallT * 0.7 + 0.1);
      const splash = n.splash ?? (n.kind === 'laminar' ? 0.85 : n.kind === 'foam' ? 0.18 : n.kind === 'spray' ? 0.15 : n.kind === 'bell' ? 0.6 : weir ? 0.7 - 0.3 * aer : 0.55);
      const o = r * NOZ_TEXELS * 4;
      const put = (t: number, a: number, bb: number, c: number, d: number) => table.set([a, bb, c, d], o + t * 4);
      const light = n.light ?? [1, 1, 1];
      put(0, pos.x, pos.y, pos.z, kind);
      put(1, dir.x, dir.y, dir.z, vmax);
      put(2, progFirst + n.channel, n.phase ?? 0, n.radius, aer);
      put(3, light[0], light[1], light[2], n.lightPower ?? 1);
      put(4, spread, breakup, k, flight);
      put(5, ax, az, land.round ? 0 : 1 + (turned ? ((yaw % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) + 1e-3 : 0), wy);
      put(6, land.rx, land.rz, 0, apexTime(vmax * dir.y, k));
      put(7, land.bowlR[0], land.bowlR[1], land.bowlR[2], spec.pedestal ?? 0);
      put(8, land.bowlY[0], land.bowlY[1], land.bowlY[2], sheetAng);
      put(9, n.dropScale ?? 1, splash, (i * 0.618) % 1, len);
      put(10, landP.x, landP.y, landP.z, landR);
      put(11, n.rough ?? 0, n.mistScale ?? 1, n.thickness ?? 0, n.glassReach ?? 0);
      put(12, n.lipShape?.[0] ?? 0, n.lipShape?.[1] ?? 0, n.whiteness ?? 1, n.glassOpacity ?? 1);
      put(13, n.streaks ?? 1, n.whiteOpacity ?? 1, 0, 0);
      // (the glass's tint against a clear stream's, which the sheet's white water look has always had)
      const st = n.sheetTint ?? [0.78, 0.92, 0.86], mc = n.murkColour ?? [0, 0, 0], ft = n.foamTint ?? [1, 1, 1];
      put(14, st[0] / 0.78, st[1] / 0.92, st[2] / 0.86, n.murk ?? 0);
      put(15, mc[0], mc[1], mc[2], 0);
      put(16, ft[0], ft[1], ft[2], 0);
      const inPool = Math.abs(landY(land, landP.x, landP.z) - wy) < 1e-3;
      rows.push({ n, row: r, kind, pos, dir, vmax, k, flight, land: landP, landR, chRow: progFirst + n.channel, len, phase: n.phase ?? 0, inPool });
    });
    const ext = b.shape === 'round' ? b.radius! + b.rimWidth : Math.max(b.halfX!, b.halfZ!) + b.rimWidth;
    const sphere = new THREE.Sphere(new THREE.Vector3(ax, (top + gy) * 0.5, az), Math.hypot(ext + 1.5, (top - gy) * 0.5 + 1));
    const live: Live = {
      spec, centre, sphere, rows, land, objects: [], waterObjects: [], fxObjects: [], drops: null, mist: null, dropsN: 0, mistN: 0,
      dropU: { uDropSize: { value: 4 }, uGain: { value: 1 } }, mistU: { uMistSize: { value: 1 }, uGain: { value: 1 } },
      sim: null, impacts: null, impactU: null, water: null, simU: { value: null }, simTexelU: { value: new THREE.Vector2(1, 1) }, zoneRows: [],
      dist: 0, simOwed: 0,
    };
    // ---- the pool's simulation
    const rx = land.rx, rz = land.rz;
    const box = new THREE.Vector4(ax - rx, az - rz, rx * 2, rz * 2);
    const none = b.style === 'none';
    if (sim && !none) {
      live.sim = new PoolSim(q.sim, box, { cx: ax, cz: az, round: land.round, rx, rz, pedestal: spec.bowls.length ? (spec.pedestal ?? 0.35) * 1.3 : 0 });
      live.simU.value = live.sim.texture;
      live.simTexelU.value.set(1 / live.sim.nx, 1 / live.sim.nz);
    }
    // ---- stone and the underwater surfaces
    const natural = b.style === 'natural';
    const geo = basinGeometry(spec);
    const lamps: THREE.Vector4[] = [], lampCol: THREE.Color[] = [];
    for (const r of rows) if (r.n.light && lamps.length < MAX_LAMPS && r.n.kind !== 'curtain') {
      lamps.push(new THREE.Vector4(r.pos.x, Math.min(r.pos.y, wy) - 0.08, r.pos.z, r.n.lightPower ?? 1));
      lampCol.push(new THREE.Color(...r.n.light));
    }
    while (lamps.length < MAX_LAMPS) { lamps.push(new THREE.Vector4()); lampCol.push(new THREE.Color()); }
    const uw = {
      uSim: live.simU, uBox: { value: box }, uWaterY: { value: wy }, uCaust: { value: this.deps.caustic },
      uTime: this.u.uTime, uSunDir: this.u.uSunDir, uNight: this.u.uNight, uLamps: { value: lamps }, uLampCol: { value: lampCol }, uLampN: { value: lamps.filter((l) => l.w > 0).length },
    };
    const mosaic = new THREE.MeshStandardMaterial({ map: this.deps.mosaic, roughness: 0.22, metalness: 0 });
    patchUnderwater(mosaic, uw, q.caustics, sim);
    const granite = new THREE.MeshStandardMaterial({ map: this.deps.granite, roughness: 0.55, metalness: 0 });
    const graniteWet = new THREE.MeshStandardMaterial({ map: this.deps.granite, roughness: 0.5, metalness: 0 });
    patchUnderwater(graniteWet, uw, q.caustics, sim);
    // ACCRA: the stone's colour and the tiles' (the basin's own)
    if (b.stone) { granite.color.setRGB(...b.stone); graniteWet.color.setRGB(...b.stone); }
    if (b.tiles) mosaic.color.setRGB(...b.tiles);
    const brass = new THREE.MeshStandardMaterial({ color: 0xb08d57, roughness: 0.35, metalness: 1 });
    patchUnderwater(brass, uw, q.caustics, sim);
    const add = (g: THREE.BufferGeometry, m: THREE.Material, cast: boolean) => {
      const mesh = new THREE.Mesh(g, m);
      mesh.position.set(ax, gy, az);
      mesh.rotation.y = yaw;
      mesh.updateMatrix();
      mesh.matrixAutoUpdate = false;
      mesh.castShadow = cast;
      mesh.receiveShadow = true;
      this.world.add(mesh);
      live.objects.push(mesh);
    };
    // (one draw a material: each three draw of a lit material costs ~10 us of uniforms on the CPU). A natural pool has
    // no stone: the ground round it is the page's, which takes the same underwater material (underwater(i))
    if (!natural && !none) {
      add(mergeGeometries(geo.stone), granite, true);
      add(mergeGeometries(geo.wet), mosaic, false);
      if (geo.bowls.length) add(mergeGeometries(geo.bowls), graniteWet, true);
      if (geo.fittings) add(geo.fittings, brass, false);
    }
    live.uw = uw;
    // walls: stone, water running down their faces where the spec says, a weir's steel lip
    if (spec.walls?.length) {
      const wallGeo: THREE.BufferGeometry[] = [], lips: THREE.BufferGeometry[] = [];
      for (const w of spec.walls) {
        const box = new THREE.BoxGeometry(w.width, w.height, w.thickness);
        boxUvMetres(box, w.width, w.height, w.thickness, 2);
        box.translate(w.x, w.height / 2, w.z - w.thickness / 2);
        wallGeo.push(box);
        if (w.lip) {
          const l = new THREE.BoxGeometry(w.lip.x1 - w.lip.x0, 0.025, w.lip.out);
          l.translate((w.lip.x0 + w.lip.x1) / 2, w.lip.y - 0.0125, w.z + w.lip.out / 2);
          lips.push(l);
        }
      }
      const w0 = spec.walls[0];
      const film = w0.films ?? [];
      const filmU = {
        uFilmRot: { value: new THREE.Vector4(ax, az, yc, ys) },
        uFilm: { value: 0 }, uFilmZ: { value: az + w0.z }, uFilmTop: { value: (w0.filmTop ?? w0.height) + gy },
        uFilmX: { value: new THREE.Vector4(film[0] ? ax + film[0][0] : 1e9, film[0] ? ax + film[0][1] : -1e9, film[1] ? ax + film[1][0] : 1e9, film[1] ? ax + film[1][1] : -1e9) },
        uNormN: { value: this.deps.rippleN }, uNoiseF: { value: this.deps.noise },
      };
      const slate = new THREE.MeshStandardMaterial({ map: this.deps.slate ?? this.deps.granite, roughness: 0.8, metalness: 0 });
      patchUnderwater(slate, uw, q.caustics, sim);
      patchFilm(slate, filmU, q.wallFilm);
      add(mergeGeometries(wallGeo), slate, true);
      if (lips.length) add(mergeGeometries(lips), new THREE.MeshStandardMaterial({ color: 0xc9ced3, roughness: 0.22, metalness: 1 }), true);
      live.film = { u: filmU.uFilm, row: progFirst + (w0.filmChannel ?? 0) };
    }
    // ---- the pool's surface and the bowls' water
    const shared = this.waterShared();
    const wm = waterMaterial(shared, { sim, shadows: this.shadowTaps(), agitate: 0, box, look: b.water });
    wm.uniforms.uSim = live.simU;
    wm.uniforms.uSimTexel = live.simTexelU;
    const hole = spec.bowls.length ? (spec.pedestal ?? 0.35) * 1.3 : 0;
    if (!none) {
      const water = new THREE.Mesh(surfaceGeometry(b.shape, rx, rz, b.waterY, Math.max(32, Math.round(q.sim / 3)), hole), wm);
      water.position.set(ax, gy, az);
      water.rotation.y = yaw;
      water.updateMatrix();
      water.matrixAutoUpdate = false;
      water.renderOrder = 1;
      this.waterScene.add(water);
      live.water = water;
      live.waterObjects.push(water);
    }
    for (const bw of spec.bowls) {
      const g = new THREE.CircleGeometry(bw.radius, 64);
      g.rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(g, this.bowlWater);
      m.position.set(ax, bw.y + gy, az);
      m.updateMatrix();
      m.matrixAutoUpdate = false;
      this.waterScene.add(m);
      live.waterObjects.push(m);
    }
    // ---- moving water
    const fxU = { ...this.u, uEnv: this.deps.envCube, uNoise: { value: this.deps.noise }, uRefr: this.deps.refr, uRes: this.deps.res };
    const colRows = rows.filter((r) => COLUMN_KINDS.includes(r.n.kind)).map((r) => r.row);
    // (a thick sheet is two layers: the second instance of its row carries a quarter, the layer flag)
    const sheetRows = rows.filter((r) => SHEET_KINDS.includes(r.n.kind)).flatMap((r) => ((r.n.thickness ?? 0) > 0.05 && q.sheetLayers > 1 ? [r.row, r.row + 0.25] : [r.row]));
    if (colRows.length) {
      const m = streamMesh(gridTemplate(q.columnRadial, q.columnLength), colRows, columnMaterial(fxU, q.jetRefraction), sphere);
      m.userData.layer = 'columns';
      this.fxScene.add(m);
      live.fxObjects.push(m);
    }
    if (sheetRows.length) {
      const m = streamMesh(gridTemplate(q.sheetAround, q.sheetDown), sheetRows, sheetMaterial(fxU, q.jetRefraction), sphere);
      m.renderOrder = 11;
      m.userData.layer = 'sheets';
      this.fxScene.add(m);
      live.fxObjects.push(m);
    }
    // drops and mist shared out over the nozzles by their flow
    const allRows = rows.map((r) => r.row);
    const dw = rows.map((r) => r.n.drops ?? (r.n.kind === 'foam' ? 2.5 * Math.sqrt(r.n.height) : r.n.kind === 'spray' ? 0.8 * Math.sqrt(r.n.height) : r.n.kind === 'laminar' ? 0.35 : r.n.kind === 'bell' ? 1.2 : r.n.kind === 'weir' ? (1.8 + 4 * (r.n.aeration ?? 0)) * r.n.radius : 1.0 * r.n.radius));
    const mw = rows.map((r) => r.n.mist ?? (r.n.kind === 'foam' ? 2.0 * (r.n.aeration ?? 0.85) * Math.sqrt(r.n.height) : r.n.kind === 'laminar' ? 0.25 : r.n.kind === 'spray' ? 0.5 : r.n.kind === 'bell' ? 0.6 : r.n.kind === 'weir' ? (0.2 + 1.5 * (r.n.aeration ?? 0)) * r.n.radius : 0.5 * r.n.radius));
    const refDrops = 32000;
    // (the preset's numbers are for a big fountain: a small one, one weir, gets a share by its flow)
    const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
    live.dropsN = Math.round(q.drops * Math.min(1, Math.max(0.15, sum(dw) / 20)));
    live.mistN = Math.round(q.mist * Math.min(1, Math.max(0.2, sum(mw) / 12)));
    if (live.dropsN > 0) {
      const dm = dropMaterial({ ...fxU, uShutter: { value: 1 / 90 }, ...live.dropU });
      live.dropU.uDropSize.value = DROP_BASE * Math.sqrt(refDrops / q.drops);
      live.drops = dropMesh(spreadInstances(allRows, dw, live.dropsN), dm, sphere, 20);
      live.drops.userData.layer = 'drops';
      this.fxScene.add(live.drops);
      live.fxObjects.push(live.drops);
      if (q.impacts && live.sim) {
        live.impactU = { uBox: { value: box }, uPoolY: { value: wy }, uDt: { value: 1 / 60 }, uImpBoost: { value: 1 / IMPACT_SHARE } };
        live.impacts = impactPoints(live.drops, impactMaterial({ ...this.u, ...live.dropU, ...live.impactU, uTexels: { value: q.sim } }));
      }
    }
    if (live.mistN > 0) {
      const mm = mistMaterial({ ...fxU, ...live.mistU, uMistRes: this.deps.mistRes }, q.softMist || q.mistHalf);
      // (fewer puffs on a lower preset are each denser, not larger: their cost is their area)
      live.mistU.uMistSize.value = 1;
      live.mist = dropMesh(spreadInstances(allRows, mw, live.mistN), mm, sphere, 30);
      live.mist.userData.layer = 'mist';
      this.mistScene.add(live.mist);
      live.fxObjects.push(live.mist);
    }
    live.zoneRows = rows.filter((r) => r.inPool);
    return live;
  }

  /** a frame: the shared uniforms, each fountain's detail and whether it is in view, its pool's landing zones */
  update(camera: THREE.PerspectiveCamera, time: number): void {
    this.u.uTime.value = time % 16384;
    const sun = this.deps.sun;
    const smap = sun.shadow.map?.depthTexture ?? null;
    this.bowlWater.uniforms.uShadow.value = smap;
    for (const r of this.extraWater) (r.material as THREE.ShaderMaterial).uniforms.uShadow.value = smap;
    this.pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.pv);
    this.stats.drops = 0; this.stats.mist = 0;
    this.anyVisible = false;
    for (const r of this.extraWater) if (this.enabled && this.frustum.intersectsSphere(r.geometry.boundingSphere!)) this.anyVisible = true;
    for (const f of this.live) {
      const vis = this.enabled && this.frustum.intersectsSphere(f.sphere);
      if (vis) this.anyVisible = true;
      const L = this.layers as Record<string, boolean>;
      for (const o of f.fxObjects) o.visible = vis && L[o.userData.layer as string] !== false;
      for (const o of f.waterObjects) o.visible = this.enabled && L.pools;
      for (const o of f.objects) o.visible = this.enabled;
      if (f.water) (f.water.material as THREE.ShaderMaterial).uniforms.uShadow.value = smap;
      if (!vis) continue;
      // detail by distance: a prefix of the drops and the mist, the rest drawn larger and denser
      const d = Math.max(1, camera.position.distanceTo(f.sphere.center) - f.sphere.radius * 0.5);
      f.dist = d;
      const near = this.q.lodNear, k = Math.min(1, Math.max(0.06, (near / Math.max(d, near)) ** 2));
      if (f.drops) {
        const n = Math.max(64, Math.round(f.dropsN * k));
        (f.drops.geometry as THREE.InstancedBufferGeometry).instanceCount = n;
        f.dropU.uDropSize.value = DROP_BASE * Math.sqrt(32000 / this.q.drops) * Math.sqrt(f.dropsN / n);
        this.stats.drops += n;
        // (the ripples need only an even sample of the drops: a prefix, each one pushing for the rest)
        if (f.impacts) (f.impacts.geometry as THREE.InstancedBufferGeometry).instanceCount = Math.round(n * IMPACT_SHARE);
      }
      if (f.mist) {
        const n = Math.max(16, Math.round(f.mistN * Math.max(k, 0.15)));
        (f.mist.geometry as THREE.InstancedBufferGeometry).instanceCount = n;
        f.mistU.uGain.value = Math.min(4, f.mistN / n) * Math.min(3, 700 / this.q.mist);
        this.stats.mist += n;
      }
      if (f.sim) this.zones(f, time);
      if (f.film) f.film.u.value = this.reader!.speed(f.film.row, Math.min(64, f.spec.program.length), time);
    }
  }

  /** where the streams and curtains come down in a pool now: a disc or a ring each, beaten by the falling water */
  private zones(f: Live, time: number): void {
    const sim = f.sim!, z = sim.zones, zb = sim.zoneB, rd = this.reader!;
    let n = 0;
    for (const r of f.zoneRows) {
      if (n >= MAX_ZONES) break;
      const s = rd.speed(r.chRow, r.len, time - r.flight * 0.8 - r.phase);
      if (s < 0.03) continue;
      const kind = r.n.kind;
      if (kind === 'laminar') {
        const x = r.pos.x + (r.land.x - r.pos.x) * s * s, zz = r.pos.z + (r.land.z - r.pos.z) * s * s;
        z[n].set(x, zz, 0.09 + 0.05 * s, 0.0016 * s); zb[n].set(0, 0.95, 0, 0); n++;
      } else if (kind === 'foam' || kind === 'spray') {
        // with the drops drawn in (impacts) the column's own plunge only; without them the whole fall
        const imp = !!f.impacts;
        z[n].set(r.pos.x, r.pos.z, imp ? 0.25 + 0.2 * s : r.landR * s + 0.2, (imp ? 0.0012 : 0.0016) * s * (kind === 'foam' ? 1.2 : 0.6));
        zb[n].set(0, imp ? 0.9 : 0.75, 0, 0); n++;
      } else if (kind === 'weir') {
        // a line along the lip, as far out as the sheet carries
        const fx = r.dir.x, fz = r.dir.z, d = r.landR * (0.55 + 0.45 * s);
        z[n].set(r.pos.x + fx * d, r.pos.z + fz * d, 0.1 + 0.25 * (r.n.aeration ?? 0), (0.0006 + 0.0024 * (r.n.aeration ?? 0)) * s);
        zb[n].set(0, 0.88, r.n.radius, Math.atan2(fx, -fz)); n++;
      } else {
        const ring = kind === 'curtain' ? Math.hypot(r.land.x - r.pos.x, r.land.z - r.pos.z) * (0.9 + 0.1 * s) : r.landR * (0.75 + 0.25 * s);
        z[n].set(r.pos.x, r.pos.z, 0.1, 0.0012 * s); zb[n].set(ring, 0.85, 0, 0); n++;
      }
    }
    // where a wall's film of water runs into the pool: a gentle line along its foot
    if (f.film) for (const w of f.spec.walls ?? []) for (const [x0, x1] of w.films ?? []) {
      if (n >= MAX_ZONES) break;
      z[n].set(f.land.cx + (x0 + x1) / 2, f.land.cz + w.z + 0.04, 0.06, 0.00035 * (f.film.u.value as number));
      zb[n].set(0, 0.9, (x1 - x0) / 2, 0); n++;
    }
    // a click's splash: a hard push for a moment
    const fi = this.live.indexOf(f);
    for (const sp of this.splashes) if (sp.f === fi && time < sp.until && n < MAX_ZONES) {
      z[n].set(sp.x, sp.z, 0.22, 0.012); zb[n].set(0, 0.4, 0, 0); n++;
    }
    sim.zoneCount = n;
  }

  /** a splash where a ray (a click) meets a pool's water */
  splash(ray: THREE.Ray, time: number): boolean {
    for (let i = 0; i < this.live.length; i++) {
      const f = this.live[i];
      if (!f.sim) continue;
      this.plane.set(new THREE.Vector3(0, 1, 0), -f.land.waterY);
      if (!ray.intersectPlane(this.plane, this.tmp)) continue;
      if (Math.abs(landY(f.land, this.tmp.x, this.tmp.z) - f.land.waterY) > 1e-3) continue;
      const sp = this.splashes.reduce((a, b) => (a.until < b.until ? a : b));
      sp.f = i; sp.x = this.tmp.x; sp.z = this.tmp.z; sp.until = time + 0.12;
      return true;
    }
    return false;
  }

  /** ACCRA: every program it draws with made in the background, each as it will be drawn: the stone with the city's scene, the water, the jets and
   *  the mist in their own (asked for with the city's they are other programs, which nothing draws), the simulation's on its own quad */
  compile(renderer: THREE.WebGLRenderer, camera: THREE.Camera, city: THREE.Scene): Promise<unknown> {
    const made: Promise<unknown>[] = [renderer.compileAsync(this.world, camera, city)];
    for (const s of [this.waterScene, this.fxScene, this.mistScene]) made.push(renderer.compileAsync(s, camera));
    const f = this.live.find((l) => l.sim && l.water);
    if (f?.impacts) made.push(renderer.compileAsync(f.impacts, this.quadCam));
    if (f) {
      // (a pool's own goes with the pool, and its program with it, made again at every change: one is kept that holds it)
      const m = f.sim!.material;
      this.quad.material = this.simKept ??= new THREE.ShaderMaterial({ vertexShader: m.vertexShader, fragmentShader: m.fragmentShader, depthTest: false, depthWrite: false });
      made.push(renderer.compileAsync(this.quad, this.quadCam));
    }
    return Promise.all(made);
  }

  /** the pools' simulations for this frame (before the frame is drawn): drops into the impact targets, one step.
   *  ACCRA: `first`: one pool's alone, in view or not, shown or not: its programs' first draw */
  simulate(renderer: THREE.WebGLRenderer, dt: number, first = false): void {
    this.stats.sims = 0;
    if (!this.enabled && !first) return;
    const prev = renderer.getRenderTarget();
    renderer.getClearColor(this.clear);
    const alpha = renderer.getClearAlpha();
    renderer.setClearColor(0x000000, 0);
    for (const f of this.live) {
      if (!f.sim || !f.water || !this.layers.sims) continue;
      // (a pool out of view, or far, keeps its last state; past the near range it steps every other frame, its
      // ripples too small there to show the difference)
      if (first) { if (this.stats.sims) break; }
      else if (!this.frustum.intersectsSphere(f.sphere) || f.dist > this.q.lodNear * 3) continue;
      f.simOwed += dt;
      if (f.dist > this.q.lodNear * 1.2 && f.simOwed < 1 / 50) continue;
      const step = Math.min(f.simOwed, 1 / 30);
      f.simOwed = 0;
      if (f.impactU) f.impactU.uDt.value = step;
      renderer.setRenderTarget(f.sim.impacts);
      renderer.clear(true, false, false);
      if (f.impacts) renderer.render(f.impacts, this.quadCam);
      f.sim.step(renderer, this.quad, this.quadCam, step);
      f.simU.value = f.sim.texture;
      this.stats.sims++;
    }
    renderer.setRenderTarget(prev);
    renderer.setClearColor(this.clear, alpha);
  }

  /** the GPU memory it holds (tables, simulations, instance buffers), for the HUD */
  get bytes(): number {
    let b = (this.progTex ? this.progTex.image.width * this.progTex.image.height * 8 : 0) + (this.nozTex ? this.nozTex.image.width * this.nozTex.image.height * 16 : 0);
    for (const f of this.live) b += (f.sim?.bytes ?? 0) + f.dropsN * 8 + f.mistN * 8;
    return b;
  }

  get fountains(): readonly { spec: FountainSpec; sphere: THREE.Sphere }[] { return this.live; }

  /** a water surface of a page's own (a river): the pools' material and light, flowing; drawn with the pools, and
   *  counted as something in view. `behind`: it gives way to a pool where they overlap (a polygon offset) */
  addRiver(geometry: THREE.BufferGeometry, opts: { velocity: THREE.Vector2; foam: number; lip?: THREE.Vector3; look?: WaterLook; behind?: boolean }): THREE.Mesh {
    const m = waterMaterial(this.waterShared(), { sim: false, shadows: this.shadowTaps(), agitate: 0.15, box: new THREE.Vector4(0, 0, 1, 1), look: opts.look, flow: opts });
    if (opts.behind) { m.polygonOffset = true; m.polygonOffsetFactor = 1; m.polygonOffsetUnits = 2; }
    const mesh = new THREE.Mesh(geometry, m);
    mesh.matrixAutoUpdate = false;
    mesh.renderOrder = opts.behind ? 2 : 1;
    geometry.computeBoundingSphere();
    this.waterScene.add(mesh);
    this.extraWater.push(mesh);
    return mesh;
  }

  /** fountain i's underwater uniforms: a page's own ground under a natural pool takes them (patchUnderwater) */
  underwater(i: number): Record<string, THREE.IUniform> | undefined { return this.live[i]?.uw; }

  dispose(): void {
    for (const f of this.live) {
      for (const o of [...f.objects, ...f.waterObjects, ...f.fxObjects]) {
        o.removeFromParent();
        if ((o as THREE.Mesh).geometry) (o as THREE.Mesh).geometry.dispose();
      }
      f.sim?.dispose();
      f.impacts?.geometry.dispose();
    }
    this.live.length = 0;
    this.progTex?.dispose();
    this.nozTex?.dispose();
  }
}

/** a box's faces with uv in metres over `per` (BoxGeometry's faces: +x, -x, +y, -y, +z, -z, four vertices each) */
function boxUvMetres(b: THREE.BoxGeometry, w: number, h: number, d: number, per: number): void {
  const uv = b.getAttribute('uv');
  const size = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) {
    const i = f * 4 + v;
    uv.setXY(i, (uv.getX(i) * size[f][0]) / per, (uv.getY(i) * size[f][1]) / per);
  }
}
