// How far each sound carries, drawn over the city while editing (Kobina, 26 Dec 2026: "visualize audio emitted by
// something ... it existed before as a dome like experience. let's bring it back with a better experience and
// controls"). A dome at the distance a sound falls silent, a smaller one inside it at the distance it is still at full
// volume, and both as rings on the ground; coloured by how loud or by what it is. Switched in Debug, Sound, or by ⇧L.
// The picked sound's rings show whether the domes are on or not, each with a handle to drag it by. Made on a change and
// once a second while on; the editor only, nothing in play. The listener can stand on a spot of its own (Debug, Sound):
// a ball on a pole, dragged along the ground, with a line to each sound that reaches it.
import * as THREE from 'three';
import type { MenuProbe } from '@sculptor/core/contextMenu';
import { useEditor } from '@sculptor/state/store';
import { soundGainAt, soundParamsFrom, soundSourceOrDefault, type SoundParams } from '@sculptor/modules/sound/soundCatalogue';
import type { PressDrag } from '../accra';
import { EDITOR_LINE, FatLine } from '../fatLine';
import { isQuiet, useHear, useSoundView } from '../frame/soundView';
import { host } from '../host';
import { emitters, type Emitter } from './soundEmitters';

const MAX = 48, SEG = 72;
const KIND: Record<string, number> = { Weather: 0x8fb8ff, Water: 0x35c4e8, Wildlife: 0x7ddc6f, Urban: 0xffa24a, Machinery: 0xd58bff };
/** a sound kept quiet (muted, or another heard alone) */
const QUIET = 0x6b6f78;
/** quiet to loud, in four steps */
const LOUDNESS = [0x4aa8ff, 0x3fe0b0, 0xffd21a, 0xff4a2b];

/** Clay's hemisphere, its edge bright and its middle clear, seen from inside too */
function domeMaterial(): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying vec3 vDn, vDw;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
\tvec4 dw = modelMatrix * instanceMatrix * vec4(position, 1.0);
\tvDw = cameraPosition - dw.xyz; vDn = position;`);
    sh.fragmentShader = 'varying vec3 vDn, vDw;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `
\tfloat rim = 1.0 - abs(dot(normalize(vDn), normalize(vDw)));
\tfloat foot = 1.0 - smoothstep(0.0, 0.06, vDn.y);
\tdiffuseColor.a = 0.05 + 0.34 * rim * rim * rim + 0.22 * foot;
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'sound-dome';
  return m;
}

let group: THREE.Group | null = null, outer: THREE.InstancedMesh, inner: THREE.InstancedMesh, rings: FatLine[], picked: FatLine[], grips: THREE.Mesh[];
/** the listener's ball, and the lines from it: its pole, and to each sound it hears */
let earBall: THREE.Mesh, earLines: FatLine;
/** the picked sound's handles, where they stand */
let held: { id: string; x: number; z: number; r: number[] } | null = null;

function build(): THREE.Group {
  group = new THREE.Group();
  group.name = 'editor_sound_domes';
  const geo = new THREE.SphereGeometry(1, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2), mat = domeMaterial();
  const mesh = () => {
    const m = new THREE.InstancedMesh(geo, mat, MAX);
    m.setColorAt(0, RAMP[0]);
    m.count = 0; m.frustumCulled = false; m.renderOrder = 58; m.raycast = () => {};
    group!.add(m);
    return m;
  };
  outer = mesh(); inner = mesh();
  // (a ring line has one colour, so the rings are grouped by the colour's step)
  rings = RAMP.map((c, i) => new FatLine(MAX * SEG, c.getHex(), 2.5, `editor_sound_rings${i}`));
  picked = [new FatLine(SEG, EDITOR_LINE.core, 2.5, 'editor_sound_core'), new FatLine(SEG, EDITOR_LINE.reach, 3, 'editor_sound_reach')];
  for (const r of [...rings, ...picked]) group.add(r.group);
  const ball = new THREE.SphereGeometry(1, 16, 10);
  grips = [EDITOR_LINE.core, EDITOR_LINE.reach].map((c) => {
    const m = new THREE.Mesh(ball, new THREE.MeshBasicMaterial({ color: c, depthTest: false, transparent: true, toneMapped: false }));
    m.renderOrder = 1003; m.raycast = () => {}; m.visible = false;
    // (about seven pixels at any distance)
    m.onBeforeRender = (_r, _s, cam) => { const k = Math.max(0.3, cam.position.distanceTo(m.position) * 0.009); if (Math.abs(m.scale.x - k) > k * 0.02) m.scale.setScalar(k); };
    group!.add(m);
    return m;
  });
  earLines = new FatLine(MAX + 1, EAR, 2, 'editor_sound_ear');
  group.add(earLines.group);
  earBall = new THREE.Mesh(ball, new THREE.MeshBasicMaterial({ color: EAR, depthTest: false, transparent: true, toneMapped: false }));
  earBall.renderOrder = 1004; earBall.raycast = () => {}; earBall.visible = false;
  // (about eleven pixels at any distance)
  earBall.onBeforeRender = (_r, _s, cam) => { const k = Math.max(0.3, cam.position.distanceTo(earBall.position) * 0.014); if (Math.abs(earBall.scale.x - k) > k * 0.02) earBall.scale.setScalar(k); };
  group.add(earBall);
  host().scene.add(group);
  return group;
}
const RAMP = [...LOUDNESS, ...Object.values(KIND), QUIET].map((c) => new THREE.Color(c));
const KINDS = Object.keys(KIND);
const step = (id: string, p: SoundParams): number => {
  if (isQuiet(id)) return RAMP.length - 1;
  if (useSoundView.getState().colour === 'kind') return 4 + Math.max(0, KINDS.indexOf(soundSourceOrDefault(p.sourceId).category));
  return Math.min(3, Math.round(Math.sqrt(Math.max(0, p.volume)) * 3));
};

