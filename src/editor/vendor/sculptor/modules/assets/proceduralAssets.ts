/**
 * The built-in prototypes, as geometry.
 *
 * These used to be seven axis-aligned boxes — a "bench" was three cuboids, a
 * "barrel" was a cylinder — which is why the library read as a toy. The shapes
 * here are built from the primitives that actually describe manufactured
 * objects: **lathe profiles** for anything turned (barrel, buoy, bollard, silo),
 * **extruded cross-sections** for anything rolled or cast (jersey barrier, bench
 * legs), **swept tubes** for anything bent (lamp arm, driftwood), and
 * noise-displaced solids for anything natural.
 *
 * RESOURCE SHARING. Each prototype is built **once** into a template
 * `Object3D`, and every placement is `template.clone()`. Three's clone shares
 * geometry and material references, so a hundred barrels are a hundred draw
 * calls over *one* geometry and *one* material — where the previous code
 * declared a fresh `<meshStandardMaterial>` per instance and allocated one
 * material per placed asset. The templates live for the app's lifetime, which is
 * correct for a library: they are content, not scene state.
 *
 * Determinism: every wobble comes from `mulberry32`, never `Math.random()`, so
 * the same prototype looks the same in every session and every screenshot.
 */
import * as THREE from 'three';
import { mulberry32 } from '@sculptor/math/prng';

/* ------------------------------- materials ------------------------------- */

const materials = new Map<string, THREE.MeshStandardMaterial>();

/** Shared, lazily-built material. Named rather than parameterised so the set
 *  stays small and the palette stays coherent across prototypes. */
function mat(name: string, make: () => THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  let m = materials.get(name);
  if (!m) {
    m = make();
    m.name = `asset:${name}`;
    materials.set(name, m);
  }
  return m;
}

const standard = (params: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(params);

const M = {
  wood: () => mat('wood', () => standard({ color: 0x8a6440, roughness: 0.85, metalness: 0 })),
  woodDark: () => mat('woodDark', () => standard({ color: 0x5f4429, roughness: 0.9, metalness: 0 })),
  woodPale: () => mat('woodPale', () => standard({ color: 0xc2a878, roughness: 0.82, metalness: 0 })),
  driftwood: () => mat('driftwood', () => standard({ color: 0xa9a091, roughness: 1, metalness: 0 })),
  paint: () => mat('paint', () => standard({ color: 0xc9d3d8, roughness: 0.55, metalness: 0.05 })),
  metal: () => mat('metal', () => standard({ color: 0x8c9298, roughness: 0.38, metalness: 0.85 })),
  metalDark: () => mat('metalDark', () => standard({ color: 0x33383e, roughness: 0.45, metalness: 0.7 })),
  rust: () => mat('rust', () => standard({ color: 0x8a4a2c, roughness: 0.9, metalness: 0.25 })),
  stone: () => mat('stone', () => standard({ color: 0x6b6660, roughness: 1, metalness: 0, flatShading: true })),
  stoneDark: () => mat('stoneDark', () => standard({ color: 0x55514c, roughness: 1, metalness: 0, flatShading: true })),
  canvasRed: () => mat('canvasRed', () => standard({ color: 0xc4483c, roughness: 0.95, side: THREE.DoubleSide })),
  canvasCream: () => mat('canvasCream', () => standard({ color: 0xefe3cc, roughness: 0.95, side: THREE.DoubleSide })),
  canvasBlue: () => mat('canvasBlue', () => standard({ color: 0x3f6d93, roughness: 0.95, side: THREE.DoubleSide })),
  foliage: () => mat('foliage', () => standard({ color: 0x46703a, roughness: 1, flatShading: true })),
  foliageDry: () => mat('foliageDry', () => standard({ color: 0x9a9a52, roughness: 1, side: THREE.DoubleSide })),
  rope: () => mat('rope', () => standard({ color: 0xb09a70, roughness: 1 })),
  soil: () => mat('soil', () => standard({ color: 0x3e2f22, roughness: 1 })),
  hay: () => mat('hay', () => standard({ color: 0xc8a94f, roughness: 1 })),
  glass: () => mat('glass', () => standard({ color: 0xfff2c0, emissive: 0xffd070, emissiveIntensity: 1.4, roughness: 0.2 })),
  hazard: () => mat('hazard', () => standard({ color: 0xe4952b, roughness: 0.7 })),
  reflector: () => mat('reflector', () => standard({ color: 0xf2f2f2, emissive: 0x8899aa, emissiveIntensity: 0.35, roughness: 0.4 })),
};

/* ------------------------------- primitives ------------------------------ */

/** A surface of revolution from `[radius, height]` pairs, bottom-up. */
function lathe(profile: readonly (readonly [number, number])[], segments = 20): THREE.LatheGeometry {
  return new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(Math.max(1e-4, r), y)),
    segments,
  );
}

