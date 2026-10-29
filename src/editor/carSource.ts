// A converted car's own materials, as its source file has them (Kobina, 25 Oct 2026: "the car paint material the cars
// come with is not available in the materials panel. make it such that the model's materials show up in the material
// panel for selection and application"), for the Look panel's first section (src/editor/ui/look/LookPanel.tsx `own`).
// The near level's file (public/data/v1/cars/<id>/<file>.glb) is read for its first mesh's primitives, each one's
// material and triangles: the packer merges them in that order (tools/npc/carpack.py read, merged), so the source's
// triangle ids are theirs in turn. Only the file's JSON is fetched (two range requests; the whole file where the server
// gives no ranges), once a file. What each became in the game is the packed near level's (its part, its colour), and
// materials the game draws alike are one look: every paint one (the car's own colour in the traffic), every glass one.
export interface SourceMaterial {
  /** its name in the file, and what is shown of it (the names' shared prefix and exporter suffixes dropped) */
  raw: string; name: string;
  /** its source triangles: [first id, count] runs */
  runs: [number, number][];
  textured: boolean;
}

const cache = new Map<string, Promise<SourceMaterial[]>>();

/** the materials of the glb at `url`, in the packer's order (cached by url) */
export function sourceMaterials(url: string): Promise<SourceMaterial[]> {
  let p = cache.get(url);
  if (!p) {
    p = readJson(url).then(materialsOf);
    p.catch(() => cache.delete(url));
    if (cache.size > 24) cache.delete(cache.keys().next().value!);
    cache.set(url, p);
  }
  return p;
}

interface Gltf {
  nodes?: { mesh?: number }[];
  meshes?: { primitives: { indices?: number; material?: number }[] }[];
  materials?: { name?: string; pbrMetallicRoughness?: { baseColorTexture?: unknown } }[];
  accessors?: { count: number }[];
}

/** a glb's JSON chunk: its header first (where its length is), then the chunk */
async function readJson(url: string): Promise<Gltf> {
  const head = await fetch(url, { headers: { Range: 'bytes=0-19' } });
  if (!head.ok) throw new Error(`${url}: ${head.status}`);
  let buf = new Uint8Array(await head.arrayBuffer());
  const dv = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (buf.length < 20 || dv(buf).getUint32(0, true) !== 0x46546c67) throw new Error(`${url}: not a glb`);
  const len = dv(buf).getUint32(12, true);
  if (head.status === 206) {
    const body = await fetch(url, { headers: { Range: `bytes=20-${19 + len}` } });
    buf = new Uint8Array(await body.arrayBuffer());
    if (body.status !== 206) buf = buf.subarray(20, 20 + len);
  } else buf = buf.subarray(20, 20 + len);
  return JSON.parse(new TextDecoder().decode(buf)) as Gltf;
}

function materialsOf(j: Gltf): SourceMaterial[] {
  const node = j.nodes?.find((x) => x.mesh !== undefined);
  const prims = node ? j.meshes?.[node.mesh!]?.primitives ?? [] : [];
  const byMat = new Map<number, SourceMaterial>();
  let at = 0;
  for (const p of prims) {
    const n = Math.floor((p.indices !== undefined ? j.accessors?.[p.indices]?.count ?? 0 : 0) / 3), k = p.material ?? -1;
    let m = byMat.get(k);
    if (!m) {
      const mat = k >= 0 ? j.materials?.[k] : undefined;
      m = { raw: mat?.name ?? '', name: '', runs: [], textured: !!mat?.pbrMetallicRoughness?.baseColorTexture };
      byMat.set(k, m);
    }
    if (n) m.runs.push([at, n]);
    at += n;
  }
  const out = [...byMat.values()].filter((m) => m.runs.length);
  // (shown without what every name shares, as "_2017_Toyota_Voxy_GR-S_" or "W222 - ", and the exporters' tails)
  const tidy = (s: string) => s.replace(/_+native_UV_glTF_+/g, ' ').replace(/_*binding_[0-9a-f]{8,}/g, '').replace(/\.\d{3}$/, '');
  const names = out.map((m) => tidy(m.raw));
  let pre = names.length > 1 ? names.reduce((a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return a.slice(0, i); }) : '';
  pre = pre.slice(0, Math.max(pre.search(/[ _-][^ _-]*$/), 0) + 1);
  if (pre.length < 3) pre = '';
  out.forEach((m, i) => { m.name = names[i].slice(pre.length).replace(/[_\s]+/g, ' ').replace(/^[\s.-]+|[\s.-]+$/g, '') || m.raw || 'Unnamed'; });
  return out;
}