const heightAt = (x: number, z: number) => host().terrain.heightAt(x, -z);
function circle(out: Float32Array, at: number, x: number, z: number, r: number): void {
  let px = x + r, pz = z, py = heightAt(px, pz) + 1.2;
  for (let i = 0; i < SEG; i++) {
    const a = ((i + 1) / SEG) * Math.PI * 2, qx = x + Math.cos(a) * r, qz = z + Math.sin(a) * r, qy = heightAt(qx, qz) + 1.2, o = (at + i) * 6;
    out[o] = px; out[o + 1] = py; out[o + 2] = pz; out[o + 3] = qx; out[o + 4] = qy; out[o + 5] = qz;
    px = qx; py = qy; pz = qz;
  }
}
/** the listener's own colour, and how high its ears are over the ground (m) */
const EAR = 0xffffff, HEAD = 1.7;
/** where it is heard from: the spot chosen, or the camera */
const EARS = new THREE.Vector3();
const ears = (): THREE.Vector3 => { const e = useHear.getState().ear; return e ? EARS.set(e.x, heightAt(e.x, e.z) + HEAD, e.z) : host().camera.position; };
const dist = (e: Emitter, c: THREE.Vector3): number => Math.hypot(e.x - c.x, e.y - c.y, e.z - c.z);

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3();
/** everything drawn again from the sounds as they are */
export function refreshDomes(): void {
  const s = useEditor.getState(), v = useSoundView.getState();
  const sel = s.selectedIds.length === 1 ? s.selectedIds[0] : null;
  const all = s.editing ? emitters() : [], one = all.find((e) => e.id === sel && e.entity) ?? null;
  const ear = useHear.getState().ear;
  if (!group && !one && !v.on && !ear) return;
  const g = group ?? build();
  g.visible = s.editing;
  if (!s.editing) { held = null; return; }
  const cam = host().camera.position;
  let list = !v.on ? [] : v.which === 'picked' ? (one ? [one] : []) : v.which === 'heard' ? all.filter((e) => reaches(e, ears())) : all;
  if (list.length > MAX) list = [...list].sort((a, b) => dist(a, cam) - dist(b, cam)).slice(0, MAX);
  drawEar(!!ear, all);
  const n = rings.map(() => 0);
  outer.count = inner.count = 0;
  for (const e of list) {
    const k = step(e.id, e.params), c = RAMP[k], y = heightAt(e.x, e.z);
    if (v.shape === 'domes') for (const [m, r] of [[outer, e.params.outerRadius], [inner, e.params.innerRadius]] as const) {
      if (!(r > 0.5)) continue;
      M.compose(P.set(e.x, y, e.z), Q, S.setScalar(r));
      m.setMatrixAt(m.count, M); m.setColorAt(m.count, c); m.count++;
    }
    if (e !== one) for (const r of v.shape === 'domes' ? [e.params.outerRadius] : [e.params.outerRadius, e.params.innerRadius]) {
      if (!(r > 0.5) || (n[k] + 1) * SEG > MAX * SEG) continue;
      circle(rings[k].points, n[k]++ * SEG, e.x, e.z, r);
    }
  }
  for (const m of [outer, inner]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.visible = m.count > 0; }
  rings.forEach((l, i) => { l.segments(l.points, n[i] * SEG); l.visible = n[i] > 0; });
  held = one ? { id: one.id, x: one.x, z: one.z, r: [one.params.innerRadius, one.params.outerRadius] } : null;
  picked.forEach((l, i) => {
    const r = held?.r[i] ?? 0, on = r > 0.05;
    if (on) { circle(l.points, 0, held!.x, held!.z, r); l.segments(l.points, SEG); }
    l.visible = on;
    grips[i].visible = on;
    if (on) grips[i].position.set(held!.x + r, heightAt(held!.x + r, held!.z) + 1.2, held!.z);
  });
}

