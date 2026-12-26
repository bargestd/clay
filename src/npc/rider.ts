// The beach quads' riders (docs/worklog/quads-session.md; Quality.beachRides): two of Adam's grown people as the street has them (npc/humans, their
// own outfits' levels: a tee and baggy shorts, a vest and denim shorts), drawn by the drivers' own wrapper (driver.ts:
// the people's material given a person's record made from the vehicle's, and a pose in place of a clip), nothing of a
// person made here. The pose is baked: each body seated astride, feet on the boards, hands on the grips at seven turns
// of the bars (tools/npc/quadpose.mjs, npc/riders.bin), the two nearest blended as a driver's arms are.
//
// Who is drawn at which level is the simulation's (wasm/accra-sim out.rs H_RIDER): copies of the ridden quads' records,
// near to 13 or 20 m, middle to 12, 30, 46 or 70 by the preset, far to 260. A draw a sex a level when one is in view (six at
// most), and one a sex for their shadows. Off (beachRides 0): nothing fetched or made. Bytes: the two outfits (the near
// files on High and Ultra alone), the poses 12 kB.
import * as THREE from 'three';
import { fetchOutfit, humanGeometry, type HumansJson, type VehicleModels } from './assets';
import type { StreetHair } from '../hair/street';
import { driverGeometry, driverGlsl, driverMaterial, type DriverData, type RiderLook } from './driver';
import { B, N_MODEL } from './layout';
import { lifeWarm, vehicleRole } from './vehicleLook';

/** who rides: a man and a woman of Adam's, by their outfit */
const RIDERS = ['man-1.w.unisex-tee-crew.men-shorts-baggy', 'woman.w.unisex-vest.women-shorts-denim'] as const;
/** and their hairstyles (npc/hair2.json slots): 360 waves, a high bun: both cover the whole scalp in their scalp map, which
 *  is all there is of the hair past its cards (the braided top fade's, 5, is bare on the crown: bald from 20 m) */
const STYLE = [3, 9] as const;
/** the poses' turns of the bars (tools/npc/quadpose.mjs, driver.ts STEPS) and texels a pose */
const STEPS = 7, POSE_W = 55;

export interface QuadRiders {
  /** by sex, then level (near: null where the preset has none; middle, far) */
  levels: (THREE.InstancedBufferGeometry | null)[][];
  data: DriverData; look: RiderLook; bytes: number; download: number;
}

/** the riders' levels and poses (null: Adam's pack has not got them) */
export async function loadRiders(root: string, humans: HumansJson, quad: NonNullable<VehicleModels['quad']>, near: boolean, frames: number): Promise<QuadRiders | null> {
  const who = RIDERS.map((f) => humans.outfits.find((o) => o.file === f));
  if (!who[0] || !who[1]) return null;
  const [res, ...files] = await Promise.all([fetch(`${root}riders.bin`), ...who.map((o) => fetchOutfit(root, o!, near))]);
  if (!res.ok) return null;
  const poses = new Float32Array(await res.arrayBuffer());
  if (poses.length !== 2 * STEPS * POSE_W * 4) return null;
  let bytes = poses.byteLength, download = poses.byteLength;
  const levels = files.map((f, k) => {
    download += f.rest.byteLength + (f.near?.byteLength ?? 0);
    return [f.near, f.rest, f.rest].map((buf, l) => {
      if (!buf) return null;
      const g = humanGeometry(buf, who[k]!.lods[l]);
      const d = driverGeometry(g.geom, null, true);
      bytes += g.bytes + d.bytes;
      return d.body;
    });
  });
  const pose = new THREE.DataTexture(poses, POSE_W, 2 * STEPS, THREE.RGBAFormat, THREE.FloatType);
  pose.minFilter = pose.magFilter = THREE.NearestFilter;
  pose.generateMipmaps = false;
  pose.needsUpdate = true;
  const seat = new Float32Array(N_MODEL * 4);
  seat.set([...quad.json.saddle, 2], quad.m * 4);
  const data: DriverData = { pose, flat: new Float32Array(432), head: new Float32Array(8), seat, seat0: seat, json: { poses: {}, heads: {} }, wheels: [], steps: STEPS,
    fingers: null, fingerRest: { m: null, f: null }, first: quad.m };
  const look: RiderLook = { frames, skel: who.map((o) => humans.bodies[o!.body].skel), style: STYLE };
  return { levels, data, look, bytes, download };
}

