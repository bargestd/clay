// A holed canoe shot from every side, the same way every time, on the shore's page with the real sea
// (playground/shore.html?q=<preset>&hold=1&ui=0&wash=2). In the page:
//   const b = await import('/tools/shore/boatshots.ts'); await b.lay({ load: 400 }, [{ along: 0.5, round: 40 }]); await b.round('bo_', ['side', 'hole'])
import * as THREE from 'three';
/* eslint-disable @typescript-eslint/no-explicit-any */
const s = () => (window as any).__shore;
/** the camera at world (x, y up, z), looking at another place */
export function eye(from: THREE.Vector3, to: THREE.Vector3): void {
  const S = s(), d = to.clone().sub(from), h = S.ground.heightAt(from.x, -from.z);
  S.look(from.x, -from.z, from.y - h, (Math.atan2(d.x, -d.z) * 180) / Math.PI, (Math.atan2(d.y, Math.hypot(d.x, d.z)) * 180) / Math.PI);
}
export async function lay(boat: object, holes: object[], out = 26, turn = 0, n = 0, asset?: string): Promise<void> { await s().boats([{ along: 0, out, turn, n, asset, boat, holes }]); }
/** her own frame now: middle at the rail's height, ahead (to the bow) and to the side the first hole is on */
export function her(id = 'boat0', round = 40): { mid: THREE.Vector3; fore: THREE.Vector3; side: THREE.Vector3 } {
  const F = s().floods, bow = F.spot(id, 0.06, 20).at, aft = F.spot(id, 0.94, 20).at, bow2 = F.spot(id, 0.06, 160).at, aft2 = F.spot(id, 0.94, 160).at;
  const mid = bow.clone().add(aft).add(bow2).add(aft2).multiplyScalar(0.25), fore = bow.clone().add(bow2).sub(aft).sub(aft2).setY(0).normalize();
  const side = F.spot(id, 0.5, round).out.clone().setY(0).normalize();
  return { mid, fore, side };
}
const VIEWS: Record<string, (h: ReturnType<typeof her>, hole: { at: THREE.Vector3; out: THREE.Vector3 } | null) => [THREE.Vector3, THREE.Vector3]> = {
  side: (h) => [h.mid.clone().addScaledVector(h.side, 11).add(new THREE.Vector3(0, 1.4, 0)), h.mid],
  back: (h) => [h.mid.clone().addScaledVector(h.side, -11).add(new THREE.Vector3(0, 1.4, 0)), h.mid],
  bow: (h) => [h.mid.clone().addScaledVector(h.fore, 13).addScaledVector(h.side, 3).add(new THREE.Vector3(0, 1.6, 0)), h.mid],
  stern: (h) => [h.mid.clone().addScaledVector(h.fore, -13).addScaledVector(h.side, 3).add(new THREE.Vector3(0, 1.6, 0)), h.mid],
  high: (h) => [h.mid.clone().addScaledVector(h.side, 7).addScaledVector(h.fore, -5).add(new THREE.Vector3(0, 7, 0)), h.mid],
  top: (h) => [h.mid.clone().add(new THREE.Vector3(0.01, 16, 0.01)), h.mid],
  low: (h) => [h.mid.clone().addScaledVector(h.side, 5).addScaledVector(h.fore, 3).add(new THREE.Vector3(0, 0.1, 0)), h.mid],
  inside: (h) => [h.mid.clone().addScaledVector(h.fore, -4.5).add(new THREE.Vector3(0, 1.3, 0)), h.mid.clone().addScaledVector(h.fore, 3).add(new THREE.Vector3(0, -0.5, 0))],
  far: (h) => [h.mid.clone().addScaledVector(h.side, 60).add(new THREE.Vector3(0, 6, 0)), h.mid],
  hole: (h, o) => [o!.at.clone().addScaledVector(o!.out, 1.6).add(new THREE.Vector3(0, 0.7, 0)), o!.at],
  within: (h, o) => [o!.at.clone().addScaledVector(h.side, -0.75).addScaledVector(h.fore, -1.1).add(new THREE.Vector3(0, 0.95, 0)), o!.at],
};
export async function round(pre: string, which: string[] = Object.keys(VIEWS), hole: { along: number; round: number } | null = null): Promise<string[]> {
  const S = s(), got: string[] = [];
  for (const w of which) {
    if ((w === 'hole' || w === 'within') && !hole) continue;
    const h = her('boat0', hole?.round ?? 40);
    eye(...VIEWS[w](h, hole ? S.floods.spot('boat0', hole.along, hole.round) : null));
    await S.play(0.15);
    got.push(await S.shot(pre + w));
  }
  return got;
}
/** seconds go by, up to `most`, until she is in `state` (src/shore/boats.ts HOW); her numbers then */
export async function until(state: number, most: number): Promise<object | null> {
  const S = s();
  for (let t = 0; t < most && (S.floods.how('boat0')?.state ?? 0) !== state; t += 1) await S.play(1);
  return S.floods.how('boat0');
}