/** whether a sound is heard from there, quiet or not */
const reaches = (e: Emitter, at: THREE.Vector3): boolean => soundGainAt(dist(e, at), e.params) > 0.003;
function drawEar(on: boolean, all: readonly Emitter[]): void {
  earBall.visible = on;
  let n = 0;
  if (on) {
    const p = ears(), b = earLines.points, line = (x: number, y: number, z: number) => { if (n > MAX) return; const o = n++ * 6; b[o] = p.x; b[o + 1] = p.y; b[o + 2] = p.z; b[o + 3] = x; b[o + 4] = y; b[o + 5] = z; };
    earBall.position.copy(p);
    line(p.x, p.y - HEAD, p.z);
    for (const e of all) if (!isQuiet(e.id) && reaches(e, p)) line(e.x, e.y, e.z);
    earLines.segments(b, n);
  }
  earLines.visible = on;
}

/** a press on the listener: it is carried along the ground */
function earPress(probe: MenuProbe): PressDrag | null {
  if (!earBall.visible) return null;
  const cam = host().camera.position, at = earBall.position;
  if (probe.ray.distanceToPoint(at) / Math.max(1, cam.distanceTo(at)) > 0.02) return null;
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -at.y), hit = new THREE.Vector3();
  return {
    move(ray) {
      if (!ray.intersectPlane(plane, hit) || hit.distanceTo(cam) > 6000) return;
      plane.constant = -(heightAt(hit.x, hit.z) + HEAD);
      useHear.getState().stand({ x: hit.x, z: hit.z });
    },
    end() { /* it stands where it was let go */ },
  };
}

/** a press on the picked sound's handle: its reach, or the reach of its full volume, dragged along the ground */
export function domePress(probe: MenuProbe): PressDrag | null {
  if (!group?.visible) return null;
  const ear = earPress(probe);
  if (ear) return ear;
  if (!held) return null;
  const cam = host().camera.position;
  let best = -1, bd = Infinity;
  grips.forEach((g, i) => {
    if (!g.visible) return;
    const d = probe.ray.distanceToPoint(g.position) / Math.max(1, cam.distanceTo(g.position));
    if (d < 0.016 && d < bd) { bd = d; best = i; }
  });
  if (best < 0) return null;
  const { id, x, z } = held, plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -grips[best].position.y), hit = new THREE.Vector3();
  let begun = false;
  return {
    move(ray) {
      if (!ray.intersectPlane(plane, hit)) return;
      const s = useEditor.getState(), e = s.entities[id];
      if (!e) return;
      if (!begun) { begun = true; s.pushHistory(best ? 'Sound\'s reach' : 'Full volume within'); }
      const p = soundParamsFrom(e.data), r = Math.round(Math.hypot(hit.x - x, hit.z - z));
      const data = best ? { ...e.data, outerRadius: Math.max(1, r), innerRadius: Math.min(p.innerRadius, Math.max(0, r - 1)) }
        : { ...e.data, innerRadius: Math.max(0, r), outerRadius: Math.max(p.outerRadius, r + 1) };
      useEditor.getState().updateEntity(id, { data });
      refreshDomes();
    },
    end() { /* each step is written as it goes */ },
  };
}

export interface Heard { id: string; name: string; entity: boolean; distance: number; level: number; quiet: boolean }
/** what of the placed sounds reaches the listener, loudest first (the hours they keep are left out: this is their reach) */
export function heardHere(): Heard[] {
  const cam = ears(), out: Heard[] = [];
  for (const e of emitters()) {
    const distance = dist(e, cam), level = soundGainAt(distance, e.params);
    if (level > 0.003) out.push({ id: e.id, name: e.name, entity: e.entity, distance, level, quiet: isQuiet(e.id) });
  }
  return out.sort((a, b) => b.level - a.level);
}

let timer = 0;
/** the game's own sound told what the editor hears, and from where; all let go with the editor shut */
function listen(): void {
  const a = host().ambience, s = useHear.getState(), on = useEditor.getState().editing;
  if (a) {
    a.ear = on && s.ear ? { x: s.ear.x, y: heightAt(s.ear.x, s.ear.z) + HEAD, z: s.ear.z } : null;
    a.quiet = on && (s.mute.length || s.solo.length) ? isQuiet : null;
  }
  refreshDomes();
}
useHear.subscribe(listen);
/** drawn again at each change of the switches; while on, once a second for the camera (the nearest are shown) */
function follow(): void {
  clearInterval(timer);
  timer = 0;
  if (useSoundView.getState().on && useEditor.getState().editing) timer = window.setInterval(refreshDomes, 1000);
  refreshDomes();
}
useSoundView.subscribe(follow);
let was = false;
useEditor.subscribe((s) => { if (s.editing !== was) { was = s.editing; listen(); follow(); } });
