// What every playground shares: a plain stage (a flat grey floor with a metre grid, a sky colour, a sun with shadows),
// an orbit camera, the physics worker and its dummies, the panel down the right, the clock along the bottom (run,
// hold, slow motion, a step at a time, reset) and the hand tools along the top: grab and drag, push, shoot, explode,
// drop.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { PhysicsClient } from '../src/client';
import { Dummies } from '../src/dummies';
import { Panel } from '../src/ui/panel';
import { EV, EV_REC, H, MAT, P, prim } from '../src/protocol';
import './stage.css';

export type Tool = 'grab' | 'push' | 'shoot' | 'explode' | 'drop';

/** how far behind the world's newest step the page draws (s): two of its 1/120 s steps, more than the worker's timer
 *  let a step arrive late in the checks, so there was always a snapshot either side (tools/judder.mjs) */
const DRAW_LAG = 2 / 120;

export interface Stage {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  client: PhysicsClient;
  dummies: Dummies;
  panel: Panel;
  /** the ground item (not drawn: the stage draws its own floor) */
  ground: number;
  tool: Tool;
  /** how hard the push, shot and explosion are */
  power: { push: number; shot: number; shotMass: number; blast: number; blastRadius: number; drop: string };
  /** rebuilds the scene (the page's own) */
  reset: () => Promise<void>;
  setReset(fn: () => Promise<void>): void;
  /** called every frame after drawing */
  onFrame(fn: (dt: number) => void): void;
  /** the camera looking at `target` from `from` */
  look(from: [number, number, number], target: [number, number, number]): void;
  /** the camera and what it looks at moved along the ground by (dx, dz): following something that moves */
  pan(dx: number, dz: number): void;
  clearWorld(groundMaterial?: number): Promise<void>;
  say(text: string): void;
}

