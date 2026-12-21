// Reader for the pipeline's binary container (pipeline/accra_pipeline/pack.py: container()).
//   "ACR1" | u32 header length | header JSON | pad to 8 | sections (8-byte aligned)
// Files ship gzip-compressed; we decompress with the native DecompressionStream (M0 A/B: gzip vs zstd/brotli).

export type DType = 'u8' | 'i8' | 'u16' | 'i16' | 'u32' | 'i32' | 'f32';
export type TypedArray = Uint8Array | Int8Array | Uint16Array | Int16Array | Uint32Array | Int32Array | Float32Array;

interface SectionInfo { offset: number; length: number; dtype: DType; count: number }

const CTORS = {
  u8: Uint8Array, i8: Int8Array, u16: Uint16Array, i16: Int16Array, u32: Uint32Array, i32: Int32Array, f32: Float32Array,
} as const;

export class Container {
  readonly meta: Record<string, unknown>;
  private readonly sections: Record<string, SectionInfo>;
  private readonly base: number;

  constructor(readonly buffer: ArrayBuffer) {
    const dv = new DataView(buffer);
    if (dv.getUint32(0, true) !== 0x31524341) throw new Error('not an ACR1 container'); // 'ACR1'
    const hlen = dv.getUint32(4, true);
    const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 8, hlen))) as Record<string, unknown>;
    this.sections = header.sections as Record<string, SectionInfo>;
    delete header.sections;
    this.meta = header;
    this.base = 8 + hlen + ((8 - ((8 + hlen) % 8)) % 8);
  }

  has(name: string): boolean {
    return name in this.sections;
  }

  /** a section's type, or null where there is none */
  dtype(name: string): DType | null {
    return this.sections[name]?.dtype ?? null;
  }

  u8(name: string): Uint8Array { return this.get(name, 'u8') as Uint8Array; }
  i8(name: string): Int8Array { return this.get(name, 'i8') as Int8Array; }
  u16(name: string): Uint16Array { return this.get(name, 'u16') as Uint16Array; }
  u32(name: string): Uint32Array { return this.get(name, 'u32') as Uint32Array; }
  i16(name: string): Int16Array { return this.get(name, 'i16') as Int16Array; }
  i32(name: string): Int32Array { return this.get(name, 'i32') as Int32Array; }
  f32(name: string): Float32Array { return this.get(name, 'f32') as Float32Array; }

  private get(name: string, expect: DType): TypedArray {
    const s = this.sections[name];
    if (!s) throw new Error(`missing section ${name}`);
    if (s.dtype !== expect) throw new Error(`section ${name} is ${s.dtype}, expected ${expect}`);
    return new CTORS[s.dtype](this.buffer, this.base + s.offset, s.count);
  }
}

/** Fetch a container; accepts gzip bodies (our files) and already-decoded ones (hosts that set Content-Encoding). */
export async function fetchContainer(url: string, signal?: AbortSignal): Promise<{ container: Container; bytes: number }> {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  const raw = await res.arrayBuffer();
  const head = new Uint8Array(raw, 0, 2);
  if (head[0] === 0x1f && head[1] === 0x8b) {
    const stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'));
    return { container: new Container(await new Response(stream).arrayBuffer()), bytes: raw.byteLength };
  }
  return { container: new Container(raw), bytes: raw.byteLength };
}

/** Decode a polyline set written by pack.py encode_lines(): int16 deltas split into byte planes. */
export function decodeLines(c: Container, prefix: string, unit: number): { len: Uint32Array; xy: Float64Array; first: Uint32Array } {
  const len = c.u32(`${prefix}_len`);
  const start = c.i32(`${prefix}_start`);
  const lo = c.u8(`${prefix}_dlo`), hi = c.u8(`${prefix}_dhi`);
  let total = 0;
  const first = new Uint32Array(len.length);
  for (let i = 0; i < len.length; i++) { first[i] = total; total += len[i]; }
  const xy = new Float64Array(total * 2);
  let d = 0;
  for (let i = 0; i < len.length; i++) {
    let x = start[2 * i], y = start[2 * i + 1];
    let o = first[i] * 2;
    xy[o++] = x * unit; xy[o++] = y * unit;
    for (let k = 1; k < len[i]; k++) {
      x += ((hi[d] << 24) >> 16) | lo[d]; d++;
      y += ((hi[d] << 24) >> 16) | lo[d]; d++;
      xy[o++] = x * unit; xy[o++] = y * unit;
    }
  }
  return { len, xy, first };
}
