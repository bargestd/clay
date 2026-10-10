/* Assembles the shader library into the single `SH` namespace the engine
   references (SH.vert, SH.clouds, ...) while each domain stays its own module. */
import { vert, common, atlas3D } from './common.js';
import { noiseCommon, bakeBase, bakeDetail, bakeWeather } from './noise.js';
import { transmittance, skyView, skyCore } from './atmosphere.js';
import { cloudField, clouds, cloudShadow, cloudResolve } from './clouds.js';
import {
  godrays, composite, bright, downsample, upsample,
  lumaInit, lumaReduce, adapt, final, blit,
} from './post.js';

export const SH = {
  vert, common, atlas3D,
  noiseCommon, bakeBase, bakeDetail, bakeWeather,
  transmittance, skyView, skyCore,
  cloudField, clouds, cloudShadow, cloudResolve,
  godrays, composite, bright, downsample, upsample,
  lumaInit, lumaReduce, adapt, final, blit,
};
