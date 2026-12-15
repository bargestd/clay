// The view gizmo (Kobina, 16 Oct 2026): the world's axes as the camera sees them, X red, Y green, Z blue (Clay's
// colours: drei's GizmoViewport in flight-sim's viewport, which this is not: the game draws with its own renderer, so
// here it is an SVG over the canvas), in the view's bottom right corner. A drag on it turns the view about the ground
// in the middle of the view, as the Orbit tool's drag does; a click on an axis looks along it: +Y straight down with
// north up, ±X and ±Z from that side at the tilt the view has (35° down when it was looking straight down); −Y, from
// under the ground, is not a view the camera can take. The middle puts the view back: north, 35° down, about the same
// point from the same distance. In three.js's axes: +X east, +Y up, +Z south.
// Cost: no draw and no pass; a frame compares the camera's turn with the last one, and only when it has turned are
// the six bubbles moved. While the editor is open only.
// The vehicles editor has one too (src/editor/ui/VehiclesLibrary.tsx), over its own camera: a `driver` says what the
// axes are, what a drag and a click do and when a frame is; without one it is the game's camera, as above.
// Where a view gives `onLock` (the model editor's: Kobina, 15 Dec 2026, "alt/option click an axis (view) gizmo head ...
// to activate the lock"), an Alt-click on a ball locks the transforms to that axis (either end of it) or lets go, and
// the axis locked (`locked`) is ringed.
import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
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

export type GizmoKey = 'x+' | 'x-' | 'y+' | 'y-' | 'z+' | 'z-' | 'home';
type Key = GizmoKey;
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

/** what the gizmo shows and moves: the axes' turn into the camera's frame, a frame's callback, a drag on it (pixels;
 *  `first` on its first move) and a click on a bubble or the middle; the bubbles' tips, and those it cannot look along */
export interface ViewGizmoDriver {
  axes(out: THREE.Quaternion): THREE.Quaternion;
  frames(cb: (dt: number) => void): () => void;
  drag(dx: number, dy: number, first: boolean): void;
  look(key: Key): void;
  titles: Record<Key, string>;
  off?: readonly Key[];
}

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

/** the game's camera (the main editor's): a drag orbits about the ground in the middle of the view, a click turns to
 *  look along an axis over TURN_S */
function gameDriver(): ViewGizmoDriver {
  let turn: Turn | null = null, pivot: THREE.Vector3 | null = null;
  const lookAlong = (key: Key) => {
    if (key === 'y-') return;
    const h = host(), cam = h.cam, P = pivotNow(), d = Math.max(30, h.camera.position.distanceTo(P));
    const side = Math.min(-0.15, cam.pitch < -1.25 ? SIDE_PITCH : cam.pitch);
    const to: Record<Exclude<Key, 'y-'>, [number, number]> = {
      'y+': [0, MIN_PITCH], 'x+': [Math.PI / 2, side], 'x-': [-Math.PI / 2, side], 'z+': [0, side], 'z-': [Math.PI, side], home: [0, HOME_PITCH],
    };
    const [yaw1, pitch1] = to[key];
    cam.cancelFlight();
    turn = { P, d, yaw0: cam.yaw, yaw1: cam.yaw + wrap(yaw1 - cam.yaw), pitch0: cam.pitch, pitch1, t: 0, at: h.camera.position.clone() };
  };
  return {
    titles: TITLES,
    off: ['y-'],
    axes: (out) => out.copy(host().camera.quaternion).invert(),
    frames: (cb) => onFrame((dt) => {
      const h = host(), t = turn;
      if (t) {
        // (someone else moved the camera: the turn gives way)
        if (h.camera.position.distanceToSquared(t.at) > 1e-4) turn = null;
        else {
          t.t = Math.min(1, t.t + dt / TURN_S);
          const k = ease(t.t), yaw = t.yaw0 + (t.yaw1 - t.yaw0) * k, pitch = t.pitch0 + (t.pitch1 - t.pitch0) * k;
          const cp = Math.cos(pitch);
          let x = t.P.x + Math.sin(yaw) * cp * t.d, y = t.P.y - Math.sin(pitch) * t.d, zz = t.P.z + Math.cos(yaw) * cp * t.d;
          y = Math.max(y, h.cam.groundAt(x, -zz) + EYE);
          h.cam.set({ x, y, z: zz, yaw, pitch });
          t.at.copy(h.camera.position);
          if (t.t >= 1) turn = null;
        }
      }
      cb(dt);
    }),
    drag: (dx, dy, first) => {
      if (first) { pivot = pivotNow(); turn = null; host().cam.cancelFlight(); }
      host().nav.orbitAbout(pivot!, dx, dy);
    },
    look: lookAlong,
  };
}

