// Place labels, ported from the reference viewer: a pool of DOM labels, projected and de-overlapped every other frame.
import * as THREE from 'three';
import type { Place } from '../data/manifest';
import type { TerrainSampler } from '../gen/terrainSampler';

interface P { n: string; t: number; X: number; Y: number; Z: number }

const MAXD: Record<number, number> = { 0: 7000, 1: 2600, 3: 2600 };
const POOL = 30;

export class Labels {
  private places: P[];
  private pool: HTMLDivElement[] = [];
  private readonly v = new THREE.Vector3();
  visible = true;

  constructor(root: HTMLElement, places: Place[], terrain: TerrainSampler) {
    this.places = places.filter((p) => p.t !== 2).map((p) => ({
      n: p.n, t: p.t, X: p.x, Z: -p.y, Y: Math.max(terrain.heightAt(p.x, p.y), 0) + (p.t === 3 ? 45 : 70),
    }));
    for (let i = 0; i < POOL; i++) {
      const d = document.createElement('div');
      d.className = 'lbl';
      root.appendChild(d);
      this.pool.push(d);
    }
  }

  /** agl: camera height above ground; area names fade out below ~110 m (they float over the street otherwise) */
  update(camera: THREE.PerspectiveCamera, agl = 1000): void {
    const fade = Math.min(1, Math.max(0, (agl - 35) / 75));
    if (!this.visible || fade <= 0) { for (const el of this.pool) el.style.display = 'none'; return; }
    const cam = camera.position, W = innerWidth, H = innerHeight;
    const cands: { p: P; d: number; sx: number; sy: number }[] = [];
    for (const p of this.places) {
      const d = Math.hypot(p.X - cam.x, p.Z - cam.z);
      if (d > MAXD[p.t] || d < 40) continue;
      this.v.set(p.X, p.Y, p.Z).project(camera);
      if (this.v.z > 1 || this.v.x < -1.05 || this.v.x > 1.05 || this.v.y < -1.05 || this.v.y > 1.05) continue;
      cands.push({ p, d, sx: ((this.v.x + 1) / 2) * W, sy: ((1 - this.v.y) / 2) * H });
    }
    const rank = (t: number) => (t === 0 ? 0 : t === 3 ? 1 : 2);
    cands.sort((a, b) => rank(a.p.t) - rank(b.p.t) || a.d - b.d);
    const placed: number[][] = [];
    let used = 0;
    for (const c of cands) {
      if (used >= POOL) break;
      const w = c.p.n.length * (c.p.t === 0 ? 9.5 : 7) + 14, h = 20;
      const box = [c.sx - w / 2, c.sy - h, c.sx + w / 2, c.sy];
      if (placed.some((q) => box[0] < q[2] && box[2] > q[0] && box[1] < q[3] && box[3] > q[1])) continue;
      placed.push(box);
      const el = this.pool[used++];
      if (el.textContent !== c.p.n) el.textContent = c.p.n;
      el.className = 'lbl t' + c.p.t;
      el.style.display = 'block';
      el.style.opacity = String(Math.min(1, (MAXD[c.p.t] - c.d) / 600) * fade);
      el.style.transform = `translate(${c.sx.toFixed(1)}px, ${c.sy.toFixed(1)}px) translate(-50%, -100%)`;
    }
    for (let i = used; i < POOL; i++) this.pool[i].style.display = 'none';
  }

  nearestArea(x: number, z: number): string | null {
    let best: P | null = null, bd = 1e9;
    for (const p of this.places) {
      if (p.t === 3) continue;
      const d = Math.hypot(p.X - x, p.Z - z) * (p.t === 0 ? 0.8 : 1);
      if (d < bd) { bd = d; best = p; }
    }
    return best && bd < 2200 ? best.n : null;
  }
}