/** Extrude a closed 2D cross-section along Z, centred on it. */
function extrude(points: readonly (readonly [number, number])[], depth: number, bevel = 0): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) shape.lineTo(points[i][0], points[i][1]);
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 1,
  });
  g.translate(0, 0, -depth / 2);
  return g;
}

/** Sweep a tube along a smooth curve through `points`. */
function tube(points: readonly (readonly [number, number, number])[], radius: number, radialSegments = 8) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  return new THREE.TubeGeometry(curve, Math.max(8, points.length * 4), radius, radialSegments, false);
}

/**
 * Push every vertex out along its own direction by layered value noise.
 *
 * What turns an icosahedron into a rock. Deterministic in `seed`; welds nothing,
 * so `flatShading` on the material gives the faceted read.
 */
function displace(geometry: THREE.BufferGeometry, seed: number, amount: number, frequency = 1.6) {
  const rng = mulberry32(seed);
  const ox = rng() * 100;
  const oy = rng() * 100;
  const oz = rng() * 100;
  const pos = geometry.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n =
      Math.sin((v.x + ox) * frequency) * Math.cos((v.y + oy) * frequency * 1.3) +
      0.5 * Math.sin((v.z + oz) * frequency * 2.1) * Math.cos((v.x + ox) * frequency * 1.7) +
      0.25 * Math.sin((v.y + oy) * frequency * 4.3);
    v.multiplyScalar(1 + n * amount);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  pos.needsUpdate = true;
  geometry.computeVertexNormals();
  return geometry;
}

/** A mesh that casts and receives — every asset part wants this. */
function part(geometry: THREE.BufferGeometry, material: THREE.Material, position?: [number, number, number]) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  if (position) mesh.position.set(...position);
  return mesh;
}

const group = (...children: THREE.Object3D[]) => {
  const g = new THREE.Group();
  children.forEach((c) => g.add(c));
  return g;
};

/* ------------------------------- prototypes ------------------------------ */

