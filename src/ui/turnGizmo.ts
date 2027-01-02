// The turn rings of every editor's gizmo (Kobina, 1 Jan 2027: "there is a problem with this rotation gizmo ... change it to a proper one").
// three's own are half a circle with nothing to take hold of, and turn by how far the mouse went, not by where it is. Here:
// - a ring is whole: its near half bright, its far half faint; one that stands alone has an arrow to take hold of, on the side nearest the eye;
// - the thing turns with the pointer, as far round as the pointer goes round (three's own way only where a ring is seen from its edge);
// - while it turns, the ring is marked every 15 degrees, the turn so far is filled in, and its degrees are written beside it;
// - Shift turns in steps of 15 degrees.
import * as THREE from 'three';
import { feelSnap } from '../platform/haptics';
import type { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';

/** X, Y, Z, and the one under the pointer or in hand */
const COLOURS = ['#ff5d5d', '#6fdc8c', '#5aa9ff', '#ffd166'] as const;
const R = 0.5, TUBE = 0.011, STEP = Math.PI / 12;
/** the sine of how flat a ring may be seen and still be turned by where the pointer is on it */
const FLAT = 0.17;
const UNIT = { X: new THREE.Vector3(1, 0, 0), Y: new THREE.Vector3(0, 1, 0), Z: new THREE.Vector3(0, 0, 1) };
/** which way three turns to the eye, of each ring's own frame */
const FRONT = { X: UNIT.Z, Y: UNIT.Z, Z: UNIT.X };
type Axis = keyof typeof UNIT;
const AXES: Axis[] = ['X', 'Y', 'Z'], isAxis = (a: unknown): a is Axis => a === 'X' || a === 'Y' || a === 'Z';
/** part of a ring about Y, its middle at +Z */
const arc = (of: number, tube: number): THREE.BufferGeometry => new THREE.TorusGeometry(R, tube, 8, Math.ceil(96 * of), of * 2 * Math.PI).rotateX(Math.PI / 2).rotateY(of * Math.PI - Math.PI / 2);
/** the arrow's two heads, lying along the ring either side of its middle */
const head = (way: 1 | -1): THREE.BufferGeometry => new THREE.ConeGeometry(0.042, 0.1, 16).rotateZ(-way * Math.PI / 2).translate(0, 0, R).rotateY(way * 0.3);

interface Inside { gizmo: Record<'rotate', THREE.Object3D>; helper: Record<'rotate', THREE.Object3D>; picker: Record<'rotate', THREE.Object3D>; updateMatrixWorld(force?: boolean): void; add(o: THREE.Object3D): void; worldPosition: THREE.Vector3 }
type Pointer = { x: number; y: number; button: number; shift?: boolean };

export function properTurn(tc: TransformControls): void {
  const own = tc as unknown as { _gizmo: Inside; _getPointer: (e: PointerEvent) => Pointer; worldQuaternion: THREE.Quaternion; worldPosition: THREE.Vector3; rotationAngle: number; eye: THREE.Vector3 }, g = own._gizmo;
  tc.setColors(...COLOURS);
  const mat = (c: string, opacity: number): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ color: c, opacity, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide });
  const rings = g.gizmo.rotate, grips: THREE.Mesh[] = [];
  for (const h of [...rings.children] as THREE.Mesh[]) {
    if (!isAxis(h.name)) { h.material = h.name === 'E' ? mat('#e8e8ea', 0.35) : mat('#e8e8ea', 0.12); continue; }
    const k = AXES.indexOf(h.name), a = UNIT[h.name], f = FRONT[h.name], to = new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(a, f), a, f);
    const add = (geo: THREE.BufferGeometry, m: THREE.Material, n: number): THREE.Mesh => { const o = new THREE.Mesh(geo.applyMatrix4(to), m); o.name = h.name; o.renderOrder = n; rings.add(o); return o; };
    h.geometry.dispose(); h.geometry = arc(0.5, TUBE).applyMatrix4(to); h.material = mat(COLOURS[k], 1);
    add(arc(1, TUBE * 0.8), mat(COLOURS[k], 0.3), 1e6);
    for (const geo of [arc(0.095, TUBE * 1.9), head(1), head(-1)]) grips.push(add(geo, h.material, 1e7));
  }
  // (three's line along the axis, from one end of the world to the other)
  g.helper.rotate.clear();
  // (a ring is taken by the ring, not by a hand's breadth of air round it)
  for (const h of g.picker.rotate.children as THREE.Mesh[]) if (isAxis(h.name)) { const a = UNIT[h.name], f = FRONT[h.name]; h.geometry.dispose(); h.geometry = new THREE.TorusGeometry(R, 0.065, 6, 48).rotateX(Math.PI / 2).applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(a, f), a, f)); }

  // ---- what shows while it turns: in the ring's plane, x where it was taken hold of
  const dial = new THREE.Group(), N = 96, fill = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array((N + 2) * 3), 3));
  fill.setIndex(Array.from({ length: N }, (_, i) => [0, i + 1, i + 2]).flat());
  fill.boundingSphere = new THREE.Sphere(new THREE.Vector3(), R);
  const sector = new THREE.Mesh(fill, mat(COLOURS[3], 0.22)), line = (): THREE.Mesh => new THREE.Mesh(new THREE.BoxGeometry(R, 0.006, 0.006).translate(R / 2, 0, 0), mat(COLOURS[3], 0.9)), from = line(), now = line();
  const ticks = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.008, 0.008), mat(COLOURS[3], 1), 24), m = new THREE.Matrix4();
  for (let i = 0; i < 24; i++) { const l = i % 3 ? 0.035 : 0.065; ticks.setMatrixAt(i, m.makeRotationZ(i * STEP).multiply(new THREE.Matrix4().makeTranslation(R - 0.03 - l / 2, 0, 0)).scale(new THREE.Vector3(l, 1, 1))); }
  const paper = document.createElement('canvas'); paper.width = 256; paper.height = 96;
  const ink = new THREE.CanvasTexture(paper); ink.colorSpace = THREE.SRGBColorSpace;
  const word = new THREE.Sprite(new THREE.SpriteMaterial({ map: ink, depthTest: false, depthWrite: false, fog: false, toneMapped: false })); word.scale.set(0.4, 0.15, 1);
  dial.add(sector, ticks, from, now, word); dial.visible = false;
  for (const o of dial.children) { o.renderOrder = 1e8; }
  word.renderOrder = 1e9; g.add(dial);
  let wrote = '';
  const write = (t: string): void => {
    if (t === wrote) return; wrote = t;
    const c = paper.getContext('2d')!; c.clearRect(0, 0, 256, 96); c.fillStyle = 'rgba(27,27,28,.94)'; c.beginPath(); c.roundRect(4, 4, 248, 88, 26); c.fill();
    c.fillStyle = '#f2f2f3'; c.font = "600 52px 'Inter', system-ui, sans-serif"; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, 128, 51); ink.needsUpdate = true;
  };

  // ---- the turning
  const notch = feelSnap();
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(), at = new THREE.Vector3(), q = new THREE.Quaternion();
  let held: { axis: THREE.Vector3; x: THREE.Vector3; y: THREE.Vector3; c: THREE.Vector3; q0: THREE.Quaternion; up: THREE.Quaternion; last: number; sum: number; by: boolean } | null = null, turned = 0;
  /** where round the ring the pointer is */
  const round = (p: Pointer): number | null => {
    if (!held) return null;
    ray.setFromCamera(new THREE.Vector2(p.x, p.y), tc.camera);
    if (!ray.ray.intersectPlane(plane, at)) return null;
    at.sub(held.c);
    return Math.atan2(at.dot(held.y), at.dot(held.x));
  };
  const get = own._getPointer;
  own._getPointer = (e) => { const p = get(e); return p && { ...p, shift: e.shiftKey }; };
  const down = tc.pointerDown.bind(tc), move = tc.pointerMove.bind(tc), up = tc.pointerUp.bind(tc);
  tc.pointerDown = (p) => {
    down(p); held = null; turned = 0; notch(0);
    if (!p || !tc.dragging || tc.mode !== 'rotate' || !isAxis(tc.axis) || !tc.object) return;
    const axis = UNIT[tc.axis].clone(); if (tc.space === 'local') axis.applyQuaternion(own.worldQuaternion);
    const c = own.worldPosition.clone(), up = new THREE.Quaternion(); tc.object.parent?.getWorldQuaternion(up);
    plane.setFromNormalAndCoplanarPoint(axis, c);
    // (x and y to begin with any way in the plane, then x where it was taken hold of)
    const x = new THREE.Vector3(Math.abs(axis.x) < 0.9 ? 1 : 0, Math.abs(axis.x) < 0.9 ? 0 : 1, 0).projectOnPlane(axis).normalize();
    held = { axis, x, y: new THREE.Vector3().crossVectors(axis, x), c, q0: tc.object.quaternion.clone(), up, last: 0, sum: 0, by: Math.abs(own.eye.dot(axis)) > FLAT };
    const a = held.by ? round(p as Pointer) : null;
    if (a === null) { held.by = false; held.x.copy(own.eye).projectOnPlane(axis).normalize(); } else held.x.multiplyScalar(Math.cos(a)).addScaledVector(held.y, Math.sin(a));
    held.y.crossVectors(axis, held.x);
  };
  tc.pointerMove = (p) => {
    const o = tc.object, h = held;
    if (!h || !p || !o || !tc.dragging) { move(p); return; }
    const snap = (p as Pointer).shift ? STEP : tc.rotationSnap;
    if (!h.by) { const was = tc.rotationSnap; tc.rotationSnap = snap; move(p); tc.rotationSnap = was; turned = own.rotationAngle; notch(snap ? Math.round(turned / snap) : null); return; }
    if (p.button !== -1) return;
    const a = round(p as Pointer); if (a === null) return;
    // (on past half way round, and round again)
    h.sum += Math.atan2(Math.sin(a - h.last), Math.cos(a - h.last)); h.last = a;
    turned = snap ? Math.round(h.sum / snap) * snap : h.sum;
    notch(snap ? Math.round(h.sum / snap) : null);
    o.quaternion.copy(h.up).invert().multiply(q.setFromAxisAngle(h.axis, turned)).multiply(h.up).multiply(h.q0).normalize();
    o.updateMatrixWorld();
    tc.dispatchEvent({ type: 'change' }); tc.dispatchEvent({ type: 'objectChange' });
  };
  tc.pointerUp = (p) => { held = null; up(p); };

  const draw = g.updateMatrixWorld.bind(g);
  g.updateMatrixWorld = (force) => {
    const h = tc.dragging ? held : null;
    dial.visible = !!h;
    if (h) {
      dial.position.copy(own.worldPosition); dial.quaternion.setFromRotationMatrix(m.makeBasis(h.x, h.y, h.axis)); dial.scale.copy(rings.children[0].scale);
      const pos = fill.getAttribute('position') as THREE.BufferAttribute, to = Math.max(-2 * Math.PI, Math.min(2 * Math.PI, turned));
      for (let i = 0; i <= N; i++) pos.setXYZ(i + 1, R * Math.cos(to * i / N), R * Math.sin(to * i / N), 0);
      pos.needsUpdate = true; now.rotation.z = turned; word.position.set(Math.cos(turned) * (R + 0.3), Math.sin(turned) * (R + 0.3), 0);
      const d = Math.round(turned * 1800 / Math.PI) / 10; write(`${d > 0 ? '+' : ''}${Number.isInteger(d) ? d : d.toFixed(1)}\u00b0`.replace('-', '\u2212'));
    }
    draw(force);
    const alone = Number(tc.showX) + Number(tc.showY) + Number(tc.showZ) === 1;
    for (const o of grips) o.visible = o.visible && alone && !h;
  };
  const end = tc.dispose.bind(tc);
  tc.dispose = () => { end(); ink.dispose(); ticks.dispose(); };
}