export async function createStage(title: string, sub: string): Promise<Stage> {
  const canvas = document.createElement('canvas');
  canvas.className = 'pp-view';
  document.body.append(canvas);
  const note = document.createElement('div');
  note.className = 'pp-note-float';
  document.body.append(note);
  const say = (t: string) => { note.textContent = t; note.style.display = t ? '' : 'none'; };
  say('Starting the physics...');

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const sky = new THREE.Color(0xdfe5eb);
  scene.background = sky;
  scene.fog = new THREE.Fog(sky, 120, 420);
  const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 1500);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.12;
  controls.maxPolarAngle = Math.PI * 0.497;

  scene.add(new THREE.HemisphereLight(0xf2f6ff, 0x8a8c90, 1.25));
  const sun = new THREE.DirectionalLight(0xfff4e6, 2.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 200 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);
  const sunDir = new THREE.Vector3(-0.45, 0.85, 0.35).normalize();

  // the floor: flat grey, a metre grid and a ten-metre one
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(800, 800), new THREE.MeshStandardMaterial({ color: 0xc9cdd2, roughness: 0.95 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const fine = new THREE.GridHelper(200, 200, 0xaeb3b9, 0xb9bdc3);
  (fine.material as THREE.Material).transparent = true;
  (fine.material as THREE.Material).opacity = 0.55;
  fine.position.y = 0.002;
  const coarse = new THREE.GridHelper(400, 40, 0x8d939a, 0x8d939a);
  coarse.position.y = 0.003;
  scene.add(fine, coarse);

  const client = new PhysicsClient(8192);
  const dummies = new Dummies(8192);
  scene.add(dummies.group);
  const panel = new Panel(document.body, title, sub);

  await client.ready;
  client.onItems(({ added, removed }) => {
    for (const r of removed) dummies.remove(r);
    for (const a of added) dummies.add(a);
  });

  const stage: Stage = {
    renderer, scene, camera, controls, client, dummies, panel, ground: -1, tool: 'grab',
    power: { push: 60, shot: 40, shotMass: 2, blast: 900, blastRadius: 6, drop: 'box' },
    reset: async () => {},
    setReset(fn) { this.reset = fn; },
    onFrame(fn) { frameFns.push(fn); },
    look(from, target) {
      camera.position.set(...from);
      controls.target.set(...target);
      controls.update();
    },
    pan(dx, dz) {
      camera.position.x += dx;
      camera.position.z += dz;
      controls.target.x += dx;
      controls.target.z += dz;
    },
    async clearWorld(groundMaterial = MAT.concrete) {
      dummies.skip.delete(stage.ground);
      stage.ground = await client.clear(400, groundMaterial);
      dummies.skip.add(stage.ground);
    },
    say,
  };
  const frameFns: ((dt: number) => void)[] = [];

  // ---- the clock bar
  const bar = document.createElement('div');
  bar.className = 'pp-bar';
  const btn = (label: string, title: string, on: () => void) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.title = title;
    b.onclick = on;
    bar.append(b);
    return b;
  };
  const play = btn('Hold', 'Hold or run the clock (Space)', () => setPaused(!client.paused));
  btn('Step', 'One step of 1/120 s (.)', () => { setPaused(true); client.step(1); });
  const speeds = [1, 0.5, 0.25, 0.1, 0.05];
  const speed = document.createElement('select');
  speed.title = 'Slow motion';
  for (const s of speeds) {
    const o = document.createElement('option');
    o.value = String(s);
    o.textContent = s === 1 ? 'Real time' : `x ${s}`;
    speed.append(o);
  }
  speed.onchange = () => client.setClock(Number(speed.value), client.paused);
  bar.append(speed);
  btn('Reset', 'Build the scene again (R)', () => void stage.reset());
  const stats = document.createElement('span');
  stats.className = 'pp-stats';
  bar.append(stats);
  document.body.append(bar);
  const setPaused = (p: boolean) => {
    client.setClock(Number(speed.value), p);
    play.textContent = p ? 'Run' : 'Hold';
  };

  // ---- the tools
  const tools = document.createElement('div');
  tools.className = 'pp-tools';
  const toolNames: [Tool, string, string][] = [
    ['grab', 'Grab', 'Drag a body about (G)'],
    ['push', 'Push', 'Click to push what is under the pointer, along the view (P)'],
    ['shoot', 'Shoot', 'Click to fire a ball from the camera at the pointer (F)'],
    ['explode', 'Explode', 'Click to set off an explosion there (E)'],
    ['drop', 'Drop', 'Click to drop a box, ball or capsule there (D)'],
  ];
  const toolButtons = new Map<Tool, HTMLButtonElement>();
  const setTool = (t: Tool) => {
    stage.tool = t;
    for (const [k, b] of toolButtons) b.classList.toggle('pp-on', k === t);
  };
  for (const [t, label, title] of toolNames) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.title = title;
    b.onclick = () => setTool(t);
    tools.append(b);
    toolButtons.set(t, b);
  }
  document.body.append(tools);
  setTool('grab');

  addEventListener('keydown', (e) => {
    if ((e.target as HTMLElement).closest('input, select, textarea')) return;
    const k = e.key.toLowerCase();
    if (k === ' ') { setPaused(!client.paused); e.preventDefault(); }
    else if (k === '.') { setPaused(true); client.step(1); }
    else if (k === 'r') void stage.reset();
    else if (k === 'g') setTool('grab');
    else if (k === 'p') setTool('push');
    else if (k === 'f') setTool('shoot');
    else if (k === 'e') setTool('explode');
    else if (k === 'd') setTool('drop');
  });

  // ---- pointer: the tools act where the pointer is
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const rayAt = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    return ray.ray;
  };
  let grabbing = false, grabDist = 0, downAt = 0, downX = 0, downY = 0;
  canvas.addEventListener('pointerdown', async (e) => {
    if (e.button !== 0) return;
    downAt = performance.now();
    downX = e.clientX;
    downY = e.clientY;
    if (stage.tool !== 'grab') return;
    const r = rayAt(e);
    const hit = await client.pick(r.origin.toArray(), r.direction.toArray());
    if (!hit || hit.item < 0 || hit.item === stage.ground) return;
    if (await client.grab(hit.item, hit.point, 8)) {
      grabbing = true;
      grabDist = r.origin.distanceTo(new THREE.Vector3(...hit.point));
      controls.enabled = false;
      canvas.setPointerCapture(e.pointerId);
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!grabbing) return;
    const r = rayAt(e);
    const p = r.origin.clone().addScaledVector(r.direction, grabDist);
    p.y = Math.max(p.y, 0.05);
    client.grabMove(p.toArray());
  });
  canvas.addEventListener('pointerup', async (e) => {
    if (grabbing) {
      grabbing = false;
      controls.enabled = true;
      client.release();
      return;
    }
    // (a click, not a drag of the camera)
    if (e.button !== 0 || performance.now() - downAt > 350 || Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
    const r = rayAt(e);
    const from = r.origin.toArray() as [number, number, number], dir = r.direction.toArray() as [number, number, number];
    if (stage.tool === 'shoot') {
      const v = r.direction.clone().multiplyScalar(stage.power.shot);
      const start = r.origin.clone().addScaledVector(r.direction, 1.2);
      const rad = Math.cbrt((stage.power.shotMass / 7850) * 3 / (4 * Math.PI));
      await client.spawn({ prims: [prim(P.sphere, [Math.max(0.03, rad)])], material: MAT.steel, mass: stage.power.shotMass, ccd: true, pos: start.toArray() as [number, number, number], vel: v.toArray() as [number, number, number] });
      return;
    }
    const hit = await client.pick(from, dir);
    if (!hit) return;
    if (stage.tool === 'push' && hit.item >= 0 && hit.item !== stage.ground) {
      client.impulse(hit.item, r.direction.clone().multiplyScalar(stage.power.push).toArray() as [number, number, number], hit.point);
    } else if (stage.tool === 'explode') {
      await client.explode(hit.point, stage.power.blastRadius, stage.power.blast);
      flash(new THREE.Vector3(...hit.point), stage.power.blastRadius);
    } else if (stage.tool === 'drop') {
      const at: [number, number, number] = [hit.point[0], hit.point[1] + 3, hit.point[2]];
      const d = stage.power.drop;
      const shape = d === 'ball' ? prim(P.sphere, [0.25]) : d === 'capsule' ? prim(P.capsule, [0.3, 0.2]) : prim(P.box, [0.25, 0.25, 0.25]);
      await client.spawn({ prims: [shape], material: d === 'ball' ? MAT.rubber : MAT.wood, pos: at, angvel: [Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5] });
    }
  });

  // an explosion's flash: a sphere that grows and fades
  const flashes: { m: THREE.Mesh; t: number; r: number }[] = [];
  const flash = (at: THREE.Vector3, r: number) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.5, depthWrite: false }));
    m.position.copy(at);
    scene.add(m);
    flashes.push({ m, t: 0, r });
  };

  // impacts briefly ring the stats line (how many a second)
  let impacts = 0, impactRate = 0;
  client.onEvents((d) => {
    for (let i = 0; i < d.length; i += EV_REC) if (d[i] === EV.impact) impacts++;
  });

  const resize = () => {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  addEventListener('resize', resize);
  resize();

  // the drawing clock: the world's time two steps behind its newest snapshot, run on the frames' own time (at the
  // clock's scale) and eased towards that lag; held, it shows the newest. The worker's steps arrive unevenly (a 4 ms
  // timer, sometimes two steps a tick), and drawn by when each arrived, bodies hopped: a walker moved 60 % further than
  // its mean in one frame in twenty, and shook up to 14 mm against a camera following it.
  let drawT = -1;
  let last = performance.now(), fps = 60, lastRate = last;
  renderer.setAnimationLoop(() => {
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    fps += (1 / Math.max(dt, 1e-3) - fps) * 0.05;
    client.poll(now);
    const newest = client.cur[H.time], want = newest - (client.paused ? 0 : DRAW_LAG);
    if (drawT < 0 || Math.abs(want - drawT) > 0.1) drawT = want;
    else {
      // (on first, then eased: eased first, against the last frame's time, the lag was eaten whole at 60 frames a second)
      if (!client.paused) drawT += dt * client.scale;
      drawT = Math.min(newest, drawT + (want - drawT) * Math.min(1, dt * (client.paused ? 12 : 3)));
    }
    client.between(drawT);
    dummies.update(client.a, client.b, client.k);
    controls.update();
    sun.target.position.copy(controls.target);
    sun.position.copy(controls.target).addScaledVector(sunDir, 80);
    for (let i = flashes.length - 1; i >= 0; i--) {
      const f = flashes[i];
      f.t += dt;
      const k = f.t / 0.35;
      f.m.scale.setScalar(f.r * Math.min(1, k * 1.5));
      (f.m.material as THREE.MeshBasicMaterial).opacity = 0.5 * (1 - k);
      if (k >= 1) { scene.remove(f.m); f.m.geometry.dispose(); (f.m.material as THREE.Material).dispose(); flashes.splice(i, 1); }
    }
    for (const fn of frameFns) fn(dt);
    renderer.render(scene, camera);
    if (now - lastRate > 500) {
      impactRate = impacts / ((now - lastRate) / 1000);
      impacts = 0;
      lastRate = now;
      const s = client.stats;
      stats.textContent = `${fps.toFixed(0)} fps   step ${(s.stepMs * 1000).toFixed(0)} us wall   ${dummies.count()} bodies   ${impactRate.toFixed(0)} hits/s   t ${s.time.toFixed(1)} s`;
    }
  });

  say('');
  return stage;
}
