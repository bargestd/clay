// What is saved: the result as a GLB (triangles, tangents, the baked textures inside), as an OBJ (the quads kept as
// quads, with UVs and normals: for a modelling program), and each baked texture as a PNG.
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import type { MapsAnswer, MeshAnswer } from './protocol';

export function download(blob: Blob, name: string): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

export async function glbBlob(mesh: THREE.Mesh): Promise<Blob> {
  const scene = new THREE.Scene();
  scene.add(mesh);
  const out = await new GLTFExporter().parseAsync(scene, { binary: true, maxTextureSize: 8192 });
  scene.remove(mesh);
  return new Blob([out as ArrayBuffer], { type: 'model/gltf-binary' });
}

export function objBlob(m: MeshAnswer, name: string): Blob {
  const out: string[] = [`# ${name}: ${m.stats.quads} quads, ${m.stats.tris} triangles`, `o ${name}`];
  const f = (x: number): string => (+x.toFixed(6)).toString();
  for (let i = 0; i < m.positions.length; i += 3) out.push(`v ${f(m.positions[i])} ${f(m.positions[i + 1])} ${f(m.positions[i + 2])}`);
  // (OBJ counts v from the bottom of the image)
  for (let i = 0; i < m.uvs.length; i += 2) out.push(`vt ${f(m.uvs[i])} ${f(1 - m.uvs[i + 1])}`);
  for (let i = 0; i < m.normals.length; i += 3) out.push(`vn ${f(m.normals[i])} ${f(m.normals[i + 1])} ${f(m.normals[i + 2])}`);
  for (let i = 0; i < m.faces.length; i += 4) {
    let line = 'f';
    for (let k = 0; k < 4; k++) {
      const v = m.faces[i + k];
      if (v !== 0xffffffff) line += ` ${v + 1}/${v + 1}/${v + 1}`;
    }
    out.push(line);
  }
  return new Blob([out.join('\n'), '\n'], { type: 'text/plain' });
}

/** RGBA bytes onto a canvas (row 0 at the top) */
export function paint(canvas: HTMLCanvasElement, data: Uint8Array, size: number, opaque = false): void {
  canvas.width = canvas.height = size;
  const img = new ImageData(new Uint8ClampedArray(data), size, size);
  if (opaque) for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255;
  canvas.getContext('2d')!.putImageData(img, 0, 0);
}

export function pngBlob(data: Uint8Array, size: number): Promise<Blob> {
  const c = document.createElement('canvas');
  paint(c, data, size);
  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('could not encode the image'))), 'image/png'));
}

export async function saveTextures(m: MapsAnswer, name: string): Promise<void> {
  const maps: [string, Uint8Array | null][] = [['basecolor', m.color], ['normal', m.normal], ['orm', m.orm], ['emissive', m.emissive]];
  for (const [kind, data] of maps) {
    if (!data) continue;
    download(await pngBlob(data, m.size), `${name}_${kind}.png`);
    // (a browser asked for several downloads at once drops some)
    await new Promise((r) => setTimeout(r, 250));
  }
}
