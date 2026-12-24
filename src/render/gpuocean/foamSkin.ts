// The foam photographs with their slopes and an even spread of their brightness beside them (foamSkin.wgsl), with their smaller copies:
// made once on the sea's device at load. Only with the surf (Quality.surf).
import code from './foamSkin.wgsl?raw';
import mipCode from './windseaMip.wgsl?raw';

export function foamSkin(device: GPUDevice, plates: { texture: GPUTexture; size: number; layers: number }): { texture: GPUTexture; size: number; layers: number } {
  const { size, layers } = plates, levels = Math.log2(size) + 1;
  const texture = device.createTexture({ size: [size, size, layers], format: 'rgba8unorm', mipLevelCount: levels, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING });
  const level = (k: number): GPUTextureView => texture.createView({ dimension: '2d-array', baseMipLevel: k, mipLevelCount: 1 });
  const pipe = (c: string, entryPoint: string): GPUComputePipeline => device.createComputePipeline({ layout: 'auto', compute: { module: device.createShaderModule({ code: c }), entryPoint } });
  const make = pipe(code, 'make'), halve = pipe(mipCode.replace('rgba16float', 'rgba8unorm'), 'halve');
  const encoder = device.createCommandEncoder(), pass = encoder.beginComputePass();
  const run = (p: GPUComputePipeline, from: GPUTextureView, to: GPUTextureView, n: number): void => {
    pass.setPipeline(p);
    pass.setBindGroup(0, device.createBindGroup({ layout: p.getBindGroupLayout(0), entries: [{ binding: 0, resource: from }, { binding: 1, resource: to }] }));
    pass.dispatchWorkgroups(Math.ceil(n / 8), Math.ceil(n / 8), layers);
  };
  run(make, plates.texture.createView({ dimension: '2d-array' }), level(0), size);
  for (let k = 1; k < levels; k++) run(halve, level(k - 1), level(k), size >> k);
  pass.end();
  device.queue.submit([encoder.finish()]);
  return { texture, size, layers };
}
