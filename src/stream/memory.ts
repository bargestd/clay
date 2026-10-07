// GPU memory estimate: WebGL can't report it, so every allocation we make is registered here (perf overlay).
export class MemoryTracker {
  private bytes = new Map<string, number>();

  add(kind: string, n: number): void {
    this.bytes.set(kind, (this.bytes.get(kind) ?? 0) + n);
  }

  remove(kind: string, n: number): void {
    this.bytes.set(kind, (this.bytes.get(kind) ?? 0) - n);
  }

  total(): number {
    let t = 0;
    for (const v of this.bytes.values()) t += v;
    return t;
  }

  byKind(): Record<string, number> {
    return Object.fromEntries(this.bytes);
  }
}

export const memory = new MemoryTracker();

export function textureBytes(w: number, h: number, mips = true, bpp = 4): number {
  return Math.round(w * h * bpp * (mips ? 4 / 3 : 1));
}
