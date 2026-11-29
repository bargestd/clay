import type { HairStyle } from '../style';
import { buzzCut } from './buzzCut';
import { cornrows } from './cornrows';
import { crewCut } from './crewCut';
import { curlyTopFade } from './curlyTopFade';
import { curtains } from './curtains';
import { frenchCrop } from './frenchCrop';
import { fringeSkinFade } from './fringeSkinFade';
import { locsTopFade } from './locsTopFade';
import { messyMedium } from './messyMedium';
import { slickBackUndercut } from './slickBackUndercut';
import { sweptBackTaper } from './sweptBackTaper';
import { texturedQuiff } from './texturedQuiff';
import { bowlCut } from './bowlCut';
import { layeredSideFringe } from './layeredSideFringe';
import { messyTexturedCrop } from './messyTexturedCrop';
import { middlePartFlow } from './middlePartFlow';
import { sidePartWave } from './sidePartWave';
import { surferLayers } from './surferLayers';
import { texturedPompadour } from './texturedPompadour';
import { AFRO_MEN_STYLES, AFRO_WOMEN_STYLES } from './afro/styles';
import { WOMEN_STYLES } from './women/styles';

/** Every hairstyle, in display order: the men's reference renders first, then the rest; the women's sheet; then the Afro-textured sets. */
export const STYLES: HairStyle[] = [
  sweptBackTaper,
  fringeSkinFade,
  buzzCut,
  texturedQuiff,
  crewCut,
  frenchCrop,
  slickBackUndercut,
  curtains,
  messyMedium,
  sidePartWave,
  layeredSideFringe,
  messyTexturedCrop,
  texturedPompadour,
  bowlCut,
  middlePartFlow,
  surferLayers,
  ...WOMEN_STYLES,
  curlyTopFade,
  locsTopFade,
  cornrows,
  ...AFRO_MEN_STYLES,
  ...AFRO_WOMEN_STYLES,
];

export function styleById(id: string): HairStyle | undefined {
  return STYLES.find((s) => s.id === id);
}
