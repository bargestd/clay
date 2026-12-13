// A baby's and a toddler's hair (Phase 8: "a baby's hair added"), in his style format (src/hair/vendor/hair/style.ts),
// grown by his generator like his own: a newborn's down, a toddler's first coils, a toddler's fine wisps. Each starts
// from his style nearest it (the buzz cut's whorl, the TWA's coils, the bowl's combing from the crown) and takes a
// child's length, density and softness: finer and sparser than an adult's, thinnest at the temples and the nape,
// longest at the crown, soft and matte.
import { mix, smoothstep } from '../../hair/vendor/math/scalar';
import { buzzCut } from '../../hair/vendor/hair/styles/buzzCut';
import { bowlCut } from '../../hair/vendor/hair/styles/bowlCut';
import { twa } from '../../hair/vendor/hair/styles/afro/styles';
import { standardLayers } from '../../hair/vendor/hair/styles/common';
import { STYLES, styleById as hisStyle } from '../../hair/vendor/hair/styles';
import type { HairStyle } from '../../hair/vendor/hair/style';

/** a newborn's down: a few millimetres, sparse, the grain from the whorl; strands only (no cards) */
export const babyFuzz: HairStyle = {
  ...buzzCut,
  id: 'baby-fuzz',
  name: 'Baby fuzz',
  description: "A newborn's down: fine and sparse, a few millimetres, longest at the crown, the grain from the whorl.",
  reference: undefined,
  seed: 9101,
  scalp: {
    coverage: (sp) => sp.density * mix(0.32, 0.6, sp.top) * smoothstep(-0.2, 0.6, sp.edge),
    shellLength: (sp) => sp.density * mix(0.0028, 0.008, smoothstep(-0.03, 0.08, sp.y)) * smoothstep(-0.11, -0.045, sp.y),
  },
  shellCell: 0.0006,
  softness: 0.75,
  color: { melanin: 0.55, redness: 0.12, grey: 0 },
  roughness: 0.46,
};

/** a toddler's first coils: soft, short, uneven, a thin mass close to the head */
export const babyCurls: HairStyle = {
  ...twa,
  id: 'baby-curls',
  name: 'Baby curls',
  description: "A toddler's first coils: soft, short and uneven, thinner at the temples and the nape.",
  seed: 9201,
  length: (sp) => mix(0.009, 0.016, sp.top) * mix(0.45, 1, smoothstep(0, 0.02, sp.aboveHairline)),
  lift: (sp) => mix(0.5, 0.85, sp.top) * smoothstep(-0.004, 0.014, sp.aboveHairline),
  mass: { height: (sp) => mix(0.006, 0.011, sp.top), shell: 0.006, lumps: 0.5 },
  softness: 0.85,
  roughness: 0.5,
};

const { cuts: _bowlCuts, ...bowlGrowth } = bowlCut.growth;
/** a toddler's fine, straight hair: a few centimetres, falling forward from the whorl in soft wisps */
export const babyWisps: HairStyle = {
  ...bowlCut,
  id: 'baby-wisps',
  name: 'Baby wisps',
  description: "A toddler's fine, straight hair: a few centimetres, soft, falling forward and down from the whorl in wisps.",
  reference: undefined,
  seed: 9301,
  length: (sp) => mix(0.034, 0.06, smoothstep(-0.02, 0.09, sp.y)) * mix(0.55, 1, smoothstep(0, 0.02, sp.aboveHairline)),
  lift: (sp) => mix(0.2, 0.4, sp.top),
  growth: { ...bowlGrowth, gravity: 0.22, volume: 0.009, wander: 0.18, wanderFreq: 36, tipFlick: 0.0015 },
  cards: {
    layers: standardLayers({ density: 0.95, width: 0.95, strips: { mid: [['mid']], top: [['top']] }, scatter: 0.6, twist: 0.55, flyaways: 1.4, avoid: ['spiky', 'curly'] }),
    bend: 0.22, taper: 0.18, segment: 0.006,
  },
  scalp: { coverage: (sp) => sp.density * 0.85, shellLength: (sp) => sp.density * 0.0022 * smoothstep(-0.1, -0.04, sp.y) },
  shellCell: 0.0006,
  softness: 0.45,
  color: { melanin: 0.35, redness: 0.2, grey: 0 },
  roughness: 0.38,
};

/** ours, apart from his */
export const HUMAN_STYLES: HairStyle[] = [babyFuzz, babyCurls, babyWisps];

/** a style by its id: ours, then his */
export function hairStyle(id: string): HairStyle | undefined {
  return HUMAN_STYLES.find((s) => s.id === id) ?? hisStyle(id);
}

/** every style the editor offers, in groups: his (his library's groups), then a child's (ours) */
export function styleGroups(): { group: string; styles: { id: string; name: string }[] }[] {
  const groups: Record<string, { id: string; name: string }[]> = {};
  const title = { men: 'Men', women: 'Women', 'afro-men': 'Afro-textured · men', 'afro-women': 'Afro-textured · women' } as const;
  for (const s of STYLES) (groups[title[s.category ?? 'men']] ??= []).push({ id: s.id, name: s.name });
  return [...Object.entries(groups).map(([group, styles]) => ({ group, styles })), { group: 'Baby & toddler', styles: HUMAN_STYLES.map((s) => ({ id: s.id, name: s.name })) }];
}
