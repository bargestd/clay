// Types shared by the declarations of the vendored gpuocean modules (see README.md): only what the host uses.

/** gpuocean's panel parameters (src/ui.js SPEC) */
export type OceanParams = Record<string, number | string | boolean> & {
  quality: string; wavelength: number; amplitude: number; choppiness: number; layers: number; spread: number; waveDir: number;
  dispersion: number; rippleScale: number; depth: number; pause: boolean;
};

export interface NoiseSet {
  textures?: GPUTexture[];
  texture?: GPUTexture;
  size: number;
  wavesPerTile: number;
  dispGradPerTexel: number;
  heights?: Float32Array[];
}

/** one wave layer as the CPU mirrors of the shader sample it (ocean.js layerCache) */
export interface LayerCache { dx: number; dz: number; invL: number; amp: number; su: number; sv: number }

/** what chain.js and ocean.js read of a coastline (gpuocean src/coast.js built it from an authored curve) */
export interface Coast {
  island: { P: Float32Array; N: Float32Array; step: number };
  /** arclength t -> P.x, P.z, N.x, N.z (landward normal) */
  sampleMain(t: number, out: Float32Array): void;
  nearestMainArc(x: number, z: number): number;
}
