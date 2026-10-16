// The view gizmo (Kobina, 16 Oct 2026): the world's axes as the camera sees them, X red, Y green, Z blue (Clay's
// colours: drei's GizmoViewport in flight-sim's viewport, which this is not: the game draws with its own renderer, so
// here it is an SVG over the canvas), in the view's bottom right corner. A drag on it turns the view about the ground
// in the middle of the view, as the Orbit tool's drag does; a click on an axis looks along it: +Y straight down with
// north up, ±X and ±Z from that side at the tilt the view has (35° down when it was looking straight down); −Y, from
// under the ground, is not a view the camera can take. The middle puts the view back: north, 35° down, about the same
// point from the same distance. In three.js's axes: +X east, +Y up, +Z south.
// Cost: no draw and no pass; a frame compares the camera's turn with the last one, and only when it has turned are
// the six bubbles moved. While the editor is open only.
import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import * as THREE from 'three';
import { host } from '../host';
import { onFrame } from '../frame';
import { viewRect } from '../../ui/viewport';
import { MIN_PITCH } from '../../camera/mouseNav';
import { EYE } from '../../camera/freecam';

const SIZE = 108, C = SIZE / 2, ARM = 36, R_POS = 10, R_NEG = 7, R_HUB = 7;
/** Clay's axis colours (drei GizmoViewport axisColors) */
const COLOURS = ['#ff5a5a', '#5aff5a', '#5a9bff'];
const AXES = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
/** the reset view's tilt (35° down), and a side view's when the view was looking straight down */
const HOME_PITCH = -0.61, SIDE_PITCH = -0.61;
/** how long a click's turn takes (s) */
const TURN_S = 0.35;

type Key = 'x+' | 'x-' | 'y+' | 'y-' | 'z+' | 'z-' | 'home';
const BUBBLES: Key[] = ['x+', 'x-', 'y+', 'y-', 'z+', 'z-'];
const TITLES: Record<Key, string> = {
  'x+': 'View from +X, the east, looking west',
  'x-': 'View from −X, the west, looking east',
  'y+': 'View from +Y: straight down, north up',
  'y-': '−Y is under the ground: not a view the camera can take',
  'z+': 'View from +Z, the south, looking north',
  'z-': 'View from −Z, the north, looking south',
  home: 'Reset the view: north, 35° down, about the same point',
};

interface Turn { P: THREE.Vector3; d: number; yaw0: number; yaw1: number; pitch0: number; pitch1: number; t: number; at: THREE.Vector3 }

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** the ground in the middle of the view (a one-pixel pick, on a press only), or a point 500 m ahead */
function pivotNow(): THREE.Vector3 {
  const h = host(), p = h.pick(viewRect.x + viewRect.w / 2, viewRect.y + viewRect.h / 2);
  if (p) return p.clone();
  const c = h.camera, f = c.getWorldDirection(new THREE.Vector3());
  return c.position.clone().addScaledVector(f, 500);
}

