import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { ARM_RANGE, RIDE_RANGE } from '../hair/swing';
import type { HairSystem } from '../render/HairSystem';

/**
 * Engine-agnostic export: every LOD as its own mesh with standard attributes
 * (position, normal, tangent, uv) plus the hair data channels as custom attributes
 * (_ROOT_TIP, _CARD_RANDOM, _AO, _ACROSS), and the strand mask as the alpha map of a
 * standard material, so the cards drop into Unreal, Unity or Blender. Short hair on the
 * scalp, the face's hair and the coat of an afro go along as cards too (`_fine_LOD0..3`:
 * the cards that stand in for their strands, with `_OWN_COLOR` where a part has a colour
 * of its own), an afro's body as a plain mesh under them, and the strands themselves as
 * lines, one node per kind, in its own colour: guides to grow hair from in an engine
 * that has strand hair. Cards also carry their gravity response (hair/swing.ts), in
 * metres: `_SWING` (the arm the line of a vertex's strand swings on, and the share of
 * gravity's turn it takes), `_SWING_HELD` (the same while the head holds the hair up) and
 * `_RIDE` (where the vertex sits from that line, and how much of the arm's turn the
 * strand's own direction takes), so an engine can make the hair hang as the viewer does.
 */
export async function exportGltf(hair: HairSystem, mask: THREE.Texture) {
  const style = hair.style;
  if (!style) return;
  const root = new THREE.Group();
  root.name = style.name;
  const material = new THREE.MeshStandardMaterial({ name: `${style.id}-hair`, alphaMap: mask, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.6 });
  /** A card mesh as a standard one: normals, tangents and UVs, the hair's channels as custom attributes. */
  const cardMesh = (src: THREE.BufferGeometry, indices: number, name: string) => {
    const g = new THREE.BufferGeometry();
    const vc = src.getAttribute('position').count;
    g.setAttribute('position', src.getAttribute('position').clone());
    const n = src.getAttribute('hNormal'), t = src.getAttribute('hTangent'), d = src.getAttribute('hData');
    const normal = new Float32Array(vc * 3), tangent = new Float32Array(vc * 4);
    const rootTip = new Float32Array(vc), random = new Float32Array(vc), ao = new Float32Array(vc), across = new Float32Array(vc);
    for (let v = 0; v < vc; v++) {
      const nv = new THREE.Vector3(n.getX(v), n.getY(v), n.getZ(v)).normalize();
      normal.set([nv.x, nv.y, nv.z], v * 3);
      const tv = new THREE.Vector3(t.getX(v), t.getY(v), t.getZ(v)).normalize();
      tangent.set([tv.x, tv.y, tv.z, 1], v * 4);
      rootTip[v] = d.getX(v);
      random[v] = d.getY(v);
      ao[v] = d.getZ(v);
      across[v] = d.getW(v);
    }
    g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    g.setAttribute('tangent', new THREE.BufferAttribute(tangent, 4));
    g.setAttribute('uv', src.getAttribute('uv').clone());
    g.setAttribute('_root_tip', new THREE.BufferAttribute(rootTip, 1));
    g.setAttribute('_card_random', new THREE.BufferAttribute(random, 1));
    g.setAttribute('_ao', new THREE.BufferAttribute(ao, 1));
    g.setAttribute('_across', new THREE.BufferAttribute(across, 1));
    // Gravity response, in metres and plain shares (the viewer's own buffers hold them as 16-bit numbers).
    const sw = src.getAttribute('hSwing'), held = src.getAttribute('hHeld'), ride = src.getAttribute('hRide');
    if (sw && held && ride) {
      const pack = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, range: number, last: number) => {
        const out = new Float32Array(vc * 4);
        for (let v = 0; v < vc; v++) out.set([a.getX(v) * range, a.getY(v) * range, a.getZ(v) * range, a.getW(v) * last], v * 4);
        return new THREE.BufferAttribute(out, 4);
      };
      g.setAttribute('_swing', pack(sw, ARM_RANGE, 1));
      g.setAttribute('_swing_held', pack(held, ARM_RANGE, 1));
      g.setAttribute('_ride', pack(ride, RIDE_RANGE, 2));
    }
    // How far each vertex stays with the shoulders when the head turns on them, 0..1.
    const rest = src.getAttribute('hRest');
    if (rest) {
      const out = new Float32Array(vc);
      for (let v = 0; v < vc; v++) out[v] = rest.getX(v);
      g.setAttribute('_rest', new THREE.BufferAttribute(out, 1));
    }
    // A colour of the card's own (a beard's, the brows'), where it has one: white elsewhere, to multiply the hair's.
    const tint = src.getAttribute('hTint');
    if (tint) {
      const color = new Float32Array(vc * 4);
      for (let v = 0; v < vc; v++) {
        const own = tint.getW(v) > 0.75;
        color.set(own ? [tint.getX(v) ** 2, tint.getY(v) ** 2, tint.getZ(v) ** 2, 1] : [1, 1, 1, 0], v * 4);
      }
      g.setAttribute('_own_color', new THREE.BufferAttribute(color, 4));
    }
    const index = src.getIndex()!;
    g.setIndex(new THREE.BufferAttribute(index.array.slice(0, indices), 1));
    const mesh = new THREE.Mesh(g, material);
    mesh.name = name;
    root.add(mesh);
  };
  const lodGeoms = (hair as unknown as { lods: Array<{ opaque: THREE.BufferGeometry; indicesPerOrder: number }> }).lods;
  lodGeoms.forEach((l, i) => {
    if (l.indicesPerOrder > 0) cardMesh(l.opaque, l.indicesPerOrder, `${style.id}_LOD${i}`);
  });
  // The cards that stand in for short hair, the face's hair and an afro's coat, and the afro's body under them.
  const standIns = hair.exportStandIns();
  standIns.lods.forEach((l, i) => {
    const count = l.geometry.getIndex()?.count ?? 0;
    if (l.cards > 0 && count > 0) cardMesh(l.geometry, count, `${style.id}_fine_LOD${i}`);
  });
  if (standIns.body) {
    const b = standIns.body, g = new THREE.BufferGeometry();
    g.setAttribute('position', b.getAttribute('position').clone());
    g.setAttribute('normal', b.getAttribute('normal').clone());
    g.setIndex(b.getIndex()!.clone());
    const body = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ name: `${style.id}-body`, color: 0x0d0906, roughness: 0.95, side: THREE.DoubleSide }));
    body.name = `${style.id}_body`;
    root.add(body);
  }
  for (const s of hair.exportStrands()) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(s.positions, 3));
    g.setIndex(new THREE.BufferAttribute(s.index, 1));
    const lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ name: `${s.name}-strands`, color: new THREE.Color().setRGB(s.color[0], s.color[1], s.color[2]) }));
    lines.name = `strands_${s.name}`;
    lines.userData = { strands: s.strands };
    root.add(lines);
  }
  const result = await new GLTFExporter().parseAsync(root, { binary: true });
  const blob = new Blob([result as ArrayBuffer], { type: 'model/gltf-binary' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${style.id}.glb`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