const BUILDERS: Record<string, () => THREE.Object3D> = {
  /* ---- nature ---- */
  rock: () => {
    const g = displace(new THREE.IcosahedronGeometry(1, 2), 11, 0.28, 1.9);
    g.scale(1.15, 0.78, 1);
    const rock = part(g, M.stone());
    rock.position.y = 0.55;
    return group(rock);
  },

  boulder: () => {
    const g = displace(new THREE.IcosahedronGeometry(2.4, 2), 29, 0.3, 0.9);
    g.scale(1, 0.82, 1.12);
    const main = part(g, M.stone(), [0, 1.7, 0]);
    const chip = part(displace(new THREE.IcosahedronGeometry(0.7, 1), 7, 0.3, 2.4), M.stoneDark(), [2.1, 0.35, -1.1]);
    return group(main, chip);
  },

  driftwood: () => {
    const trunk = part(
      tube([[-2.2, 0.22, 0.3], [-0.8, 0.42, -0.2], [0.5, 0.3, 0.25], [1.9, 0.5, -0.1]], 0.24, 7),
      M.driftwood(),
    );
    const branch = part(tube([[0.4, 0.34, 0.15], [1.1, 0.9, 0.5], [1.5, 1.15, 1.1]], 0.09, 6), M.driftwood());
    const stub = part(tube([[-1.2, 0.4, -0.1], [-1.5, 0.8, -0.6]], 0.07, 5), M.driftwood());
    return group(trunk, branch, stub);
  },

  log: () => {
    const body = part(tube([[-2.6, 0.45, 0], [-0.9, 0.5, 0.18], [0.9, 0.48, -0.14], [2.6, 0.42, 0]], 0.45, 12), M.woodDark());
    const ringA = part(new THREE.CircleGeometry(0.45, 12), M.woodPale(), [-2.6, 0.45, 0]);
    ringA.rotation.y = -Math.PI / 2;
    const ringB = part(new THREE.CircleGeometry(0.42, 12), M.woodPale(), [2.6, 0.42, 0]);
    ringB.rotation.y = Math.PI / 2;
    const moss = part(new THREE.SphereGeometry(0.5, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), M.foliage(), [-0.4, 0.82, 0.1]);
    moss.scale.set(1.6, 0.3, 0.9);
    return group(body, ringA, ringB, moss);
  },

  stump: () => {
    // A splintered crown: the lathe radius jitters with height near the top.
    const rng = mulberry32(5);
    const profile: [number, number][] = [[0, 0], [0.92, 0], [0.78, 0.35], [0.7, 0.72], [0.68, 0.95]];
    profile.push([0.68 + rng() * 0.12, 1.02], [0.3, 1.06], [0, 1.0]);
    const body = part(lathe(profile, 14), M.woodDark());
    const top = part(new THREE.CircleGeometry(0.66, 14), M.woodPale(), [0, 0.99, 0]);
    top.rotation.x = -Math.PI / 2;
    const roots = [0, 1, 2, 3, 4].map((i) => {
      const a = (i / 5) * Math.PI * 2;
      const r = part(tube([[Math.cos(a) * 0.6, 0.22, Math.sin(a) * 0.6], [Math.cos(a) * 1.3, 0.08, Math.sin(a) * 1.3]], 0.13, 5), M.woodDark());
      return r;
    });
    return group(body, top, ...roots);
  },

  hedge: () => {
    const g = displace(new THREE.BoxGeometry(4, 1.7, 1.1, 8, 5, 4), 3, 0.07, 2.6);
    const body = part(g, M.foliage(), [0, 0.9, 0]);
    const trunkLine = part(new THREE.BoxGeometry(3.9, 0.18, 0.9), M.woodDark(), [0, 0.09, 0]);
    return group(body, trunkLine);
  },

  reeds: () => {
    const rng = mulberry32(17);
    const blades = Array.from({ length: 14 }, () => {
      const h = 1.1 + rng() * 1.1;
      const lean = (rng() - 0.5) * 0.5;
      const blade = part(new THREE.ConeGeometry(0.055, h, 4, 1, true), M.foliageDry());
      blade.position.set((rng() - 0.5) * 1.1, h / 2, (rng() - 0.5) * 1.1);
      blade.rotation.z = lean;
      blade.rotation.x = (rng() - 0.5) * 0.4;
      return blade;
    });
    return group(...blades);
  },

  /* ---- beach ---- */
  parasol: () => {
    const pole = part(lathe([[0.045, 0], [0.05, 1.9], [0.035, 2.35]], 8), M.woodPale());
    // A canopy that sags between ribs rather than a plain cone.
    const canopy = part(
      lathe([[0, 2.32], [0.55, 2.16], [1.15, 1.94], [1.72, 1.72], [1.9, 1.62], [1.9, 1.58], [0, 2.28]], 24),
      M.canvasRed(),
    );
    const ribs = Array.from({ length: 8 }, (_, i) => {
      const a = (i / 8) * Math.PI * 2;
      const rib = part(new THREE.BoxGeometry(1.85, 0.03, 0.03), M.woodPale(), [Math.cos(a) * 0.93, 1.94, Math.sin(a) * 0.93]);
      rib.rotation.y = -a;
      rib.rotation.z = -0.36;
      return rib;
    });
    const finial = part(new THREE.SphereGeometry(0.075, 10, 8), M.woodPale(), [0, 2.4, 0]);
    return group(pole, canopy, ...ribs, finial);
  },

  deckchair: () => {
    // Two extruded side frames with real cross-sections, canvas slung between.
    const frame = extrude([[0, 0], [0.06, 0], [0.06, 0.95], [0, 0.95]], 0.06);
    const legFront = part(frame, M.woodPale(), [-0.32, 0.42, 0.32]);
    legFront.rotation.z = 0.32;
    const legFrontR = legFront.clone();
    legFrontR.position.z = -0.32;
    const legBack = part(frame, M.woodPale(), [0.34, 0.5, 0.32]);
    legBack.rotation.z = -0.5;
    const legBackR = legBack.clone();
    legBackR.position.z = -0.32;
    // Slung, not flat: the seat tilts back off the horizontal.
    const canvasSeat = part(new THREE.PlaneGeometry(0.95, 0.62), M.canvasBlue(), [0.02, 0.76, 0]);
    canvasSeat.rotation.set(-Math.PI / 2 - 0.42, 0, 0);
    const arm = part(new THREE.BoxGeometry(0.9, 0.04, 0.05), M.woodPale(), [0, 0.92, 0.31]);
    const armR = arm.clone();
    armR.position.z = -0.31;
    return group(legFront, legFrontR, legBack, legBackR, canvasSeat, arm, armR);
  },

  buoy: () => {
    const body = part(
      lathe([[0, 0], [0.52, 0.14], [0.62, 0.42], [0.55, 0.72], [0.3, 0.92], [0.16, 1.0], [0.14, 1.12], [0, 1.14]], 18),
      M.hazard(),
    );
    const band = part(lathe([[0.63, 0.38], [0.63, 0.5]], 18), M.paint());
    const ring = part(new THREE.TorusGeometry(0.13, 0.032, 6, 14), M.metal(), [0, 1.2, 0]);
    ring.rotation.x = Math.PI / 2;
    return group(body, band, ring);
  },

  jettyPost: () => {
    const post = part(lathe([[0.2, 0], [0.21, 1.5], [0.2, 2.1], [0.16, 2.28], [0, 2.34]], 12), M.woodDark());
    const wrap = part(new THREE.TorusGeometry(0.215, 0.035, 6, 16), M.rope(), [0, 1.85, 0]);
    wrap.rotation.x = Math.PI / 2;
    const wrap2 = wrap.clone();
    wrap2.position.y = 1.76;
    const growth = part(displace(new THREE.CylinderGeometry(0.24, 0.26, 0.5, 10), 41, 0.1, 6), M.stoneDark(), [0, 0.28, 0]);
    return group(post, wrap, wrap2, growth);
  },

  crabPot: () => {
    const rings = [0.05, 0.3, 0.55].map((y, i) => {
      const r = part(new THREE.TorusGeometry(0.62 - i * 0.09, 0.022, 5, 18), M.rope(), [0, y, 0]);
      r.rotation.x = Math.PI / 2;
      return r;
    });
    const ribs = Array.from({ length: 8 }, (_, i) => {
      const a = (i / 8) * Math.PI * 2;
      return part(tube([[Math.cos(a) * 0.62, 0.03, Math.sin(a) * 0.62], [Math.cos(a) * 0.45, 0.6, Math.sin(a) * 0.45]], 0.02, 4), M.rope());
    });
    const base = part(new THREE.BoxGeometry(1.15, 0.05, 1.15), M.woodDark(), [0, 0.02, 0]);
    return group(base, ...rings, ...ribs);
  },

  windbreak: () => {
    const poles = [-1.5, -0.5, 0.5, 1.5].map((x) => part(lathe([[0.035, 0], [0.035, 1.25], [0, 1.32]], 6), M.woodPale(), [x, 0, 0]));
    const panels = [-1, 0, 1].map((x, i) =>
      part(new THREE.PlaneGeometry(1, 1.05), i % 2 === 0 ? M.canvasRed() : M.canvasCream(), [x, 0.68, 0]),
    );
    return group(...poles, ...panels);
  },

  /* ---- props ---- */
  crate: () => {
    const body = part(new THREE.BoxGeometry(1.1, 1.1, 1.1), M.wood(), [0, 0.55, 0]);
    // Corner battens: what makes a box read as a crate rather than a cube.
    const battens: THREE.Object3D[] = [];
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        battens.push(part(new THREE.BoxGeometry(0.1, 1.14, 0.1), M.woodDark(), [sx * 0.53, 0.55, sz * 0.53]));
      }
    }
    for (const sz of [-1, 1]) {
      battens.push(part(new THREE.BoxGeometry(1.14, 0.09, 0.06), M.woodDark(), [0, 0.55, sz * 0.56]));
    }
    for (const sx of [-1, 1]) {
      battens.push(part(new THREE.BoxGeometry(0.06, 0.09, 1.14), M.woodDark(), [sx * 0.56, 0.55, 0]));
    }
    return group(body, ...battens);
  },

  barrel: () => {
    // The belly is the whole point: a barrel is not a cylinder.
    const body = part(
      lathe([[0, 0], [0.42, 0], [0.44, 0.1], [0.52, 0.45], [0.52, 0.65], [0.44, 1.0], [0.42, 1.1], [0, 1.1]], 18),
      M.woodDark(),
    );
    const hoops = [0.16, 0.55, 0.94].map((y, i) => {
      const r = i === 1 ? 0.53 : 0.455;
      const h = part(lathe([[r, y - 0.045], [r + 0.015, y - 0.045], [r + 0.015, y + 0.045], [r, y + 0.045]], 18), M.metal());
      return h;
    });
    return group(body, ...hoops);
  },

  pallet: () => {
    const slats: THREE.Object3D[] = [];
    for (let level = 0; level < 3; level++) {
      const y = 0.06 + level * 0.16;
      for (const z of [-0.5, -0.17, 0.17, 0.5]) {
        slats.push(part(new THREE.BoxGeometry(1.2, 0.035, 0.16), M.woodPale(), [0, y + 0.05, z]));
      }
      for (const x of [-0.52, 0, 0.52]) {
        slats.push(part(new THREE.BoxGeometry(0.12, 0.09, 1.2), M.wood(), [x, y, 0]));
      }
    }
    return group(...slats);
  },

  lamp: () => {
    const base = part(lathe([[0.22, 0], [0.22, 0.12], [0.15, 0.2], [0.11, 0.3]], 12), M.metalDark());
    const column = part(lathe([[0.11, 0.3], [0.085, 3.4], [0.08, 4.1]], 10), M.metalDark());
    const arm = part(tube([[0, 4.05, 0], [0, 4.55, 0.25], [0, 4.62, 0.85], [0, 4.5, 1.2]], 0.06, 6), M.metalDark());
    const hood = part(lathe([[0, 4.52], [0.3, 4.4], [0.32, 4.3], [0.1, 4.3]], 12), M.metalDark());
    hood.position.z = 1.2;
    const bulb = part(new THREE.SphereGeometry(0.17, 12, 10), M.glass(), [0, 4.28, 1.2]);
    const light = new THREE.PointLight(0xffd9a0, 12, 26, 2);
    light.position.set(0, 4.2, 1.2);
    return group(base, column, arm, hood, bulb, light);
  },

  bench: () => {
    // Cast-iron end frames from a real extruded profile.
    const legProfile: [number, number][] = [
      [-0.28, 0], [0.28, 0], [0.28, 0.06], [0.06, 0.12],
      [0.06, 0.42], [0.3, 0.46], [0.3, 0.52], [-0.3, 0.52],
      [-0.3, 0.46], [-0.06, 0.42], [-0.06, 0.12], [-0.28, 0.06],
    ];
    const frame = extrude(legProfile, 0.05, 0.008);
    const legL = part(frame, M.metalDark(), [0, 0, -0.62]);
    const legR = part(frame, M.metalDark(), [0, 0, 0.62]);
    const seat = [-0.22, -0.02, 0.18].map((z) => part(new THREE.BoxGeometry(1.7, 0.05, 0.14), M.wood(), [0, 0.55, z]));
    const backPosts = [-0.62, 0.62].map((z) => {
      const p = part(new THREE.BoxGeometry(0.06, 0.6, 0.05), M.metalDark(), [-0.24, 0.82, z]);
      p.rotation.z = 0.22;
      return p;
    });
    const backSlats = [0.78, 0.96, 1.12].map((y, i) =>
      part(new THREE.BoxGeometry(1.7, 0.05, 0.12), M.wood(), [-0.3 - i * 0.05, y, 0]),
    );
    return group(legL, legR, ...seat, ...backPosts, ...backSlats);
  },

  picnicTable: () => {
    const top = [-0.28, -0.09, 0.1, 0.29].map((z) => part(new THREE.BoxGeometry(2.2, 0.06, 0.17), M.wood(), [0, 0.76, z]));
    const benches = [-0.78, 0.78].map((z) => part(new THREE.BoxGeometry(2.2, 0.06, 0.3), M.wood(), [0, 0.46, z]));
    const legs: THREE.Object3D[] = [];
    for (const x of [-0.85, 0.85]) {
      for (const s of [-1, 1]) {
        const leg = part(new THREE.BoxGeometry(0.09, 1.05, 0.09), M.woodDark(), [x, 0.42, s * 0.5]);
        leg.rotation.x = s * 0.55;
        legs.push(leg);
      }
      legs.push(part(new THREE.BoxGeometry(0.08, 0.07, 1.75), M.woodDark(), [x, 0.42, 0]));
    }
    return group(...top, ...benches, ...legs);
  },

  fence: () => {
    const posts = [-2, -1, 0, 1, 2].map((x) =>
      part(lathe([[0.075, 0], [0.075, 1.15], [0.055, 1.28], [0, 1.32]], 7), M.woodDark(), [x, 0, 0]),
    );
    const rails = [0.45, 0.95].map((y) => part(new THREE.BoxGeometry(4.4, 0.11, 0.05), M.wood(), [0, y, 0]));
    return group(...posts, ...rails);
  },

  barrier: () => {
    // A real jersey-barrier cross-section, extruded — not a box.
    const profile: [number, number][] = [
      [-0.3, 0], [0.3, 0], [0.3, 0.08], [0.13, 0.32], [0.09, 0.9],
      [-0.09, 0.9], [-0.13, 0.32], [-0.3, 0.08],
    ];
    const body = part(extrude(profile, 2.2), M.paint());
    const stripeA = part(new THREE.BoxGeometry(0.2, 0.34, 0.26), M.hazard(), [0, 0.55, -0.75]);
    const stripeB = part(new THREE.BoxGeometry(0.2, 0.34, 0.26), M.hazard(), [0, 0.55, 0.75]);
    return group(body, stripeA, stripeB);
  },

  bollard: () => {
    const post = part(lathe([[0.13, 0], [0.14, 0.06], [0.11, 0.12], [0.11, 0.86], [0.13, 0.92], [0.12, 1.0], [0, 1.04]], 14), M.metalDark());
    const band = part(lathe([[0.115, 0.62], [0.115, 0.76]], 14), M.reflector());
    return group(post, band);
  },

  planter: () => {
    const tub = part(lathe([[0, 0], [0.52, 0], [0.6, 0.1], [0.68, 0.62], [0.72, 0.7], [0.66, 0.72], [0.62, 0.66], [0.55, 0.12], [0, 0.1]], 16), M.stone());
    const soil = part(new THREE.CircleGeometry(0.6, 16), M.soil(), [0, 0.66, 0]);
    soil.rotation.x = -Math.PI / 2;
    const shrub = part(displace(new THREE.IcosahedronGeometry(0.48, 1), 13, 0.22, 4), M.foliage(), [0, 0.95, 0]);
    shrub.scale.set(1.1, 0.85, 1.1);
    return group(tub, soil, shrub);
  },

  signpost: () => {
    const post = part(lathe([[0.055, 0], [0.055, 2.35], [0, 2.42]], 8), M.metalDark());
    const plate = part(new THREE.BoxGeometry(1.05, 0.42, 0.035), M.paint(), [0.42, 2.0, 0]);
    const bracket = part(new THREE.BoxGeometry(0.32, 0.04, 0.04), M.metalDark(), [0.16, 2.18, 0]);
    return group(post, plate, bracket);
  },

  haybale: () => {
    const g = new THREE.CylinderGeometry(0.72, 0.72, 1.25, 18);
    const body = part(g, M.hay(), [0, 0.72, 0]);
    body.rotation.z = Math.PI / 2;
    const wraps = [-0.36, 0, 0.36].map((x) => {
      const w = part(new THREE.TorusGeometry(0.73, 0.018, 5, 18), M.rope(), [x, 0.72, 0]);
      w.rotation.y = Math.PI / 2;
      return w;
    });
    return group(body, ...wraps);
  },

  /* ---- small buildings ---- */
  watertower: () => {
    const tank = part(lathe([[0, 5.2], [1.5, 5.0], [1.7, 4.6], [1.7, 2.9], [1.4, 2.5], [0, 2.42]], 18), M.metal());
    const roofCap = part(new THREE.ConeGeometry(1.55, 0.6, 18), M.rust(), [0, 5.4, 0]);
    const legs: THREE.Object3D[] = [];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const leg = part(tube([[Math.cos(a) * 1.75, 0, Math.sin(a) * 1.75], [Math.cos(a) * 1.15, 2.6, Math.sin(a) * 1.15]], 0.1, 6), M.metalDark());
      legs.push(leg);
      const nb = (i + 1) % 4;
      const b = (nb / 4) * Math.PI * 2 + Math.PI / 4;
      legs.push(part(tube([[Math.cos(a) * 1.55, 0.9, Math.sin(a) * 1.55], [Math.cos(b) * 1.55, 0.9, Math.sin(b) * 1.55]], 0.045, 5), M.metalDark()));
      legs.push(part(tube([[Math.cos(a) * 1.3, 2.1, Math.sin(a) * 1.3], [Math.cos(b) * 1.3, 2.1, Math.sin(b) * 1.3]], 0.045, 5), M.metalDark()));
    }
    return group(tank, roofCap, ...legs);
  },

  silo: () => {
    const body = part(new THREE.CylinderGeometry(1.5, 1.5, 7, 20), M.metal(), [0, 3.5, 0]);
    const roof = part(new THREE.ConeGeometry(1.62, 1.5, 20), M.metalDark(), [0, 7.75, 0]);
    const ribs = [1.4, 3, 4.6, 6.2].map((y) => {
      const r = part(new THREE.TorusGeometry(1.52, 0.05, 5, 20), M.metalDark(), [0, y, 0]);
      r.rotation.x = Math.PI / 2;
      return r;
    });
    const ladder = part(new THREE.BoxGeometry(0.06, 7, 0.4), M.metalDark(), [1.55, 3.5, 0]);
    return group(body, roof, ...ribs, ladder);
  },

  shed: () => {
    const walls = part(new THREE.BoxGeometry(3, 2.1, 2.4), M.wood(), [0, 1.05, 0]);
    // A pitched roof from an extruded gable, so the ends read as a real roof.
    const roof = part(extrude([[-1.75, 0], [0, 0.85], [1.75, 0], [1.6, -0.12], [0, 0.62], [-1.6, -0.12]], 2.75), M.woodDark(), [0, 2.1, 0]);
    const door = part(new THREE.BoxGeometry(0.85, 1.6, 0.06), M.woodDark(), [-0.5, 0.8, 1.22]);
    const pane = part(new THREE.BoxGeometry(0.62, 0.55, 0.05), M.glass(), [0.75, 1.35, 1.22]);
    return group(walls, roof, door, pane);
  },
};

/* --------------------------------- cache --------------------------------- */

const templates = new Map<string, THREE.Object3D>();

/** Every prototype key this module can draw. Asserted against the catalogue. */
export const BUILT_PROTOS: readonly string[] = Object.keys(BUILDERS);

/** The fallback for a catalogue entry whose builder is missing. */
function placeholder(): THREE.Object3D {
  return group(part(new THREE.BoxGeometry(1, 1, 1), M.paint(), [0, 0.5, 0]));
}

/**
 * The shared template for `proto`, built once.
 *
 * Callers must **clone** rather than add this to the scene — the same template
 * cannot hang off two parents. `Object3D.clone()` copies the transform tree and
 * shares geometry and material, which is exactly the sharing we want.
 */
export function protoTemplate(proto: string): THREE.Object3D {
  let t = templates.get(proto);
  if (!t) {
    t = (BUILDERS[proto] ?? placeholder)();
    t.name = `proto:${proto}`;
    templates.set(proto, t);
  }
  return t;
}

/** A fresh scene-ready instance of `proto`, sharing the template's GPU resources. */
export const instantiateProto = (proto: string): THREE.Object3D => protoTemplate(proto).clone(true);
