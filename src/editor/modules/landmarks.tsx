// The hand-built models (src/hero/landmarks.gen.ts: Kotoka's Terminal 3, the stadiums, the castle, the interchanges
// built in Blender…), one entity each under "Hand-built models": clicked in the view or in Layers, moved and turned
// with the gizmo, hidden with the eye. Saved as placements (public/edits/world.json `landmarks`), which the landmark
// layer applies whenever a model streams in (src/render/landmarks.ts placeLandmark), editor open or not. The building
// footprints a model replaces stay out where it stood.
import * as THREE from 'three';
import { MENU_HIT, type MenuContext, type MenuHitCandidate, type MenuProbe, type MenuSection } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { entity, shown, teardown, worldOf, type AccraModule } from '../accra';
import { blenderItem } from '../blender';
import { host } from '../host';
import { modelItems } from './models';
import { LANDMARKS } from '../../hero/landmarks.gen';
import { placeLandmark, type LandmarkPlacement } from '../../render/landmarks';

const GROUP = 'g:landmarks';
const idOf = (lid: string) => `lm:${lid}`;

function landmarkEntity(i: number): EntityBase {
  const l = LANDMARKS[i], h = host();
  const ed = h.worldEdits.data.landmarks[l.id] ?? {};
  const x = l.anchor[0] + (ed.dx ?? 0), y = l.anchor[1] + (ed.dy ?? 0);
  return entity({
    id: idOf(l.id), name: l.name, kind: 'landmark', parentId: GROUP, visible: !ed.hidden,
    position: [x, h.terrain.heightAt(x, y), -y], rotation: [0, ed.turn ?? 0, 0], scale: ed.scale ? [...ed.scale] : [1, 1, 1], data: { lid: l.id, i, ...(ed.lights ? { lights: ed.lights } : {}) },
  });
}

/** a model's objects in the scene (its plain, glass, clear glass and instanced meshes, its near parts: a stadium's
 *  seats, a beach bar's fittings), when it is streamed in */
function objectsOf(lid: string): THREE.Object3D[] {
  const out: THREE.Object3D[] = [];
  for (const o of host().scene.children) {
    const n = o.name;
    if (/^landmark(glass|clear|seat)?_/.test(n) && (n.endsWith(`_${lid}`) || n.endsWith(`_${lid}_inst`))) out.push(o);
  }
  return out;
}

export function placementOf(e: EntityBase): LandmarkPlacement {
  const l = LANDMARKS[Number(e.data.i)], w = worldOf(e);
  const out: LandmarkPlacement = {};
  const dx = w.x - l.anchor[0], dy = -w.z - l.anchor[1];
  if (Math.abs(dx) > 0.01 || Math.abs(dy) > 0.01) { out.dx = +dx.toFixed(2); out.dy = +dy.toFixed(2); }
  if (Math.abs(w.rotationY) > 0.0005) out.turn = +w.rotationY.toFixed(4);
  if (e.scale.some((v) => Math.abs(v - 1) > 0.001)) out.scale = [+e.scale[0].toFixed(3), +e.scale[1].toFixed(3), +e.scale[2].toFixed(3)];
  if (!shown(e)) out.hidden = true;
  if (e.data.lights && Object.keys(e.data.lights as object).length) out.lights = e.data.lights as LandmarkPlacement['lights'];
  return out;
}

function show(lid: string, p: LandmarkPlacement): void {
  const l = LANDMARKS.find((x) => x.id === lid);
  if (!l) return;
  const t = host().terrain, [ax, ay] = l.anchor;
  placeLandmark(objectsOf(lid), l.anchor, p, t.heightAt(ax + (p.dx ?? 0), ay + (p.dy ?? 0)) - t.heightAt(ax, ay));
  // (its flags with it: src/render/flags/landmarkFlags.ts)
  host().landmarkFlags?.refresh(lid, p);
  host().barLights?.refresh(lid, p);
  host().lights.derive();
}

const ray = new THREE.Raycaster();

/** the first of the hand-built models along a ray */
export function shellHit(along: THREE.Ray): THREE.Intersection | undefined {
  ray.ray.copy(along);
  const objs = host().scene.children.filter((o) => (o.name.startsWith('landmark_') || o.name.startsWith('landmarkglass_') || o.name.startsWith('landmarkclear_'))
    && o.visible && !o.name.endsWith('_warm'));
  return ray.intersectObjects(objs, false)[0];
}