/** a look of the model as the game draws it: a material, or several drawn alike, with the part they became and their
 *  colour (sRGB) as packed */
export interface ModelLook { key: string; name: string; names: string[]; part: number; rgb: [number, number, number]; tris: number; runs: [number, number][]; textured: boolean }

/** the materials as the game draws them (`part`, `rgb`: each source triangle's as packed, three bytes a triangle): each its
 *  triangles' commonest part and their mean colour; those drawn alike as one look (every paint, every glass; otherwise a
 *  part and a colour within 12 of 255), the largest first */
export function modelLooks(mats: readonly SourceMaterial[], part: Uint8Array, rgb: Uint8Array): ModelLook[] {
  const looks = new Map<string, ModelLook>();
  const sized = mats.map((m) => ({ m, n: m.runs.reduce((a, r) => a + r[1], 0) })).sort((a, b) => b.n - a.n);
  for (const { m, n } of sized) {
    const count = new Uint32Array(32);
    for (const [a, c] of m.runs) for (let t = a; t < a + c && t < part.length; t++) count[part[t] & 31]++;
    const p = count.indexOf(Math.max(...count));
    const sum = [0, 0, 0];
    let k = 0;
    for (const [a, c] of m.runs) for (let t = a; t < a + c && t < part.length; t++) if ((part[t] & 31) === p) { sum[0] += rgb[t * 3]; sum[1] += rgb[t * 3 + 1]; sum[2] += rgb[t * 3 + 2]; k++; }
    if (!k) continue;
    const c = sum.map((x) => Math.round(x / k)) as [number, number, number];
    const key = p === 1 || p === 24 || p === 3 ? `p${p}` : `p${p}:${c.map((x) => Math.round(x / 12)).join(',')}`;
    const had = looks.get(key);
    if (had) { had.names.push(m.raw || m.name); had.tris += n; had.runs.push(...m.runs); had.textured ||= m.textured; continue; }
    looks.set(key, { key, name: m.name, names: [m.raw || m.name], part: p, rgb: c, tris: n, runs: [...m.runs], textured: m.textured });
  }
  return [...looks.values()];
}

/** a name that says nothing of what it is ("Material.004", "Color_D05", "Index_0_1", "images1") */
export const nameless = (s: string): boolean => /^(materials?|mat|colou?r|index|default|unnamed|object|mesh|surface|images?|lambert|phong|standard|m)?[\s\d._#-]*[a-z]?[\s\d._-]*$/i.test(s.trim());

/** a colour in a word or two (sRGB bytes): black to white for the greys, else its hue (dark or light where it is) */
export function colourWord([r, g, b]: readonly number[]): string {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 510, s = mx === mn ? 0 : (mx - mn) / (255 - Math.abs(mx + mn - 255));
  if (s < 0.2 || mx < 36) return l < 0.12 ? 'black' : l < 0.3 ? 'dark grey' : l < 0.6 ? 'grey' : l < 0.86 ? 'light grey' : 'white';
  const d = mx - mn, h = (mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60;
  const hue = h < 15 || h >= 340 ? 'red' : h < 45 ? (l < 0.4 ? 'brown' : 'orange') : h < 70 ? 'yellow' : h < 160 ? 'green' : h < 200 ? 'teal' : h < 255 ? 'blue' : h < 290 ? 'purple' : 'pink';
  return l < 0.25 ? `dark ${hue}` : l > 0.78 ? `light ${hue}` : hue;
}

/** a look's triangles as a set test (by source id) */
export function inRuns(runs: readonly [number, number][]): (t: number) => boolean {
  const s = [...runs].sort((a, b) => a[0] - b[0]);
  return (t) => {
    let lo = 0, hi = s.length - 1;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (t < s[m][0]) hi = m - 1; else if (t >= s[m][0] + s[m][1]) lo = m + 1; else return true; }
    return false;
  };
}