export function ViewGizmo({ driver, locked = null, onLock }: { driver?: ViewGizmoDriver; locked?: 0 | 1 | 2 | null; onLock?: (axis: 0 | 1 | 2) => void } = {}) {
  const dv = useMemo(() => driver ?? gameDriver(), [driver]);
  const svg = useRef<SVGSVGElement>(null);
  const lines = useRef<(SVGLineElement | null)[]>([]);
  const bubbles = useRef<(SVGGElement | null)[]>([]);
  const hub = useRef<SVGGElement | null>(null);
  const drag = useRef<{ x: number; y: number; lx: number; ly: number; key: Key | null; moved: boolean } | null>(null);
  const [active, setActive] = useState(false);

  // the bubbles follow the camera's turn (the driver runs a click's turn on the same frames)
  useEffect(() => {
    const q = new THREE.Quaternion(), v = new THREE.Vector3(), last = new THREE.Quaternion(0, 0, 0, 0);
    const z = new Float32Array(6), order = [0, 1, 2, 3, 4, 5];
    const place = () => {
      const g = svg.current;
      if (!g) return;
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
    const stop = dv.frames(() => {
      dv.axes(q);
      if (Math.abs(q.x - last.x) + Math.abs(q.y - last.y) + Math.abs(q.z - last.z) + Math.abs(q.w - last.w) < 1e-6) return;
      last.copy(q);
      place();
    });
    dv.axes(q);
    place();
    return stop;
  }, [dv]);

  const keyOf = (t: EventTarget | null): Key | null => ((t as Element | null)?.closest?.('[data-key]')?.getAttribute('data-key') as Key | null) ?? null;
  const onDown = (e: RPointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const k0 = keyOf(e.target);
    if (e.altKey && onLock && k0 && k0 !== 'home') { onLock('xyz'.indexOf(k0[0]) as 0 | 1 | 2); return; }
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, key: keyOf(e.target), moved: false };
    setActive(true);
  };
  const onMove = (e: RPointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 3) return;
    const first = !d.moved;
    d.moved = true;
    dv.drag(e.clientX - d.lx, e.clientY - d.ly, first);
    d.lx = e.clientX; d.ly = e.clientY;
  };
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    setActive(false);
    if (d && !d.moved && d.key && !dv.off?.includes(d.key)) dv.look(d.key);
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
      <title>{`Drag to turn the view · click an axis to look along it · click the middle to reset the view${onLock ? ` · Alt-click an axis to lock moves to it${locked !== null ? ` (locked to ${'XYZ'[locked]})` : ''}` : ''}`}</title>
      <circle className="vg-disc" cx={C} cy={C} r={C - 2} />
      {[0, 1, 2].map((i) => (
        <line key={i} ref={(el) => { lines.current[i] = el; }} x1={C} y1={C} x2={C} y2={C} stroke={COLOURS[i]} strokeWidth={2.5} strokeLinecap="round" />
      ))}
      {BUBBLES.map((k, j) => {
        const i = j >> 1, pos = j % 2 === 0, colour = COLOURS[i];
        return (
          <g key={k} ref={(el) => { bubbles.current[j] = el; }} data-key={k} className={`vg-bubble ${pos ? 'pos' : 'neg'} ${dv.off?.includes(k) ? 'off' : ''} ${locked === i ? 'locked' : ''}`}>
            <title>{`${dv.titles[k]}${onLock ? ` · Alt-click: ${locked === i ? 'let go of the lock' : `lock moves to ${k[0].toUpperCase()}`}` : ''}`}</title>
            {locked === i && <circle className="vg-lock" r={(pos ? R_POS : R_NEG) + 3.5} stroke={colour} />}
            {pos
              ? <circle r={R_POS} fill={colour} />
              : <circle r={R_NEG} fill={colour} fillOpacity={0.28} stroke={colour} strokeWidth={1.5} />}
            {pos && <text textAnchor="middle" dominantBaseline="central" y={0.5}>{k[0].toUpperCase()}</text>}
          </g>
        );
      })}
      <g ref={hub} data-key="home" className="vg-hub" transform={`translate(${C} ${C})`}>
        <title>{dv.titles.home}</title>
        <circle r={R_HUB} />
      </g>
    </svg>
  );
}