function landmarkHit(probe: MenuProbe): MenuHitCandidate | null {
  const hit = shellHit(probe.ray);
  // (Chale City Mall's walkways and ceilings are its building's: src/mall/city.ts)
  const mall = host().mall()?.pick(probe.ray);
  if (mall && mall.shop < 0 && (!hit || mall.distance < hit.distance + 0.3)) return { entityId: idOf('accra-mall'), kind: 'landmark', subject: null, specificity: MENU_HIT.BODY + 1 /* (over the footprint in the data it stands on) */, distance: mall.distance };
  if (!hit) return null;
  ray.ray.copy(probe.ray);
  // (Kobina 18 Nov 2026, "I can't select the road segments" on the Alajo bridge: a road the model carries lies on the
  // model's deck, and a click on it went through the road's surface to the deck under it, so the landmark (picked before
  // a road) won. A road's surface in front of the landmark along the click leaves the click to the road)
  const roads: THREE.Object3D[] = [];
  host().scene.traverseVisible((o) => { if ((o as THREE.Mesh).isMesh && o.name.startsWith('roads_')) roads.push(o); });
  const r = roads.length ? ray.intersectObjects(roads, false)[0] : undefined;
  if (r && r.distance < hit.distance - 0.02) return null;
  const lid = hit.object.name.replace(/^landmark(glass|clear)?_/, '').replace(/_inst$/, '');
  if (!LANDMARKS.some((l) => l.id === lid)) return null;
  return { entityId: idOf(lid), kind: 'landmark', subject: null, specificity: MENU_HIT.BODY, distance: hit.distance };
}

/** the right-click on a hand-built model: open it in Blender (built there by its own script, not exported) */
function landmarkMenu(ctx: MenuContext): MenuSection[] | null {
  if (ctx.hit?.kind !== 'landmark') return null;
  const l = LANDMARKS.find((x) => idOf(x.id) === ctx.hit?.entityId);
  return l ? [{ id: 'landmark-model', items: modelItems(l.id, l.name.split(':')[0]) }, { id: 'landmark-blender', items: [blenderItem({ landmark: l.id }, l.name.split(':')[0])] }] : null;
}

export function landmarksModule(): AccraModule {
  return {
    id: 'landmarks',
    title: 'Hand-built models',
    kind: 'landmark',
    seed() {
      return [entity({ id: GROUP, name: 'Hand-built models', kind: 'group', data: { undeletable: true } }), ...LANDMARKS.map((_, i) => landmarkEntity(i))];
    },
    apply(e, prev) {
      const lid = String(e.data.lid), p = placementOf(e);
      const all = host().worldEdits.data.landmarks;
      const cur = JSON.stringify(all[lid] ?? {}), want = JSON.stringify(p);
      if (cur === want) { if (!prev) return; } else host().worldEdits.put('landmarks', lid, Object.keys(p).length ? p : undefined);
      show(lid, p);
    },
    removed(e) {
      if (teardown.on) return;
      // deleting one of the city's models hides it (undo brings it back)
      const lid = String(e.data.lid), p = { ...placementOf(e), hidden: true };
      host().worldEdits.put('landmarks', lid, p);
      show(lid, p);
    },
    gizmo: () => ({ translate: true, rotate: true, scale: true, planar: true }),
    // (one model each: the game has no second of any)
    duplicable: () => false,
    preview(e, o) {
      const l = LANDMARKS[Number(e.data.i)];
      show(l.id, { dx: o.position.x - l.anchor[0], dy: -o.position.z - l.anchor[1], turn: o.rotation.y, hidden: !e.visible, scale: [o.scale.x, o.scale.y, o.scale.z] });
    },
    bounds(e, out) {
      const objs = objectsOf(String(e.data.lid));
      if (objs.length) {
        out.makeEmpty();
        for (const o of objs) out.expandByObject(o);
        return !out.isEmpty();
      }
      const [x0, y0, x1, y1] = LANDMARKS[Number(e.data.i)].bounds, g = e.position[1];
      out.set(new THREE.Vector3(x0, g, -y1), new THREE.Vector3(x1, g + 40, -y0));
      return true;
    },
    contextMenu: { hitTest: landmarkHit, provider: landmarkMenu },
  };
}
