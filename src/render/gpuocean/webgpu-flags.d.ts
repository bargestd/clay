// TypeScript's DOM library declares WebGPU's interfaces but not its two flag namespaces.
declare const GPUTextureUsage: {
  readonly COPY_SRC: number; readonly COPY_DST: number; readonly TEXTURE_BINDING: number; readonly STORAGE_BINDING: number; readonly RENDER_ATTACHMENT: number;
};
declare const GPUBufferUsage: {
  readonly MAP_READ: number; readonly MAP_WRITE: number; readonly COPY_SRC: number; readonly COPY_DST: number; readonly INDEX: number;
  readonly VERTEX: number; readonly UNIFORM: number; readonly STORAGE: number; readonly INDIRECT: number; readonly QUERY_RESOLVE: number;
};
declare const GPUShaderStage: { VERTEX: number; FRAGMENT: number; COMPUTE: number };