/** each group they are drawn by: its geometry, its material (`person`: materials.ts peopleMaterial for a level, or for the
 *  shadow the far one casts), its batch and how many of them it spans */
export function riderGroups(r: QuadRiders, veh: VehicleModels, person: (level: number, cast: boolean) => THREE.Material, cast: boolean, alias: (g: THREE.BufferGeometry) => THREE.InstancedBufferGeometry,
  hair: { pack: StreetHair; mat: () => THREE.Material } | null):
  { name: string; geom: THREE.InstancedBufferGeometry; mat: THREE.Material; batch: number; span: number; cast?: boolean }[] {
  const out: ReturnType<typeof riderGroups> = [];
  r.levels.forEach((levels, sex) => {
    levels.forEach((geom, l) => {
      if (geom) out.push({ name: `rider${l}${sex}`, geom, mat: driverMaterial(person(l, false), r.data, sex, veh.cabin, r.look), batch: B.rider + sex * 3 + l, span: 1 });
    });
    if (cast) out.push({ name: `ridercast${sex}`, geom: alias(levels[2]!), mat: driverMaterial(person(2, true), r.data, sex, veh.cabin, r.look), batch: B.rider + sex * 3, span: 3, cast: true });
    // (their hair's cards, the light ones, over the near and the middle levels: gone by Quality.hairCards as the street's)
    const cards = hair && (hair.pack.light[STYLE[sex]] ?? hair.pack.geoms[STYLE[sex]]);
    if (hair && cards) out.push({ name: `riderhair${sex}`, geom: alias(cards), mat: riderHair(hair.mat(), r, sex, veh), batch: B.rider + sex * 3, span: 2 });
  });
  return out;
}

const LIST = /float lI = float\(gl_InstanceID\)[\s\S]*?lF = lifeAt\(lBase \+ 5\.0\);/;
const HAIR_SKIN = 'mat4 lSk = skin(lC, lD);';
/** The street's hair material `mat` (src/hair/street.ts hairMaterial) on a rider: the person's record from the quad's, the
 *  head bone's place from the baked pose, as driverMaterial does for the body */
function riderHair(mat: THREE.Material, r: QuadRiders, sex: number, veh: VehicleModels): THREE.Material {
  const prev = mat.onBeforeCompile.bind(mat), key = mat.customProgramCacheKey.bind(mat), d = r.data;
  mat.onBeforeCompile = (sh, g) => {
    prev(sh, g);
    Object.assign(sh.uniforms, { uDrvPose: { value: d.flat }, uDrvHead: { value: d.head }, uDrvPoses: { value: d.pose }, uSeat: { value: d.seat }, uRole: vehicleRole, uDrvSex: { value: sex },
      uBox: { value: veh.cabin.box }, uCabin: { value: veh.cabin.cabin }, uLifeWarm: lifeWarm });
    const v = sh.vertexShader;
    if (!LIST.test(v) || !v.includes(HAIR_SKIN) || !v.includes('void main() {')) {
      console.error('street life: the hair\'s shader has changed where the quads\' riders patch it; theirs is not drawn');
      sh.vertexShader = v.replace('void main() {', 'void main() { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return;');
      return;
    }
    sh.vertexShader = v.replace('void main() {', `${driverGlsl(d.steps, false, d.first, r.look)}\nvoid main() {`)
      .replace(LIST, /* glsl */ `float lBase = aStart + float(gl_InstanceID) * 3.0;
        vec4 lA, lB, lC, lD, lE, lF;
        bool lDrvHide;
        driverRecord(lifeAt(lBase), lifeAt(lBase + 1.0), lifeAt(lBase + 2.0), lA, lB, lC, lD, lE, lF, lDrvHide);`)
      .replace(HAIR_SKIN, 'mat4 lSk = lDrvHide ? mat4(0.0) : lDrvBone(4.0);');
  };
  mat.customProgramCacheKey = () => `${key()}-quadrider`;
  return mat;
}
