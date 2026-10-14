// The streamed chunk layers: buildings (M0), road base and LOD0 street detail (M4). Each turns a worker result into
// scene objects; the streamer handles radii, priorities, the upload budget and eviction.
import * as THREE from 'three';
import type { Quality } from '../core/quality';
import type { ChunkMesh } from '../gen/buildings';
import type { DecalMesh, MaskMesh, SolidMesh } from '../gen/roads';
import type { Props } from '../render/props';
import { heroBytes, heroGeometry, type HeroMaterials } from '../render/heroMaterial';
import type { GenChunkResult } from '../workers/protocol';
import type { Attached, LayerSpec } from './streaming';

function box(b: Float32Array): THREE.Box3 {
  return new THREE.Box3(new THREE.Vector3(b[0], b[1], b[2]), new THREE.Vector3(b[3], b[4], b[5]));
}

function finish(g: THREE.BufferGeometry, indices: Uint32Array | Uint16Array, bounds: Float32Array): THREE.BufferGeometry {
  g.setIndex(new THREE.BufferAttribute(indices, 1));
  g.boundingBox = box(bounds);
  g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
  return g;
}

function solidGeometry(m: SolidMesh): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(m.positions, 3));
  g.setAttribute('color', new THREE.BufferAttribute(m.colors, 3, true));
  g.setAttribute('aLayer', new THREE.BufferAttribute(m.layers, 1));
  if (m.road) g.setAttribute('aRd', new THREE.BufferAttribute(m.road, 4));
  return finish(g, m.indices, m.bounds);
}

function decalGeometry(m: DecalMesh): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(m.positions, 3));
  g.setAttribute('aUv', new THREE.BufferAttribute(m.uvs, 2));
  g.setAttribute('aPrm', new THREE.BufferAttribute(m.params, 4));
  return finish(g, m.indices, m.bounds);
}

function maskGeometry(m: MaskMesh): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(m.positions, 3));
  return finish(g, m.indices, m.bounds);
}

const solidBytes = (m: SolidMesh | null) => (m ? m.positions.byteLength + m.layers.byteLength + m.colors.byteLength + (m.road?.byteLength ?? 0) + m.indices.byteLength : 0);
const decalBytes = (m: DecalMesh | null) => (m ? m.positions.byteLength + m.uvs.byteLength + m.params.byteLength + m.indices.byteLength : 0);
const meshBytes = (m: ChunkMesh) => m.positions.byteLength + m.uvs.byteLength + m.colors.byteLength + (m.styles?.byteLength ?? 0) + (m.walls?.byteLength ?? 0) + m.indices.byteLength;

function named<T extends THREE.Object3D>(o: T, name: string, renderOrder = 0): T {
  o.name = name;
  o.renderOrder = renderOrder;
  return o;
}

/** Render order: opaque detail (0) before the drain stencil mask (5) before terrain and road surfaces (10). */
export const ORDER = { detail: 0, mask: 5, cut: 10 } as const;

