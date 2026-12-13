// Joint limits by age and sex (PROMPT §5.4, ADR-0013): how far each of the street rig's joints turns, so a baby's
// range differs from an elderly person's. A limit is a range of each of a bone's three turns as Clay's pose keeps them
// (src/npc/pose.ts: degrees about X, Y, Z of the body, its left, up and forward, applied Z·Y·X; the left side's; the
// right's mirrored, Y and Z the other way). The turns' signs are Clay's controls': the shoulder's and the hip's
// flexion are −X, the elbow's −X, the knee's +X, the ankle's plantar flexion +X, the wrist's flexion +Z, a turn out +Y.
//
// The numbers:
// - **Measured by age and sex** (Soucie et al., "Range of motion measurements: reference values and a database for
//   comparison studies", Haemophilia 2011, the CDC's Joint Range of Motion Study: 674 people, ages 2 to 69, table at
//   archive.cdc.gov/www_cdc_gov/ncbddd/jointrom): shoulder flexion, elbow flexion and extension, supination,
//   pronation, hip flexion and extension, knee flexion and extension, ankle dorsiflexion and plantar flexion. Its
//   four groups (2–8, 9–19, 20–44, 45–69) stand at their middles (5, 14, 32, 57); between them linear, past 57 the
//   32 to 57 slope carried on (an extrapolation to 90).
// - **A newborn's** hips and knees lack full extension and its ankles dorsiflex far (Waugh et al., "Measurement of
//   selected hip, knee, and ankle joint motions in newborns", Phys Ther 1983: every infant but one; plantar flexion
//   limited); the hip's lack is about 10° at nine months and 3° at two years. Our anchors: hip extension −28° at
//   birth, knee −15°, dorsiflexion 60°, plantar flexion 30°, to the 2–8 group's by five.
// - **The rest** are the adult norms clinicians use (AAOS; Greene & Heckman, "The Clinical Measurement of Joint
//   Motion", 1994): shoulder extension 60, abduction 180, rotation 70 in and 90 out; wrist 80 and 70, 20 and 30; hip
//   abduction 45, adduction 30, rotation 45 each way; ankle inversion 35, eversion 15; the trunk 80 forward, 25 back,
//   35 aside, 45 round; the neck 50 forward, 60 back, 45 aside, 80 round. Their change with age is ours, an estimate
//   in the measured joints' direction: a child's 6 % more, 30's as given, 80's 12 % less (the neck's 20 %, the
//   trunk's 30 %: Youdas et al., Phys Ther 1992, found every cervical range falling with age and women's greater).
import { B, BONES, type Bone, type V3 } from '../../npc/pose';

export type Range = [number, number];
/** a bone's ranges about X, Y, Z (degrees, the left side's) */
export interface BoneLimits { x: Range; y: Range; z: Range }
export type Limits = Partial<Record<Bone, BoneLimits>>;

/** the measured ranges: [male, female] at the four groups' middles */
const GROUP_AGES = [5, 14, 32, 57];
const SOUCIE: Record<string, [number, number][]> = {
  shoulderFlex: [[177.8, 178.6], [170.9, 171.8], [168.8, 172.0], [164.0, 168.1]],
  elbowFlex: [[151.4, 152.9], [148.3, 149.7], [144.6, 150.0], [143.5, 148.3]],
  elbowExt: [[2.2, 6.8], [5.3, 6.4], [0.8, 4.7], [-0.7, 3.6]],
  supination: [[86.4, 93.7], [87.8, 90.0], [85.0, 90.6], [82.4, 87.2]],
  pronation: [[79.6, 84.6], [79.8, 81.2], [76.9, 82.0], [77.7, 80.8]],
  hipFlex: [[131.1, 140.8], [135.2, 134.9], [130.4, 133.8], [127.2, 130.8]],
  hipExt: [[28.3, 26.2], [18.2, 20.5], [17.4, 18.1], [13.5, 16.7]],
  kneeFlex: [[147.8, 152.6], [142.2, 142.3], [137.7, 141.9], [132.9, 137.8]],
  kneeExt: [[1.6, 5.4], [1.8, 2.4], [1.0, 1.6], [0.5, 1.2]],
  ankleDF: [[22.8, 24.8], [16.3, 17.3], [12.7, 13.8], [11.9, 11.6]],
  anklePF: [[55.8, 67.1], [52.8, 57.3], [54.6, 62.1], [49.4, 56.5]],
};
/** a newborn's, where it differs (age in years, degrees), joined to the 2–8 group's at five */
const INFANT: Record<string, [number, number][]> = {
  hipExt: [[0, -28], [0.75, -10], [2, -3]],
  kneeExt: [[0, -15], [1, -5], [2, 0]],
  ankleDF: [[0, 60], [1, 45], [2, 32]],
  anklePF: [[0, 30], [1, 45], [2, 50]],
};

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

/** a measured range (degrees) at an age (years) for a sex (the DNA's: 0 female, 1 male) */
export function measured(name: keyof typeof SOUCIE, age: number, sex: number): number {
  const rows = SOUCIE[name], m = clamp01(sex);
  const at = (i: number) => lerp(rows[i][1], rows[i][0], m);
  const a = Math.min(90, Math.max(0, age));
  let v: number;
  if (a <= GROUP_AGES[0]) v = at(0);
  else if (a >= GROUP_AGES[3]) v = at(3) + ((at(3) - at(2)) * (a - GROUP_AGES[3])) / (GROUP_AGES[3] - GROUP_AGES[2]);
  else {
    let i = 0;
    while (a > GROUP_AGES[i + 1]) i++;
    v = lerp(at(i), at(i + 1), (a - GROUP_AGES[i]) / (GROUP_AGES[i + 1] - GROUP_AGES[i]));
  }
  const inf = INFANT[name];
  if (inf && a < GROUP_AGES[0]) {
    const pts: [number, number][] = [...inf, [GROUP_AGES[0], at(0)]];
    let i = 0;
    while (i < pts.length - 2 && a > pts[i + 1][0]) i++;
    const [a0, v0] = pts[i], [a1, v1] = pts[i + 1];
    v = a <= a0 ? v0 : lerp(v0, v1, clamp01((a - a0) / (a1 - a0)));
  }
  return v;
}

