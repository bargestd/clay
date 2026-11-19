// The model editor in the game's view (src/editor/model): while a model is in hand where it stands, a press on the
// view is the model editor's (its tools, its gizmo, its box), not the world editor's pick. Registered before the other
// modules, whose own drags (a path's nodes, a brush) would otherwise take the press first. And the ways into the
// editor from a hand-built model: its right-click menu and its Properties.
import * as THREE from 'three';
import { MENU_ITEM, type MenuActionItem } from '@sculptor/core/contextMenu';
import { viewRect } from '../../ui/viewport';
import type { AccraModule, PressDrag } from '../accra';
import { host } from '../host';
import { useModel } from '../model/doc';
import { openModel, worldSession } from '../model/ModelEditor';

const MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
const at = (e: { clientX: number; clientY: number }) => ({ x: e.clientX - viewRect.x, y: e.clientY - viewRect.y });
const mods = (e: { ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean }) => ({ add: MAC ? e.metaKey : e.ctrlKey || e.metaKey, alt: e.altKey, shift: e.shiftKey });

export function modelsModule(): AccraModule {
  return {
    id: 'models',
    title: 'Model editor',
    pressAt(_probe, e): PressDrag | null {
      const ss = worldSession.now;
      if (!ss) return null;
      const q0 = at(e), m0 = mods(e), r = ss.down(q0, m0);
      // (a camera tool: the editor's own orbit and pan)
      if (r === 'nav') {
        if (useModel.getState().tk.tool !== 'zoom') return null;
        // (the zoom tool: a drag up comes closer to what was under the pointer, down goes back)
        const s0 = ss.stage.surfaceAt(q0.x, q0.y, 4), b0 = ss.stage.bounds(), P = s0 ? s0.at.clone().applyMatrix4(ss.stage.frameOf(s0.key, s0.at)) : b0.getCenter(new THREE.Vector3());
        let y0 = e.clientY;
        return { move(_ray, ev) { host().cam.cancelFlight(); host().nav.zoomAround(P, Math.exp((ev.clientY - y0) * 0.008)); y0 = ev.clientY; }, end() { /* nothing to finish */ } };
      }
      if (r === 'gizmo') return { move() { /* the gizmo's own drag */ }, end() { /* its own */ } };
      if (r === 'take') {
        let last: PointerEvent = e;
        return { move(_ray, ev) { last = ev; ss.move(at(ev), mods(ev)); }, end() { ss.up(at(last), mods(last)); } };
      }
      // Move, Turn, Stretch: a drag turns the view about what was under the pointer; a press let go is a click
      const surf = ss.stage.surfaceAt(q0.x, q0.y, 4), b = ss.stage.bounds();
      const pivot = surf ? surf.at.clone().applyMatrix4(ss.stage.frameOf(surf.key, surf.at)) : b.isEmpty() ? host().camera.position.clone().add(host().camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(60)) : b.getCenter(new THREE.Vector3());
      let moved = false, x = e.clientX, y = e.clientY;
      return {
        move(_ray, ev) {
          if (!moved && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 5) return;
          moved = true;
          host().cam.cancelFlight();
          host().nav.orbitAbout(pivot, ev.clientX - x, ev.clientY - y);
          x = ev.clientX; y = ev.clientY;
        },
        end() { if (!moved) ss.click(q0, m0); },
      };
    },
    doubleClickAt(probe) {
      const ss = worldSession.now;
      if (!ss) return false;
      ss.double({ x: probe.pointer.x - viewRect.x, y: probe.pointer.y - viewRect.y });
      return true;
    },
  };
}

/** a hand-built model's menu rows: edit it where it stands, or in the window */
export function modelItems(id: string, name: string): MenuActionItem[] {
  return [
    { kind: MENU_ITEM.ACTION, id: 'model-edit-here', label: `Edit ${name} in the game`, icon: 'model.world', run: () => openModel(id, 'world') },
    { kind: MENU_ITEM.ACTION, id: 'model-edit-window', label: `Edit ${name} alone`, icon: 'model.window', run: () => openModel(id, 'window') },
  ];
}
