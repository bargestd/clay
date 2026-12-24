// Foam accumulation buffer: a persistent world-space texture around the
// origin, updated by ping-pong. Each frame the previous foam decays and new
// foam is generated where the wave-field Jacobian marks breaking.
const SIZE = 512

export class FoamSim {
  constructor(device, code, size = [SIZE, SIZE]) {
    this.device = device
    this.textures = [0, 1].map(() => device.createTexture({
      size,
      format: 'rgba16float',
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT,
    }))
    this.views = this.textures.map(t => t.createView())
    const module = device.createShaderModule({ code })
    this.pipeline = device.createRenderPipeline({
      layout: 'auto',
      vertex: { module, entryPoint: 'vs' },
      fragment: { module, entryPoint: 'fs', targets: [{ format: 'rgba16float' }] },
    })
    this.index = 0
  }

  // ACCRA: `extra` carries the bindings terrainHeight() needs beyond the sdf (the sea bed and the host's uniforms)
  bind(uniformBuffer, waveTexture, simView, sdfView, extra = []) {
    const sampler = this.device.createSampler({
      addressModeU: 'repeat',
      addressModeV: 'repeat',
      magFilter: 'linear',
      minFilter: 'linear',
      mipmapFilter: 'linear',
    })
    this.bindGroups = [0, 1].map(src => this.device.createBindGroup({
      layout: this.pipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: uniformBuffer } },
        { binding: 1, resource: sampler },
        // the film pass needs no wave field; the wave pass needs no sim
        ...(waveTexture ? [{ binding: 2, resource: waveTexture.createView() }] : []),
        { binding: 3, resource: this.views[src] },
        ...(simView ? [{ binding: 7, resource: simView }] : []),
        ...(sdfView ? [{ binding: 9, resource: sdfView }] : []),
        ...extra,
      ],
    }))
  }

  // ACCRA: `rows` how many of its rows are ever read (the film's: gpuocean's island has the rest, and there is none here);
  // the others are left cleared
  render(encoder, rows = 0) {
    const dst = this.index ^ 1
    // ACCRA: (told once, not every frame)
    this.told ??= this.views.map(view => ({ colorAttachments: [{ view, loadOp: 'clear', storeOp: 'store' }] }))
    const pass = encoder.beginRenderPass(this.told[dst])
    pass.setPipeline(this.pipeline)
    pass.setBindGroup(0, this.bindGroups[this.index])
    if (rows > 0) pass.setScissorRect(0, 0, this.textures[dst].width, rows)
    pass.draw(3)
    pass.end()
    this.index = dst
  }
}