/** Buildings: the procedural chunk mesh, plus (M5, High and Ultra) the chunk's authored buildings in two draws. */
export function buildingLayer(material: THREE.Material, q: Quality, hero?: HeroMaterials): LayerSpec {
  const heroB = (r: GenChunkResult) => (r.hero ? heroBytes(r.hero.opaque) + heroBytes(r.hero.detail) + heroBytes(r.hero.glass) : 0);
  // authored buildings' small parts are drawn only within their range (they also dither out towards it)
  const details = new Set<THREE.Mesh>();
  const sphere = new THREE.Sphere();
  return {
    update(camera) {
      const R = q.heroDetailR;
      for (const m of details) {
        sphere.copy(m.geometry.boundingSphere!);
        m.visible = camera.position.distanceTo(sphere.center) - sphere.radius < R;
      }
    },
    detach(_c, a) {
      for (const o of a.objects) if (o instanceof THREE.Mesh) details.delete(o);
    },
    kind: 'buildings', memKind: 'buildings', bias: 1,
    radius: (agl) => Math.min(Math.max(q.minLoadRadius + agl * 2.2, q.minLoadRadius), q.maxLoadRadius),
    bytes: (r) => (r.mesh ? meshBytes(r.mesh) : 0) + heroB(r),
    gen: (r) => (r.mesh || r.hero ? { ms: (r.mesh?.genMs ?? 0) + (r.hero?.genMs ?? 0), items: (r.mesh?.buildings ?? 0) + (r.hero?.buildings ?? 0) } : null),
    attach(c, r) {
      const objects: THREE.Object3D[] = [];
      let tris = 0, items = 0;
      const m = r.mesh;
      if (m) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(m.positions, 3));
        g.setAttribute('uv', new THREE.BufferAttribute(m.uvs, 2));
        g.setAttribute('color', new THREE.BufferAttribute(m.colors, 3, true));
        if (m.styles) g.setAttribute('aStyle', new THREE.BufferAttribute(m.styles, 4, false));
        if (m.walls) g.setAttribute('aWall', new THREE.BufferAttribute(m.walls, 4, false));
        finish(g, m.indices, m.bounds);
        objects.push(named(new THREE.Mesh(g, material), `chunk_${c.ci}_${c.cj}`));
        tris += m.indices.length / 3; items += m.buildings;
      }
      const h = r.hero;
      if (h && hero) {
        if (h.opaque) objects.push(named(new THREE.Mesh(heroGeometry(h.opaque, false, h.bounds), hero.opaque), `hero_${c.ci}_${c.cj}`));
        if (h.detail) {
          const dm = named(new THREE.Mesh(heroGeometry(h.detail, false, h.bounds), hero.detail), `herodetail_${c.ci}_${c.cj}`);
          details.add(dm);
          objects.push(dm);
        }
        if (h.glass) objects.push(named(new THREE.Mesh(heroGeometry(h.glass, true, h.bounds), hero.glass), `heroglass_${c.ci}_${c.cj}`));
        tris += h.tris; items += h.buildings;
      }
      if (!objects.length) return null;
      return { objects, bytes: (m ? meshBytes(m) : 0) + heroB(r), tris, items };
    },
  };
}

export function roadLayer(roadMat: THREE.Material, decalMat: THREE.Material, q: Quality): LayerSpec {
  return {
    kind: 'roads', memKind: 'roads', bias: 0.9,
    // from high up the painted ground carries the roads (and the draw calls go to buildings)
    radius: (agl) => (agl < q.roadMaxAgl ? q.roadRadius : 0),
    bytes: (r) => solidBytes(r.road?.surface ?? null) + decalBytes(r.road?.decals ?? null),
    gen: (r) => (r.road && (r.road.surface || r.road.decals) ? { ms: r.road.genMs, items: 1 } : null),
    attach(c, r) {
      const rb = r.road!;
      const objects: THREE.Object3D[] = [];
      let tris = 0;
      if (rb.surface) {
        objects.push(named(new THREE.Mesh(solidGeometry(rb.surface), roadMat), `roads_${c.ci}_${c.cj}`, ORDER.cut));
        tris += rb.surface.indices.length / 3;
      }
      if (rb.decals) {
        objects.push(named(new THREE.Mesh(decalGeometry(rb.decals), decalMat), `decals_${c.ci}_${c.cj}`, ORDER.cut));
        tris += rb.decals.indices.length / 3;
      }
      return { objects, bytes: solidBytes(rb.surface) + decalBytes(rb.decals), tris, items: 1 };
    },
  };
}

