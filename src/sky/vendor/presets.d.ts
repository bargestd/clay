// Types for the vendored presets.js (see README.md in this folder): the fields the host reads or writes are spelled
// out, the rest of a look is carried through untouched.
export interface SkyPreset {
  atmosphere: {
    rayleigh: number; turbidity: number; mieDirectionalG: number; mieScatteringStrength: number;
    multipleScattering: number; skyMultipleScattering: number; exposure: number; huePreservation: number;
    groundAlbedo: [number, number, number]; fogDensity: number; fogFarFadeStart: number; fogFarFadeEnd: number;
  };
  sun: { elevation: number; azimuth: number; intensity: number; color: [number, number, number]; discSize: number };
  time: {
    time: number; autoAdvanceSecondsPerDay: number; latitude: number; azimuth: number;
    moon: { phase: number; intensity: number; angularSize: number; color: [number, number, number]; ambient: number; discBrightness: number; nightGain?: number };
  };
  cloud: {
    shape: Record<string, number> & { altitude: number; thickness: number; density: number; coverage: number };
    lighting: Record<string, number | number[]>;
    wind: { heading: number; speed: number; evolutionSpeed: number; skew: number };
    cirrus: { scale: number; strength: number };
    haze: { scale: number; density: number };
    fade: Record<string, number>;
    style?: Record<string, number>;
  };
  noise: unknown;
  godRays: { enabled: boolean; moonGodRayScale: number; strength: number; sharpness: number; extinction: number; maxDistance: number };
  nightSky: { intensity: number };
  camera?: unknown;
  /** session march settings (not part of a look): step sizes of the cloud and light marches */
  quality?: { cloudMarch: { lightStepSize: number; lightConeSpread: number; baseStepSize: number; stepConeFactor: number; maxOpticalDepthPerStep: number; ditherStrength: number } };
}

export type SkyPresetName = 'partlyCloudy' | 'stunningSunset' | 'thunderstorm' | 'stormyEvening' | 'moonlitNight' | 'fluffy' | 'hazy' | 'pixar';

export const PRESETS: Record<SkyPresetName, SkyPreset>;