export function ViewGizmo() {
  const svg = useRef<SVGSVGElement>(null);
  const lines = useRef<(SVGLineElement | null)[]>([]);
  const bubbles = useRef<(SVGGElement | null)[]>([]);
  const hub = useRef<SVGGElement | null>(null);
  const turn = useRef<Turn | null>(null);
  const drag = useRef<{ x: number; y: number; lx: number; ly: number; key: Key | null; moved: boolean; pivot: THREE.Vector3 | null } | null>(null);
  const [active, setActive] = useState(false);

  // the bubbles follow the camera's turn; a click's turn runs here too
  useEffect(() => {
    const q = new THREE.Quaternion(), v = new THREE.Vector3(), last = new THREE.Quaternion(0, 0, 0, 0);
    const z = new Float32Array(6), order = [0, 1, 2, 3, 4, 5];
    const place = () => {
      const g = svg.current;
      if (!g) return;
      q.copy(host().camera.quaternion).invert();
      for (let i = 0; i < 3; i++) {
        v.copy(AXES[i]).applyQuaternion(q);
        const x = C + v.x * ARM, y = C - v.y * ARM;
        const l = lines.current[i];
        if (l) { l.setAttribute('x2', x.toFixed(1)); l.setAttribute('y2', y.toFixed(1)); }
        bubbles.current[i * 2]?.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
        bubbles.current[i * 2 + 1]?.setAttribute('transform', `translate(${(2 * C - x).toFixed(1)} ${(2 * C - y).toFixed(1)})`);
        z[i * 2] = v.z; z[i * 2 + 1] = -v.z;
      }
      // the nearer drawn over the farther, and the middle over them all (an axis pointing at the camera covered it, so
      // the reset could not be clicked looking straight down)
      order.sort((a, b) => z[a] - z[b]);
      for (const k of order) { const el = bubbles.current[k]; if (el) g.appendChild(el); }
      if (hub.current) g.appendChild(hub.current);
    };
    const stop = onFrame((dt) => {
      const h = host(), t = turn.current;
      if (t) {
        // (someone else moved the camera: the turn gives way)
        if (h.camera.position.distanceToSquared(t.at) > 1e-4) turn.current = null;
        else {
          t.t = Math.min(1, t.t + dt / TURN_S);
          const k = ease(t.t), yaw = t.yaw0 + (t.yaw1 - t.yaw0) * k, pitch = t.pitch0 + (t.pitch1 - t.pitch0) * k;
          const cp = Math.cos(pitch);
          let x = t.P.x + Math.sin(yaw) * cp * t.d, y = t.P.y - Math.sin(pitch) * t.d, zz = t.P.z + Math.cos(yaw) * cp * t.d;
          y = Math.max(y, h.cam.groundAt(x, -zz) + EYE);
          h.cam.set({ x, y, z: zz, yaw, pitch });
          t.at.copy(h.camera.position);
          if (t.t >= 1) turn.current = null;
        }
      }
      const cq = h.camera.quaternion;
      if (Math.abs(cq.x - last.x) + Math.abs(cq.y - last.y) + Math.abs(cq.z - last.z) + Math.abs(cq.w - last.w) < 1e-6) return;
      last.copy(cq);
      place();
    });
    place();
    return stop;
  }, []);

  const lookAlong = (key: Key) => {
    if (key === 'y-') return;
    const h = host(), cam = h.cam, P = pivotNow(), d = Math.max(30, h.camera.position.distanceTo(P));
    const side = Math.min(-0.15, cam.pitch < -1.25 ? SIDE_PITCH : cam.pitch);
    const to: Record<Exclude<Key, 'y-'>, [number, number]> = {
      'y+': [0, MIN_PITCH], 'x+': [Math.PI / 2, side], 'x-': [-Math.PI / 2, side], 'z+': [0, side], 'z-': [Math.PI, side], home: [0, HOME_PITCH],
    };
    const [yaw1, pitch1] = to[key];
    cam.cancelFlight();
    turn.current = { P, d, yaw0: cam.yaw, yaw1: cam.yaw + wrap(yaw1 - cam.yaw), pitch0: cam.pitch, pitch1, t: 0, at: h.camera.position.clone() };
  };

  const keyOf = (t: EventTarget | null): Key | null => ((t as Element | null)?.closest?.('[data-key]')?.getAttribute('data-key') as Key | null) ?? null;
  const onDown = (e: RPointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, key: keyOf(e.target), moved: false, pivot: null };
    setActive(true);
  };
  const onMove = (e: RPointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 3) return;
    if (!d.moved) { d.moved = true; d.pivot = pivotNow(); turn.current = null; host().cam.cancelFlight(); }
    host().nav.orbitAbout(d.pivot!, e.clientX - d.lx, e.clientY - d.ly);
    d.lx = e.clientX; d.ly = e.clientY;
  };
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    setActive(false);
    if (d && !d.moved && d.key) lookAlong(d.key);
  };

  return (
    <svg
      ref={svg}
      className={`view-gizmo ${active ? 'on' : ''}`}
      width={SIZE}
      height={SIZE}
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      role="group"
      aria-label="View gizmo: drag to turn the view, click an axis to look along it, the middle to reset"
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onContextMenu={(e) => e.preventDefault()}
    >
      <title>Drag to turn the view · click an axis to look along it · click the middle to reset the view</title>
      <circle className="vg-disc" cx={C} cy={C} r={C - 2} />
      {[0, 1, 2].map((i) => (
        <line key={i} ref={(el) => { lines.current[i] = el; }} x1={C} y1={C} x2={C} y2={C} stroke={COLOURS[i]} strokeWidth={2.5} strokeLinecap="round" />
      ))}
      {BUBBLES.map((k, j) => {
        const i = j >> 1, pos = j % 2 === 0, colour = COLOURS[i];
        return (
          <g key={k} ref={(el) => { bubbles.current[j] = el; }} data-key={k} className={`vg-bubble ${pos ? 'pos' : 'neg'} ${k === 'y-' ? 'off' : ''}`}>
            <title>{TITLES[k]}</title>
            {pos
              ? <circle r={R_POS} fill={colour} />
              : <circle r={R_NEG} fill={colour} fillOpacity={0.28} stroke={colour} strokeWidth={1.5} />}
            {pos && <text textAnchor="middle" dominantBaseline="central" y={0.5}>{k[0].toUpperCase()}</text>}
          </g>
        );
      })}
      <g ref={hub} data-key="home" className="vg-hub" transform={`translate(${C} ${C})`}>
        <title>{TITLES.home}</title>
        <circle r={R_HUB} />
      </g>
    </svg>
  );
}