export function detailLayer(solidMat: THREE.Material, maskMat: THREE.Material, cableMat: THREE.LineBasicMaterial, props: Props, q: Quality): LayerSpec {
  return {
    kind: 'detail', memKind: 'detail', bias: 0.5,
    // kerbs and drains vanish from a couple of hundred metres up; props stay legible a little higher
    radius: (agl) => Math.max(0, q.lod0Radius - agl * 2),
    bytes: (r) => {
      const d = r.detail;
      return d ? solidBytes(d.solid) + (d.mask ? d.mask.positions.byteLength + d.mask.indices.byteLength : 0) + d.cables.byteLength : 0;
    },
    gen: (r) => (r.detail ? { ms: r.detail.genMs, items: r.detail.props.length / 6 } : null),
    attach(c, r) {
      const d = r.detail!;
      const objects: THREE.Object3D[] = [];
      let tris = 0, bytes = 0;
      if (d.solid) {
        objects.push(named(new THREE.Mesh(solidGeometry(d.solid), solidMat), `detail_${c.ci}_${c.cj}`, ORDER.detail));
        tris += d.solid.indices.length / 3;
        bytes += solidBytes(d.solid);
      }
      if (d.mask) {
        objects.push(named(new THREE.Mesh(maskGeometry(d.mask), maskMat), `drainmask_${c.ci}_${c.cj}`, ORDER.mask));
        bytes += d.mask.positions.byteLength + d.mask.indices.byteLength;
      }
      if (d.cables.length) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(d.cables, 3));
        g.computeBoundingSphere();
        objects.push(named(new THREE.LineSegments(g, cableMat), `cables_${c.ci}_${c.cj}`, ORDER.detail));
        bytes += d.cables.byteLength;
      }
      props.set(c.key, d.props);
      if (!objects.length && !d.props.length) return null;
      return { objects, bytes, tris, items: d.props.length / 6 };
    },
    detach(c: { key: number }, _a: Attached) { props.set(c.key, null); },
  };
}

/** M5: compound walls and gates around the camera (the same material and attributes as the buildings). */
export function wallLayer(material: THREE.Material, q: Quality): LayerSpec {
  return {
    kind: 'walls', memKind: 'walls', bias: 0.6,
    radius: (agl) => Math.max(0, q.lod0Radius - agl * 2),
    bytes: (r) => (r.mesh ? meshBytes(r.mesh) : 0),
    gen: (r) => (r.mesh ? { ms: r.mesh.genMs, items: r.mesh.buildings } : null),
    attach(c, r) {
      const m = r.mesh!;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(m.positions, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(m.uvs, 2));
      g.setAttribute('color', new THREE.BufferAttribute(m.colors, 3, true));
      g.setAttribute('aStyle', new THREE.BufferAttribute(m.styles!, 4, false));
      g.setAttribute('aWall', new THREE.BufferAttribute(m.walls!, 4, false));
      finish(g, m.indices, m.bounds);
      return { objects: [named(new THREE.Mesh(g, material), `walls_${c.ci}_${c.cj}`)], bytes: meshBytes(m), tris: m.indices.length / 3, items: m.buildings };
    },
  };
}

/** M5: LOD0 building detail (rooftop clutter and facade add-ons) as instanced props; keys are offset from the road detail's. */
const BUILDING_PROPS_KEY = 50_000_000;
export function buildingDetailLayer(props: Props, q: Quality): LayerSpec {
  return {
    kind: 'bdetail', memKind: 'bdetail', bias: 0.55,
    radius: (agl) => Math.max(0, q.lod0Radius * 0.8 - agl * 2),
    bytes: (r) => r.detail?.props.byteLength ?? 0,
    gen: (r) => (r.detail ? { ms: r.detail.genMs, items: r.detail.props.length / 6 } : null),
    attach(c, r) {
      const d = r.detail!;
      props.set(BUILDING_PROPS_KEY + c.key, d.props);
      return { objects: [], bytes: d.props.byteLength, tris: 0, items: d.props.length / 6 };
    },
    detach(c: { key: number }, _a: Attached) { props.set(BUILDING_PROPS_KEY + c.key, null); },
  };
}