/** the age's share of an adult norm: a child's 6 % more, 30's as given, falling to `old` less at 80 */
function ageShare(age: number, old: number): number {
  if (age <= 10) return 1.06;
  if (age <= 30) return lerp(1.06, 1, (age - 10) / 20);
  return Math.max(1 - old * 1.25, 1 - (old * (age - 30)) / 50);
}

/** the neck's share of a turn of the head (Clay's head controls: the neck 0.35, the head 0.65) */
export const NECK_SHARE = 0.35;

/** every street bone's limits at an age and sex (the hips', the root's, and the prop's: none) */
export function limitsAt(age: number, sex: number): Limits {
  const s = (name: keyof typeof SOUCIE) => measured(name, age, sex);
  const g = ageShare(age, 0.12), neck = ageShare(age, 0.2), trunk = ageShare(age, 0.3);
  const female = 1 - clamp01(sex);
  // (women's ranges a little wider where only the adult norm is known: 4 %, as the measured ones average)
  const w = 1 + 0.04 * female;
  const r = (lo: number, hi: number): Range => [lo, hi];
  const L: Limits = {
    upperArmL: { x: r(-s('shoulderFlex'), 60 * g * w), y: r(-70 * g * w, 90 * g * w), z: r(-30 * g, 180 * g) },
    forearmL: { x: r(-s('elbowFlex'), s('elbowExt')), y: r(-5, 5), z: r(-5, 5) },
    handL: { x: r(-30 * g * w, 20 * g * w), y: r(-s('supination'), s('pronation')), z: r(-70 * g * w, 80 * g * w) },
    thighL: { x: r(-s('hipFlex'), s('hipExt')), y: r(-45 * g * w, 45 * g * w), z: r(-30 * g * w, 45 * g * w) },
    shinL: { x: r(-s('kneeExt'), s('kneeFlex')), y: r(-10, 10), z: r(-3, 3) },
    footL: { x: r(-s('ankleDF'), s('anklePF')), y: r(-20 * g, 20 * g), z: r(-35 * g * w, 15 * g * w) },
    // the trunk's range parted between the spine and the chest
    spine: { x: r((-25 * trunk * w) / 2, (80 * trunk * w) / 2), y: r((-45 * trunk * w) / 2, (45 * trunk * w) / 2), z: r((-35 * trunk * w) / 2, (35 * trunk * w) / 2) },
    chest: { x: r((-25 * trunk * w) / 2, (80 * trunk * w) / 2), y: r((-45 * trunk * w) / 2, (45 * trunk * w) / 2), z: r((-35 * trunk * w) / 2, (35 * trunk * w) / 2) },
    // the neck's range parted between the neck and the head (nodding down is +X)
    neck: { x: r(-60 * neck * w * NECK_SHARE, 50 * neck * w * NECK_SHARE), y: r(-80 * neck * w * NECK_SHARE, 80 * neck * w * NECK_SHARE), z: r(-45 * neck * w * NECK_SHARE, 45 * neck * w * NECK_SHARE) },
    head: { x: r(-60 * neck * w * (1 - NECK_SHARE), 50 * neck * w * (1 - NECK_SHARE)), y: r(-80 * neck * w * (1 - NECK_SHARE), 80 * neck * w * (1 - NECK_SHARE)), z: r(-45 * neck * w * (1 - NECK_SHARE), 45 * neck * w * (1 - NECK_SHARE)) },
  };
  for (const n of ['upperArm', 'forearm', 'hand', 'thigh', 'shin', 'foot']) L[`${n}R` as Bone] = mirrorLimits(L[`${n}L` as Bone]!);
  return L;
}

/** a left bone's limits for its right: X as it is, Y and Z the other way */
export function mirrorLimits(l: BoneLimits): BoneLimits {
  return { x: [...l.x], y: [-l.y[1], -l.y[0]], z: [-l.z[1], -l.z[0]] };
}

/** a turn (radians, X Y Z) brought within a bone's limits */
export function clampTurn(t: V3, l: BoneLimits | undefined): V3 {
  if (!l) return t;
  const c = (v: number, [lo, hi]: Range) => Math.max((lo * Math.PI) / 180, Math.min((hi * Math.PI) / 180, v));
  return [c(t[0], l.x), c(t[1], l.y), c(t[2], l.z)];
}

/** how far a turn is past its limits (degrees, the largest of its three; 0 within) */
export function pastLimits(t: V3, l: BoneLimits | undefined): number {
  if (!l) return 0;
  const d = (v: number, [lo, hi]: Range) => { const x = (v * 180) / Math.PI; return Math.max(0, lo - x, x - hi); };
  return Math.max(d(t[0], l.x), d(t[1], l.y), d(t[2], l.z));
}

/** the bones that have limits, in the rig's order */
export const LIMITED: readonly Bone[] = BONES.filter((b) => b !== 'hips' && b !== 'prop');
export { B };
