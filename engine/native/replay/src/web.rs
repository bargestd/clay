//! The same in a page, over WebGPU: one frame drawn on a canvas; what a frame costs is told by the page, which asks for them.
use crate::{features, Replay};
use wasm_bindgen::prelude::*;
use wgpu::*;
#[wasm_bindgen] extern "C" { #[wasm_bindgen(js_namespace = console)] fn log(s: &str); }
#[wasm_bindgen] pub struct Page { dev: Device, q: Queue, surface: Surface<'static>, r: Replay, turn: RenderPipeline, group: BindGroup }
#[wasm_bindgen]
impl Page {
    /** `read(name)`: a file of the frame's folder, already fetched */
    pub async fn new(canvas: web_sys::OffscreenCanvas, read: js_sys::Function) -> Page {
        let i = Instance::new(InstanceDescriptor { backends: Backends::BROWSER_WEBGPU, ..InstanceDescriptor::new_without_display_handle() }); let surface = i.create_surface(SurfaceTarget::OffscreenCanvas(canvas.clone())).unwrap();
        let ad = i.request_adapter(&RequestAdapterOptions { power_preference: PowerPreference::HighPerformance, compatible_surface: Some(&surface), ..Default::default() }).await.expect("no WebGPU here");
        let (dev, q) = ad.request_device(&DeviceDescriptor { required_features: features() & ad.features(), required_limits: ad.limits(), ..Default::default() }).await.unwrap();
        std::panic::set_hook(Box::new(|i| log(&i.to_string()))); dev.on_uncaptured_error(std::sync::Arc::new(|e: Error| log(&format!("bad: {e}"))));
        let r = Replay::new(&dev, &q, &|f| read.call1(&JsValue::NULL, &f.into()).ok().and_then(|v| v.dyn_into::<js_sys::Uint8Array>().ok()).map(|a| a.to_vec()).unwrap_or_default(), true);
        let mut c = surface.get_default_config(&ad, canvas.width(), canvas.height()).unwrap(); c.format = c.format.remove_srgb_suffix(); surface.configure(&dev, &c);
        let m = dev.create_shader_module(ShaderModuleDescriptor { label: None, source: ShaderSource::Wgsl("@group(0) @binding(0) var t: texture_2d<f32>; @vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4<f32> { return vec4<f32>(f32(i & 1u) * 4.0 - 1.0, f32(i >> 1u) * 4.0 - 1.0, 0.0, 1.0); } @fragment fn fs(@builtin(position) p: vec4<f32>) -> @location(0) vec4<f32> { return textureLoad(t, vec2<i32>(i32(p.x), i32(textureDimensions(t).y) - 1 - i32(p.y)), 0); }".into()) });
        let turn = dev.create_render_pipeline(&RenderPipelineDescriptor { label: None, layout: None, vertex: VertexState { module: &m, entry_point: Some("vs"), compilation_options: Default::default(), buffers: &[] }, primitive: Default::default(), depth_stencil: None, multisample: Default::default(), fragment: Some(FragmentState { module: &m, entry_point: Some("fs"), compilation_options: Default::default(), targets: &[Some(c.format.into())] }), multiview_mask: None, cache: None });
        let group = dev.create_bind_group(&BindGroupDescriptor { label: None, layout: &turn.get_bind_group_layout(0), entries: &[BindGroupEntry { binding: 0, resource: BindingResource::TextureView(&r.screen.create_view(&Default::default())) }] });
        Page { dev, q, surface, r, turn, group }
    }
    /** kept once all handed over so far is drawn */
    pub fn drawn(&self) -> js_sys::Promise { js_sys::Promise::new(&mut |ok, _| self.q.on_submitted_work_done(move || { let _ = ok.call0(&JsValue::NULL); })) }
    pub fn upto(&mut self, n: usize) { self.r.upto = n; }
    pub fn said(&self) -> String { self.r.said.join("\n") }
    pub fn frame(&mut self) {
        let c = self.r.frame(&self.dev, &self.q, None); let CurrentSurfaceTexture::Success(t) = self.surface.get_current_texture() else { return }; let v = t.texture.create_view(&Default::default()); let mut e = self.dev.create_command_encoder(&Default::default());
        { let mut p = e.begin_render_pass(&RenderPassDescriptor { color_attachments: &[Some(RenderPassColorAttachment { view: &v, depth_slice: None, resolve_target: None, ops: Operations { load: LoadOp::Clear(Color::BLACK), store: StoreOp::Store } })], ..Default::default() }); p.set_pipeline(&self.turn); p.set_bind_group(0, &self.group, &[]); p.draw(0..3, 0..1); }
        self.q.submit([c, e.finish()]); self.q.present(t);
    }
}
