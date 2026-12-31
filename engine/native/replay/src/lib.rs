//! A frame taken down in the browser (engine/native/tools/record.mjs), every draw of it with all it was drawn with, drawn again by wgpu.
//! All is made before the first frame: what a frame then costs is its uniforms copied and its draws said over, and the graphics card.
mod gl;
#[cfg(target_arch = "wasm32")] mod web;
use clay_shaders::{translate, tree::{Dim, Ty, S}, Attr, Program};
use serde_json::Value;
use std::{collections::HashMap, sync::Arc};
use wgpu::{util::DeviceExt, *};

pub type Read<'a> = &'a dyn Fn(&str) -> Vec<u8>;
fn n(v: &Value) -> u64 { v.as_u64().unwrap_or_else(|| v.as_f64().unwrap_or(0.0) as u64) }
fn i(v: &Value) -> i64 { v.as_i64().unwrap_or(0) }
fn f(v: &Value) -> f64 { v.as_f64().unwrap_or(0.0) }
fn list(v: &Value) -> &[Value] { v.as_array().map_or(&[], |a| a) }
struct Tex { t: Texture, dim: TextureViewDimension, format: TextureFormat, levels: u32 }
struct Made { p: Program, vs: ShaderModule, fs: ShaderModule }
struct Draw { pipe: usize, g0: usize, at: Option<u32>, g1: usize, verts: Vec<(usize, u64)>, index: Option<(usize, IndexFormat)>, from: u32, count: u32, many: u32, view: [f32; 4], cut: [u32; 4], blend: Option<Color>, stencil: u32 }
struct Pass { name: String, colors: Vec<Option<(TextureView, LoadOp<Color>)>>, depth: Option<(TextureView, Option<LoadOp<f32>>, Option<LoadOp<u32>>)>, draws: Vec<Draw>, key: (i64, u32, u32), /** the screen itself where its edges are smoothed: what the samples are brought together in */ into: Option<TextureView>, last: bool }
enum Op { Pass(Pass), Copy(Texture, Texture, Extent3d), Write { t: Texture, level: u32, at: Origin3d, size: Extent3d, row: u32, data: Vec<u8> } }
pub struct Replay { ops: Vec<Op>, pipes: Vec<RenderPipeline>, g0: Vec<BindGroup>, g1: Vec<BindGroup>, buffers: Vec<Buffer>, loose: Buffer, bytes: Vec<(usize, Vec<u8>)>, room: Vec<u8>, pub textures: Vec<Option<Texture>>, pub screen: Texture, pub size: [u32; 2], pub draws: usize, pub said: Vec<String>, /** how much of the frame is drawn: its first so many steps (all, unless told) */ pub upto: usize }
pub fn features() -> Features { Features::TEXTURE_COMPRESSION_ASTC | Features::TEXTURE_COMPRESSION_ETC2 | Features::FLOAT32_FILTERABLE | Features::FLOAT32_BLENDABLE | Features::TIMESTAMP_QUERY }

impl Replay {
    pub fn new(dev: &Device, q: &Queue, read: Read, checked: bool) -> Replay {
        let frame: Value = serde_json::from_slice(&read("frame.json")).unwrap(); let steps: Value = serde_json::from_slice(&read("steps.json")).unwrap(); let steps = list(&steps); let mut said = vec![];
        let size = [n(&frame["size"][0]) as u32, n(&frame["size"][1]) as u32]; let ext = |w: u32, h: u32, d: u32| Extent3d { width: w, height: h, depth_or_array_layers: d };
        // -- textures, with what was in them
        let target = TextureUsages::RENDER_ATTACHMENT | TextureUsages::TEXTURE_BINDING | TextureUsages::COPY_SRC | TextureUsages::COPY_DST;
        let make = |w, h, d, levels, dimension, format, usage| dev.create_texture(&TextureDescriptor { label: None, size: ext(w, h, d), mip_level_count: levels, sample_count: 1, dimension, format, usage, view_formats: &[], texture_binding_view_dimension: None });
        let depth_in = dev.create_shader_module(ShaderModuleDescriptor { label: None, source: ShaderSource::Wgsl("@group(0) @binding(0) var t: texture_2d<f32>; @vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4<f32> { return vec4<f32>(f32(i & 1u) * 4.0 - 1.0, f32(i >> 1u) * 4.0 - 1.0, 0.0, 1.0); } @fragment fn fs(@builtin(position) p: vec4<f32>) -> @builtin(frag_depth) f32 { return textureLoad(t, vec2<i32>(p.xy), 0).r; }".into()) });
        let mut tex: Vec<Option<Tex>> = vec![];
        for (k, t) in list(&frame["textures"]).iter().enumerate() {
            let Some(format) = t.get("f").and_then(|f| gl::format(n(f))) else { if t.get("none").is_none() { said.push(format!("texture {k}: what is format {}", t["f"])); } tex.push(None); continue };
            let (w, h, d, levels) = (n(&t["w"]) as u32, n(&t["h"]) as u32, n(&t["d"]) as u32, n(&t["n"]).max(1) as u32); let vol = n(&t["target"]) == 32879;
            let dim = match n(&t["target"]) { 34067 => TextureViewDimension::Cube, 35866 => TextureViewDimension::D2Array, 32879 => TextureViewDimension::D3, _ => TextureViewDimension::D2 }; let depth = format.has_depth_aspect(); let packed = format.block_dimensions() != (1, 1);
            let x = make(w, h, d, levels, if vol { TextureDimension::D3 } else { TextureDimension::D2 }, format, if packed || vol || format == TextureFormat::Rgba8Uint { TextureUsages::TEXTURE_BINDING | TextureUsages::COPY_DST } else { target });
            for p in list(&t["parts"]) {
                let (l, pw, ph, pd) = (n(&p["l"]) as u32, n(&p["w"]) as u32, n(&p["h"]) as u32, n(&p["d"]) as u32); let data = read(p["file"].as_str().unwrap()); if data.is_empty() { continue; }
                if depth {
                    let from = make(pw, ph, 1, 1, TextureDimension::D2, TextureFormat::R32Float, TextureUsages::TEXTURE_BINDING | TextureUsages::COPY_DST);
                    q.write_texture(from.as_image_copy(), &data, TexelCopyBufferLayout { offset: 0, bytes_per_row: Some(pw * 4), rows_per_image: None }, ext(pw, ph, 1));
                    let bl = dev.create_bind_group_layout(&BindGroupLayoutDescriptor { label: None, entries: &[BindGroupLayoutEntry { binding: 0, visibility: ShaderStages::FRAGMENT, ty: BindingType::Texture { sample_type: TextureSampleType::Float { filterable: false }, view_dimension: TextureViewDimension::D2, multisampled: false }, count: None }] });
                    let pl = dev.create_pipeline_layout(&PipelineLayoutDescriptor { label: None, bind_group_layouts: &[Some(&bl)], immediate_size: 0 });
                    let pipe = dev.create_render_pipeline(&RenderPipelineDescriptor { label: None, layout: Some(&pl), vertex: VertexState { module: &depth_in, entry_point: Some("vs"), compilation_options: Default::default(), buffers: &[] }, primitive: Default::default(), depth_stencil: Some(DepthStencilState { format, depth_write_enabled: Some(true), depth_compare: Some(CompareFunction::Always), stencil: Default::default(), bias: Default::default() }), multisample: Default::default(), fragment: Some(FragmentState { module: &depth_in, entry_point: Some("fs"), compilation_options: Default::default(), targets: &[] }), multiview_mask: None, cache: None });
                    let g = dev.create_bind_group(&BindGroupDescriptor { label: None, layout: &bl, entries: &[BindGroupEntry { binding: 0, resource: BindingResource::TextureView(&from.create_view(&Default::default())) }] });
                    let to = x.create_view(&TextureViewDescriptor { dimension: Some(TextureViewDimension::D2), base_mip_level: l, mip_level_count: Some(1), base_array_layer: n(&p["z"]) as u32, array_layer_count: Some(1), ..Default::default() }); let mut e = dev.create_command_encoder(&Default::default());
                    { let mut r = e.begin_render_pass(&RenderPassDescriptor { depth_stencil_attachment: Some(RenderPassDepthStencilAttachment { view: &to, depth_ops: Some(Operations { load: LoadOp::Clear(1.0), store: StoreOp::Store }), stencil_ops: format.has_stencil_aspect().then_some(Operations { load: LoadOp::Clear(0), store: StoreOp::Store }) }), ..Default::default() }); r.set_pipeline(&pipe); r.set_bind_group(0, &g, &[]); r.draw(0..3, 0..1); }
                    q.submit([e.finish()]); continue;
                }
                let data = if packed { data } else { gl::texels(format, t["read"].as_str().unwrap_or(""), n(&t["ch"]) as usize, &data) }; let (bw, bh) = format.block_dimensions(); let block = format.block_copy_size(None).unwrap(); let (cols, rows) = (pw.div_ceil(bw), ph.div_ceil(bh));
                if data.len() < (cols * rows * block * pd) as usize { said.push(format!("texture {k}: {} bytes for {cols}x{rows}x{pd} of {block}", data.len())); continue; }
                q.write_texture(TexelCopyTextureInfo { texture: &x, mip_level: l, origin: Origin3d { x: n(&p["x"]) as u32, y: n(&p["y"]) as u32, z: n(&p["z"]) as u32 }, aspect: TextureAspect::All }, &data, TexelCopyBufferLayout { offset: 0, bytes_per_row: Some(cols * block), rows_per_image: Some(rows) }, ext(cols * bw, rows * bh, pd));
            }
            tex.push(Some(Tex { t: x, dim, format, levels }));
            if k % 16 == 0 { q.submit([]); }
        }
        let screen = make(size[0], size[1], 1, 1, TextureDimension::D2, TextureFormat::Rgba8Unorm, target); let screen_depth = make(size[0], size[1], 1, 1, TextureDimension::D2, TextureFormat::Depth24PlusStencil8, target);
        // (a page's own picture may have its edges smoothed, four samples a pixel)
        let smooth = frame.get("samples").map_or(0, n) > 1; let many = |fb: i64| MultisampleState { count: if fb < 0 && smooth { 4 } else { 1 }, ..Default::default() };
        let four = |format| dev.create_texture(&TextureDescriptor { label: None, size: ext(size[0], size[1], 1), mip_level_count: 1, sample_count: 4, dimension: TextureDimension::D2, format, usage: TextureUsages::RENDER_ATTACHMENT, view_formats: &[], texture_binding_view_dimension: None });
        let (drawn, drawn_depth) = if smooth { (four(screen.format()), four(screen_depth.format())) } else { (screen.clone(), screen_depth.clone()) };
        let rbs: Vec<Option<Texture>> = list(&frame["rbs"]).iter().map(|r| Some(make(n(r.get("w")?) as u32, n(&r["h"]) as u32, 1, 1, TextureDimension::D2, gl::format(n(&r["f"]))?, target))).collect();
        // -- buffers
        let mut raw: Vec<Vec<u8>> = (0..n(&frame["buffers"])).map(|k| read(&format!("buf/{k}"))).collect(); let all = BufferUsages::VERTEX | BufferUsages::INDEX | BufferUsages::UNIFORM | BufferUsages::COPY_DST;
        let buffer = |d: &[u8], usage| { let mut d = d.to_vec(); d.resize(d.len().next_multiple_of(16).max(16), 0); dev.create_buffer_init(&wgpu::util::BufferInitDescriptor { label: None, contents: &d, usage }) };
        let mut buffers: Vec<Buffer> = raw.iter().map(|d| buffer(d, all)).collect(); let mut turned: HashMap<String, (usize, u64)> = HashMap::new();
        // -- one draw after another
        let vaos = list(&frame["vaos"]); let mut mods: HashMap<(usize, String), Arc<Made>> = HashMap::new(); let mut pipes = vec![]; let mut pipe_of: HashMap<String, usize> = HashMap::new(); let (mut g0, mut g1) = (vec![], vec![]); let (mut g0_of, mut g1_of): (HashMap<String, usize>, HashMap<String, usize>) = Default::default();
        let mut layouts: HashMap<String, BindGroupLayout> = HashMap::new(); let mut samplers: HashMap<(i64, bool, bool), Sampler> = HashMap::new(); let mut none: HashMap<String, TextureView> = HashMap::new();
        let align = dev.limits().min_uniform_buffer_offset_alignment.max(16) as usize; let (mut bytes, mut room): (Vec<(usize, Vec<u8>)>, usize) = (vec![], 0); let mut last: HashMap<usize, Value> = HashMap::new(); let mut last_at: HashMap<(usize, String), usize> = HashMap::new();
        let loose = dev.create_buffer(&BufferDescriptor { label: None, size: 16 << 20, usage: BufferUsages::UNIFORM | BufferUsages::COPY_DST, mapped_at_creation: false });
        let fbs = list(&frame["fbs"]); let whole = |t: &Texture, l: u32, z: u32| t.create_view(&TextureViewDescriptor { dimension: Some(TextureViewDimension::D2), base_mip_level: l, mip_level_count: Some(1), base_array_layer: z, array_layer_count: Some(1), ..Default::default() });
        type Views = (Vec<Option<(TextureView, TextureFormat)>>, Option<(TextureView, TextureFormat)>, u32, u32);
        let views = |fb: i64| -> Views { if fb < 0 { return (vec![Some((whole(&drawn, 0, 0), screen.format()))], Some((whole(&drawn_depth, 0, 0), screen_depth.format())), size[0], size[1]); } let b = &fbs[fb as usize]; let (mut w, mut h) = (0, 0);
            let mut one = |a: &Value| -> Option<(TextureView, TextureFormat)> { if a.is_null() { return None; } let (t, l, z) = if let Some(r) = a.get("rb") { (rbs[n(r) as usize].as_ref()?, 0, 0) } else { (&tex[n(&a["tex"]) as usize].as_ref()?.t, n(&a["level"]) as u32, n(&a["layer"]) as u32) }; w = t.width() >> l; h = t.height() >> l; Some((whole(t, l, z), t.format())) };
            let c = list(&b["c"]).iter().map(&mut one).collect(); let d = one(&b["d"]); (c, d, w, h) };
        let open = |fb: i64, clear: u32, c: Option<&Value>| -> Pass { let (cs, d, w, h) = views(fb); let col = c.map(|c| Color { r: f(&c["cc"][0]), g: f(&c["cc"][1]), b: f(&c["cc"][2]), a: f(&c["cc"][3]) }).unwrap_or(Color::TRANSPARENT);
            Pass { name: format!("fb {fb}"), colors: cs.into_iter().map(|v| v.map(|v| (v.0, if clear & 16384 != 0 { LoadOp::Clear(col) } else { LoadOp::Load }))).collect(), depth: d.map(|(v, fm)| (v, Some(if clear & 256 != 0 { LoadOp::Clear(f(&c.unwrap()["cd"]) as f32) } else { LoadOp::Load }), fm.has_stencil_aspect().then(|| if clear & 1024 != 0 { LoadOp::Clear(n(&c.unwrap()["cs"]) as u32) } else { LoadOp::Load }))), draws: vec![], key: (fb, w, h), into: (fb < 0 && smooth).then(|| whole(&screen, 0, 0)), last: false } };
        let mut ops: Vec<Op> = vec![]; let mut pass: Option<Pass> = None; let mut draws = 0;
        for (at, c) in steps.iter().enumerate() {
            let k = c["k"].as_str().unwrap(); let fb = c.get("fb").map_or(-2, i);
            if k == "clear" {
                let bits = n(&c["a"][0]) as u32; let (cs, d, w, h) = views(fb); let sc = c["sc"].as_array().map(|s| [i(&s[0]), i(&s[1]), i(&s[2]), i(&s[3])]).filter(|s| *s != [0, 0, w as i64, h as i64]);
                let Some(s) = sc else { if let Some(p) = pass.take() { ops.push(Op::Pass(p)); } pass = Some(open(fb, bits, Some(c))); continue };
                // only a part of it: drawn over
                if pass.as_ref().is_none_or(|p| p.key.0 != fb) { if let Some(p) = pass.take() { ops.push(Op::Pass(p)); } pass = Some(open(fb, 0, None)); }
                let cc: Vec<String> = (0..4).map(|k| format!("{:?}", f(&c["cc"][k]) as f32)).collect(); let outs: String = cs.iter().enumerate().filter(|x| x.1.is_some()).map(|(k, _)| format!("@location({k}) c{k}: vec4<f32>, ")).collect(); let ret: String = cs.iter().filter(|x| x.is_some()).map(|_| format!("vec4<f32>({}), ", cc.join(", "))).collect();
                let m = dev.create_shader_module(ShaderModuleDescriptor { label: None, source: ShaderSource::Wgsl(format!("struct O {{ {outs}{} }} @vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4<f32> {{ return vec4<f32>(f32(i & 1u) * 4.0 - 1.0, f32(i >> 1u) * 4.0 - 1.0, 0.0, 1.0); }} @fragment fn fs() -> O {{ return O({ret}{}); }}", if d.is_some() { "@builtin(frag_depth) d: f32" } else { "" }, if d.is_some() { format!("{:?}", f(&c["cd"]) as f32) } else { String::new() }).into()) });
                let targets: Vec<Option<ColorTargetState>> = cs.iter().map(|x| x.as_ref().map(|x| ColorTargetState { format: x.1, blend: None, write_mask: if bits & 16384 != 0 { ColorWrites::ALL } else { ColorWrites::empty() } })).collect();
                let always = StencilFaceState { compare: CompareFunction::Always, fail_op: StencilOperation::Keep, depth_fail_op: StencilOperation::Keep, pass_op: if bits & 1024 != 0 { StencilOperation::Replace } else { StencilOperation::Keep } };
                pipes.push(dev.create_render_pipeline(&RenderPipelineDescriptor { label: Some("clear"), layout: None, vertex: VertexState { module: &m, entry_point: Some("vs"), compilation_options: Default::default(), buffers: &[] }, primitive: Default::default(), depth_stencil: d.map(|d| DepthStencilState { format: d.1, depth_write_enabled: Some(bits & 256 != 0), depth_compare: Some(CompareFunction::Always), stencil: if d.1.has_stencil_aspect() { StencilState { front: always, back: always, read_mask: 255, write_mask: 255 } } else { Default::default() }, bias: Default::default() }), multisample: many(fb), fragment: Some(FragmentState { module: &m, entry_point: Some("fs"), compilation_options: Default::default(), targets: &targets }), multiview_mask: None, cache: None }));
                pass.as_mut().unwrap().draws.push(Draw { pipe: pipes.len() - 1, g0: usize::MAX, at: None, g1: usize::MAX, verts: vec![], index: None, from: 0, count: 3, many: 1, view: [0.0, 0.0, w as f32, h as f32], cut: s.map(|v| v as u32), blend: None, stencil: n(&c["cs"]) as u32 }); continue;
            }
            if k == "blitFramebuffer" {
                if let Some(p) = pass.take() { ops.push(Op::Pass(p)); } let part = |b: &Value| -> Option<Texture> { let a = &fbs[n(b) as usize][if n(&c["a"][8]) & 16384 != 0 { "c" } else { "d" }]; let a = if a.is_array() { &a[0] } else { a }; Some(tex[a.get("tex").map(n)? as usize].as_ref()?.t.clone()) };
                match (part(&c["r"]), part(&c["w"])) { (Some(a), Some(b)) if a.size() == b.size() => { let z = a.size(); ops.push(Op::Copy(a, b, z)); } _ => said.push(format!("step {at}: a blit left out")) } continue;
            }
            if k.starts_with("texSubImage") {
                let a = &c["a"]; let three = k.ends_with("3D"); let id = n(&c["t"]) as usize; let Some(t) = &tex[id] else { continue }; let l = n(&a[1]) as u32; let info = &frame["textures"][id]; let (lw, lh) = ((t.t.width() >> l).max(1), (t.t.height() >> l).max(1));
                let (x, y, z, w, h, d) = if three { (n(&a[2]) as u32, n(&a[3]) as u32, n(&a[4]) as u32, n(&a[5]) as u32, n(&a[6]) as u32, n(&a[7]) as u32) } else if list(a).len() > 7 { (n(&a[2]) as u32, n(&a[3]) as u32, 0, n(&a[4]) as u32, n(&a[5]) as u32, 1) } else { (0, 0, 0, lw, lh, 1) };
                let size = t.format.block_copy_size(None).unwrap(); let mut data = vec![]; for z in z..z + d { let Some(p) = list(&info["parts"]).iter().find(|p| n(&p["l"]) as u32 == l && n(&p["z"]) as u32 == z) else { continue }; let whole = gl::texels(t.format, info["read"].as_str().unwrap(), n(&info["ch"]) as usize, &read(p["file"].as_str().unwrap())); for y in y..y + h { let o = ((y * lw + x) * size) as usize; data.extend_from_slice(&whole[o..o + (w * size) as usize]); } }
                if data.len() == (w * h * d * size) as usize { if let Some(p) = pass.take() { ops.push(Op::Pass(p)); } ops.push(Op::Write { t: t.t.clone(), level: l, at: Origin3d { x, y, z }, size: ext(w, h, d), row: w * size, data }); } else { said.push(format!("step {at}: an upload left out")); } continue;
            }
            if k != "draw" { said.push(format!("step {at}: {k} left out")); continue; }
            if pass.as_ref().is_none_or(|p| p.key.0 != fb) { if let Some(p) = pass.take() { ops.push(Op::Pass(p)); } pass = Some(open(fb, 0, None)); }
            // the program, for attributes that come in as they do here
            let pi = n(&c["p"]) as usize; let pr = &frame["programs"][pi]; let va = &vaos[n(&c["va"]) as usize]; let spot = |loc: u32| list(&va["l"]).iter().find(|a| n(&a["i"]) as u32 == loc).unwrap();
            let attrs: Vec<Attr> = list(&pr["attrs"]).iter().filter(|a| i(&a["at"]) >= 0).map(|a| { let l = spot(n(&a["at"]) as u32); let whole = [5124, 5125, 35667, 35668, 35669, 36294, 36295, 36296].contains(&n(&a["type"])); let from = if l.get("b").is_none() { if whole { S::I } else { S::F } } else { let (_, sign, float) = gl::number(n(&l["t"])); if float || l["nz"] == true { S::F } else if sign { S::I } else { S::U } }; Attr { name: a["name"].as_str().unwrap().into(), at: n(&a["at"]) as u32, from } }).collect();
            let key = attrs.iter().map(|a| format!("{:?}", a.from)).collect::<String>() + if c["z01"] == true { "z" } else { "" };
            let made = mods.entry((pi, key.clone())).or_insert_with(|| {
                let p = translate(pr["vs"].as_str().unwrap(), pr["fs"].as_str().unwrap(), &attrs, c["z01"] == true).unwrap_or_else(|e| panic!("program {pi}: {e}"));
                let m = |s: &str, l: &str| { let d = ShaderModuleDescriptor { label: Some(l), source: ShaderSource::Wgsl(s.into()) }; if checked { dev.create_shader_module(d) } else { /* (the same as the browser's: ours, known to end and to stay inside) */ unsafe { dev.create_shader_module_trusted(d, ShaderRuntimeChecks::unchecked()) } } };
                let (vs, fs) = (m(&p.vertex, &format!("{pi}.vs")), m(&p.fragment, &format!("{pi}.fs"))); Arc::new(Made { p, vs, fs })
            }).clone(); let p = &made.p;
            // its loose uniforms, as last set
            if !c["u"].is_null() { last.insert(pi, c["u"].clone()); last_at.retain(|k, _| k.0 != pi); }
            let at_u = (p.size > 0).then(|| *last_at.entry((pi, key.clone())).or_insert_with(|| {
                let mut b = vec![0u8; p.size]; let vals = &last[&pi]; let names: Vec<(&str, u64)> = list(&pr["u"]).iter().map(|u| (u["name"].as_str().unwrap(), n(&u["type"]))).filter(|u| !is_sampler(u.1)).collect();
                for s in &p.uniforms { let Some(k) = names.iter().position(|u| u.0 == s.name) else { continue }; for (e, v) in list(&vals[k]).iter().enumerate().take(s.count) {
                    let o = s.at + e * s.step; let num = |v: &Value| -> [u8; 4] { let x = v.as_f64().unwrap_or(if v == &Value::Bool(true) { 1.0 } else { 0.0 }); match s.ty.scalar() { S::F => (x as f32).to_le_bytes(), S::I => (x as i32).to_le_bytes(), _ => (x as i64 as u32).to_le_bytes() } };
                    let l: Vec<[u8; 4]> = match v { Value::Array(l) => l.iter().map(num).collect(), v => vec![num(v)] }; let rows = if let Ty::Mat(_, r) = s.ty { r as usize } else { 4 }; let gap = if rows == 2 { 8 } else { 16 };
                    for (i, x) in l.iter().enumerate() { let o = o + i / rows * gap + i % rows * 4; b[o..o + 4].copy_from_slice(x); }
                } }
                let o = room; room += b.len().next_multiple_of(align); bytes.push((o, b)); o
            }) as u32);
            // group 0: the uniforms
            let gk = format!("{pi}|{key}|{}", c["ub"]); let lk0 = format!("0|{}|{:?}", p.size > 0, p.blocks); let see = |v, fr| if v && fr { ShaderStages::VERTEX_FRAGMENT } else if v { ShaderStages::VERTEX } else { ShaderStages::FRAGMENT };
            let l0 = layouts.entry(lk0.clone()).or_insert_with(|| { let mut e = vec![]; let u = |binding, visibility, has_dynamic_offset| BindGroupLayoutEntry { binding, visibility, ty: BindingType::Buffer { ty: BufferBindingType::Uniform, has_dynamic_offset, min_binding_size: None }, count: None }; if p.size > 0 { e.push(u(0, ShaderStages::VERTEX_FRAGMENT, true)); } for (k, b) in p.blocks.iter().enumerate() { e.push(u(k as u32 + 1, see(b.vertex, b.fragment), false)); } dev.create_bind_group_layout(&BindGroupLayoutDescriptor { label: None, entries: &e }) }).clone();
            let g0i = *g0_of.entry(gk).or_insert_with(|| { let mut e = vec![]; if p.size > 0 { e.push(BindGroupEntry { binding: 0, resource: BindingResource::Buffer(BufferBinding { buffer: &loose, offset: 0, size: BufferSize::new(p.size as u64) }) }); }
                for (k, b) in p.blocks.iter().enumerate() { let u = list(&c["ub"]).iter().find(|u| u[0] == b.name.as_str()).unwrap_or_else(|| panic!("no block {}", b.name)); e.push(BindGroupEntry { binding: k as u32 + 1, resource: BindingResource::Buffer(BufferBinding { buffer: &buffers[n(&u[1]) as usize], offset: n(&u[2]), size: BufferSize::new(n(&u[3])) }) }); } g0.push(dev.create_bind_group(&BindGroupDescriptor { label: None, layout: &l0, entries: &e })); g0.len() - 1 });
            // group 1: the textures, each with its sampler
            let bound: Vec<(i64, i64)> = p.textures.iter().map(|t| list(&c["t"]).iter().find(|x| x[0] == t.name.as_str() || x[0].as_str() == t.name.strip_suffix("[0]")).map_or_else(|| { said.push(format!("program {pi}: no texture for {}", t.name)); (-1, -1) }, |x| (i(&x[1]), i(&x[2])))).collect(); let real = |id: i64| if id < 0 { None } else { tex[id as usize].as_ref() }; let fits = |t: &clay_shaders::Texture, id: i64| real(id).filter(|x| t.shadow == false || x.format.has_depth_aspect());
            let hard: Vec<bool> = p.textures.iter().zip(&bound).map(|(t, b)| !t.shadow && t.scalar == S::F && fits(t, b.0).is_some_and(|x| x.format.has_depth_aspect())).collect(); let dim = |t: &clay_shaders::Texture| match t.dim { Dim::D2 => TextureViewDimension::D2, Dim::Array => TextureViewDimension::D2Array, Dim::Cube => TextureViewDimension::Cube, Dim::D3 => TextureViewDimension::D3 };
            let lk1 = format!("1|{:?}|{hard:?}", p.textures.iter().map(|t| (t.dim, t.scalar, t.shadow, t.vertex, t.fragment)).collect::<Vec<_>>());
            let l1 = layouts.entry(lk1.clone()).or_insert_with(|| { let mut e = vec![]; for (k, t) in p.textures.iter().enumerate() { let visibility = see(t.vertex, t.fragment);
                e.push(BindGroupLayoutEntry { binding: 2 * k as u32, visibility, ty: BindingType::Texture { sample_type: if t.shadow { TextureSampleType::Depth } else { match t.scalar { S::F => TextureSampleType::Float { filterable: !hard[k] }, S::I => TextureSampleType::Sint, _ => TextureSampleType::Uint } }, view_dimension: dim(t), multisampled: false }, count: None });
                if t.scalar == S::F { e.push(BindGroupLayoutEntry { binding: 2 * k as u32 + 1, visibility, ty: BindingType::Sampler(if t.shadow { SamplerBindingType::Comparison } else if hard[k] { SamplerBindingType::NonFiltering } else { SamplerBindingType::Filtering }), count: None }); } } dev.create_bind_group_layout(&BindGroupLayoutDescriptor { label: None, entries: &e }) }).clone();
            let g1i = *g1_of.entry(format!("{lk1}|{bound:?}")).or_insert_with(|| {
                let mut vs = vec![]; let mut ss = vec![];
                for (k, t) in p.textures.iter().enumerate() {
                    let (id, si) = bound[k]; let s = if si >= 0 { list(&list(&frame["samplers"])[si as usize]) } else { &[] };
                    vs.push(if let Some(x) = fits(t, id).filter(|x| x.dim == dim(t)) { let base = s.get(8).map_or(0, |v| n(v) as u32).min(x.levels - 1); let top = s.get(9).map_or(1000, |v| n(v) as u32).min(x.levels - 1); x.t.create_view(&TextureViewDescriptor { dimension: Some(x.dim), aspect: if x.format.has_depth_aspect() { TextureAspect::DepthOnly } else { TextureAspect::All }, base_mip_level: base, mip_level_count: Some(top - base + 1), ..Default::default() }) }
                    else { none.entry(format!("{:?}{:?}{}", t.dim, t.scalar, t.shadow)).or_insert_with(|| { let fm = if t.shadow { TextureFormat::Depth32Float } else { match t.scalar { S::F => TextureFormat::Rgba8Unorm, S::I => TextureFormat::Rgba8Sint, _ => TextureFormat::Rgba8Uint } }; make(1, 1, if t.dim == Dim::Cube { 6 } else { 1 }, 1, if t.dim == Dim::D3 { TextureDimension::D3 } else { TextureDimension::D2 }, fm, TextureUsages::TEXTURE_BINDING).create_view(&TextureViewDescriptor { dimension: Some(dim(t)), ..Default::default() }) }).clone() });
                    if id >= 0 && fits(t, id).is_none_or(|x| x.dim != dim(t)) { said.push(format!("program {pi}: {} does not fit texture {id}", t.name)); }
                    ss.push(samplers.entry((si, t.shadow, hard[k])).or_insert_with(|| { let g = |k: usize, d: u64| s.get(k).map_or(d, n); let (min, mag) = (g(0, 9728), g(1, 9728)); let lin = |m: u64| if !hard[k] && [9729, 9985, 9987].contains(&m) { FilterMode::Linear } else { FilterMode::Nearest }; let mips = min >= 9984; let soft = mips && [9986, 9987].contains(&min) && !hard[k];
                        let an = if lin(min) == FilterMode::Linear && lin(mag) == FilterMode::Linear && soft { s.get(7).map_or(1.0, f).clamp(1.0, 16.0) as u16 } else { 1 };
                        dev.create_sampler(&SamplerDescriptor { label: None, address_mode_u: gl::wrap(g(2, 0)), address_mode_v: gl::wrap(g(3, 0)), address_mode_w: gl::wrap(g(4, 0)), mag_filter: lin(mag), min_filter: lin(min), mipmap_filter: if soft { MipmapFilterMode::Linear } else { MipmapFilterMode::Nearest }, lod_min_clamp: if mips { s.get(10).map_or(0.0, f).max(0.0) as f32 } else { 0.0 }, lod_max_clamp: if mips { s.get(11).map_or(32.0, f).clamp(0.0, 32.0) as f32 } else { 0.25 }, compare: t.shadow.then(|| gl::compare(g(6, 515))), anisotropy_clamp: an, border_color: None }) }).clone());
                }
                let e: Vec<BindGroupEntry> = p.textures.iter().enumerate().flat_map(|(k, t)| [Some(BindGroupEntry { binding: 2 * k as u32, resource: BindingResource::TextureView(&vs[k]) }), (t.scalar == S::F).then(|| BindGroupEntry { binding: 2 * k as u32 + 1, resource: BindingResource::Sampler(&ss[k]) })]).flatten().collect();
                g1.push(dev.create_bind_group(&BindGroupDescriptor { label: None, layout: &l1, entries: &e })); g1.len() - 1
            });
            // corners: attributes that lie in one buffer at one step come in together
            struct Slot { buf: usize, base: u64, step: u64, each: bool, attrs: Vec<VertexAttribute> } let mut slots: Vec<Slot> = vec![];
            for loc in &p.attributes {
                let a = spot(*loc); let from = attrs.iter().filter(|a| a.at <= *loc).max_by_key(|a| a.at).unwrap().from;
                if a.get("b").is_none() { let v = &a["v"]; let k = format!("still {v}"); let (b, _) = *turned.entry(k).or_insert_with(|| { let d: Vec<u8> = (0..4).flat_map(|k| if from == S::F { (f(&v[k]) as f32).to_le_bytes() } else { (f(&v[k]) as i32).to_le_bytes() }).collect(); buffers.push(buffer(&d, all)); raw.push(d); (buffers.len() - 1, 0) }); slots.push(Slot { buf: b, base: 0, step: 0, each: true, attrs: vec![VertexAttribute { format: if from == S::F { VertexFormat::Float32x4 } else { VertexFormat::Sint32x4 }, offset: 0, shader_location: *loc }] }); continue; }
                let (b, t, mut cn, nz) = (n(&a["b"]) as usize, n(&a["t"]), n(&a["n"]) as usize, a["nz"] == true); let one = gl::number(t).0; let mut o = n(&a["o"]); let mut st = n(&a["s"]); if st == 0 { st = (one * cn) as u64; } let div = n(&a["d"]); let mut buf = b;
                if st % 4 != 0 || o % (one as u64 * cn as u64).min(4) != 0 || (cn == 3 && one < 4) {
                    let wide = (one * cn).next_multiple_of(4); let (nb, _) = *turned.entry(format!("{b} {o} {st} {t} {cn} {nz}")).or_insert_with(|| { let d = &raw[b]; let mut x = vec![]; let mut at = o as usize; while at + one * cn <= d.len() { x.extend_from_slice(&d[at..at + one * cn]); for k in 0..(wide - one * cn) { x.push(if nz { if gl::number(t).1 && k % one == one - 1 { 127 } else { 255 } } else { (k % one == 0) as u8 }); } at += st as usize; } buffers.push(buffer(&x, all)); raw.push(x); (buffers.len() - 1, 0) });
                    buf = nb; o = 0; st = wide as u64; if cn == 3 { cn = 4; }
                }
                let at = |offset| VertexAttribute { format: gl::vertex(t, cn, nz), offset, shader_location: *loc }; let step = if div > 1 { 0 } else { st };
                if let Some(s) = slots.iter_mut().find(|s| s.buf == buf && s.step == step && step > 0 && s.each == (div > 0) && o >= s.base && o + (one * cn) as u64 <= s.base + step) { let off = o - s.base; s.attrs.push(at(off)); }
                else { let base = if step > 0 && buf == b { o - o % st } else { o }; let base = if o - base + (one * cn) as u64 > st { o } else { base }; slots.push(Slot { buf, base, step, each: div > 0, attrs: vec![at(o - base)] }); }
            }
            // (more buffers than a browser takes, which is 8: those that go a step at a time together laced into one, then those that stand still)
            for (still, each) in [(false, false), (false, true), (true, true)] {
                if slots.len() <= dev.limits().max_vertex_buffers as usize { break; }
                let (mut some, rest): (Vec<Slot>, Vec<Slot>) = slots.into_iter().partition(|s| (s.step == 0) == still && s.each == each); slots = rest; if some.len() < 2 { slots.append(&mut some); continue; }
                let room = |s: &Slot| s.attrs.iter().map(|a| a.offset + a.format.size()).max().unwrap(); let wide = |s: &Slot| if still { room(s) } else { s.step }; let step: u64 = some.iter().map(wide).sum();
                let (b, _) = *turned.entry(format!("laced {:?}", some.iter().map(|s| (s.buf, s.base, s.step)).collect::<Vec<_>>())).or_insert_with(|| { let many = if still { 1 } else { some.iter().map(|s| (raw[s.buf].len() as u64 - s.base + s.step - room(s)) / s.step).min().unwrap() }; let mut x = vec![0u8; (step * many) as usize]; for k in 0..many { let mut o = k * step; for s in &some { let from = (s.base + k * s.step) as usize; let n = (wide(s) as usize).min(raw[s.buf].len() - from); x[o as usize..o as usize + n].copy_from_slice(&raw[s.buf][from..from + n]); o += wide(s); } } buffers.push(buffer(&x, all)); raw.push(x); (buffers.len() - 1, 0) });
                let mut o = 0; let mut attrs = vec![]; for s in &some { attrs.extend(s.attrs.iter().map(|a| VertexAttribute { offset: a.offset + o, ..*a })); o += wide(s); } slots.push(Slot { buf: b, base: 0, step: if still { 0 } else { step }, each, attrs });
            }
            // the pipeline
            let (cs, d, w, h) = views(fb); let mode = n(&c["a"][0]); let shape: Vec<String> = slots.iter().map(|s| format!("{} {} {:?}", s.step, s.each, s.attrs)).collect();
            let pk = format!("{}|{}|{pi}|{key}|{lk0}|{lk1}|{shape:?}|{mode}|{:?}|{:?}|{}|{}|{}|{}|{}|{}|{}|{}", fb < 0, c["a2c"], cs.iter().map(|c| c.as_ref().map(|c| c.1)).collect::<Vec<_>>(), d.as_ref().map(|d| d.1), c["cull"], c["front"], c["depth"], c["dw"], c["cm"], c["blend"], c["po"], c["st"]);
            let pipe = *pipe_of.entry(pk).or_insert_with(|| {
                let bl = c["blend"].as_array().map(|b| { let e = |s: usize, d: usize, o: usize| { let o = gl::operation(n(&b[o])); let m = matches!(o, BlendOperation::Min | BlendOperation::Max); BlendComponent { src_factor: if m { BlendFactor::One } else { gl::factor(n(&b[s])) }, dst_factor: if m { BlendFactor::One } else { gl::factor(n(&b[d])) }, operation: o } }; BlendState { color: e(0, 1, 4), alpha: e(2, 3, 5) } });
                let mask = [ColorWrites::RED, ColorWrites::GREEN, ColorWrites::BLUE, ColorWrites::ALPHA].into_iter().enumerate().filter(|(k, _)| c["cm"][k] == true).fold(ColorWrites::empty(), |a, b| a | b.1);
                let targets: Vec<Option<ColorTargetState>> = cs.iter().enumerate().map(|(k, x)| x.as_ref().map(|x| ColorTargetState { format: x.1, blend: bl, write_mask: if p.fragment.contains(&format!("@location({k}) o{k}:")) { mask } else { ColorWrites::empty() } })).collect();
                let side = |k: usize, fs: usize| { let s = &c["st"]; StencilFaceState { compare: gl::compare(n(&s[k])), fail_op: gl::stencil(n(&s[fs])), depth_fail_op: gl::stencil(n(&s[fs + 1])), pass_op: gl::stencil(n(&s[fs + 2])) } }; let tested = n(&c["depth"]);
                let depth = d.as_ref().map(|d| DepthStencilState { format: d.1, depth_write_enabled: Some(tested > 0 && c["dw"] == true), depth_compare: Some(if tested > 0 { gl::compare(tested) } else { CompareFunction::Always }), stencil: if c["st"].is_null() || !d.1.has_stencil_aspect() { Default::default() } else { StencilState { front: side(0, 4), back: side(7, 11), read_mask: n(&c["st"][2]) as u32, write_mask: n(&c["st"][3]) as u32 } }, bias: if c["po"].is_null() || mode != 4 { Default::default() } else { DepthBiasState { constant: f(&c["po"][1]) as i32, slope_scale: f(&c["po"][0]) as f32, clamp: 0.0 } } });
                let bufs: Vec<Option<VertexBufferLayout>> = slots.iter().map(|s| Some(VertexBufferLayout { array_stride: s.step, step_mode: if s.each { VertexStepMode::Instance } else { VertexStepMode::Vertex }, attributes: &s.attrs })).collect(); let pl = dev.create_pipeline_layout(&PipelineLayoutDescriptor { label: None, bind_group_layouts: &[Some(&l0), Some(&l1)], immediate_size: 0 });
                pipes.push(dev.create_render_pipeline(&RenderPipelineDescriptor { label: Some(&format!("program {pi}, step {at}")), layout: Some(&pl), vertex: VertexState { module: &made.vs, entry_point: Some("vs"), compilation_options: Default::default(), buffers: &bufs },
                    // (y is turned over, so front faces go the other way round)
                    primitive: PrimitiveState { topology: match mode { 0 => PrimitiveTopology::PointList, 1 => PrimitiveTopology::LineList, 3 => PrimitiveTopology::LineStrip, 5 => PrimitiveTopology::TriangleStrip, _ => PrimitiveTopology::TriangleList }, front_face: if n(&c["front"]) == 2305 { FrontFace::Cw } else { FrontFace::Ccw }, cull_mode: match n(&c["cull"]) { 1029 => Some(Face::Back), 1028 => Some(Face::Front), _ => None }, ..Default::default() },
                    depth_stencil: depth, multisample: MultisampleState { alpha_to_coverage_enabled: fb < 0 && smooth && c["a2c"] == true, ..many(fb) }, fragment: Some(FragmentState { module: &made.fs, entry_point: Some("fs"), compilation_options: Default::default(), targets: &targets }), multiview_mask: None, cache: None })); pipes.len() - 1
            });
            let a = &c["a"]; let call = c["call"].as_str().unwrap(); let many = call.ends_with("Instanced"); let (from, count, index, inst) = if call.starts_with("drawElements") { let (ty, o, e) = (n(&a[2]), n(&a[3]), n(&va["e"]) as usize); let (fm, z) = if ty == 5125 { (IndexFormat::Uint32, 4) } else { (IndexFormat::Uint16, 2) }; if ty == 5121 { said.push(format!("step {at}: one-byte corners")); } (o as u32 / z, n(&a[1]) as u32, Some((e, fm)), if many { n(&a[4]) } else { 1 }) } else { (n(&a[1]) as u32, n(&a[2]) as u32, None, if many { n(&a[3]) } else { 1 }) };
            // (a flat value is the triangle's last corner's in WebGL and its first one's here: each triangle begins one corner on)
            let (from, index) = if mode == 4 && p.vertex.contains("@interpolate(flat)") {
                let (b, _) = *turned.entry(format!("flat {index:?} {from} {count}")).or_insert_with(|| { let get = |k: u32| match index { Some((e, IndexFormat::Uint32)) => u32::from_le_bytes(raw[e][k as usize * 4..][..4].try_into().unwrap()), Some((e, _)) => u16::from_le_bytes(raw[e][k as usize * 2..][..2].try_into().unwrap()) as u32, None => k };
                    let x: Vec<u8> = (0..count / 3 * 3).flat_map(|k| get(from + k / 3 * 3 + (k % 3 + 2) % 3).to_le_bytes()).collect(); buffers.push(buffer(&x, all)); raw.push(x); (buffers.len() - 1, 0) }); (0, Some((b, IndexFormat::Uint32)))
            } else { (from, index) };
            let vp: Vec<f32> = list(&c["vp"]).iter().map(|v| f(v) as f32).collect(); let cut = c["sc"].as_array().map_or([0, 0, w, h], |s| { let (x, y) = ((i(&s[0]).max(0) as u32).min(w), (i(&s[1]).max(0) as u32).min(h)); [x, y, (n(&s[2]) as u32).min(w - x), (n(&s[3]) as u32).min(h - y)] });
            pass.as_mut().unwrap().draws.push(Draw { pipe, g0: g0i, at: at_u, g1: g1i, verts: slots.iter().map(|s| (s.buf, s.base)).collect(), index, from, count, many: inst as u32, view: [vp[0], vp[1], vp[2], vp[3]], cut, blend: (!c["blend"].is_null()).then(|| Color { r: f(&c["bc"][0]), g: f(&c["bc"][1]), b: f(&c["bc"][2]), a: f(&c["bc"][3]) }), stencil: n(&c["st"][1]) as u32 }); draws += 1;
        }
        if let Some(mut p) = pass.take() { p.last = p.into.is_some(); ops.push(Op::Pass(p)); } assert!(room <= 16 << 20, "{room} bytes of loose uniforms");
        said.push(format!("{draws} draws, {} pipelines, {} programs, {} passes, {} KB of loose uniforms in {}, {} and {} groups", pipes.len(), mods.len(), ops.iter().filter(|o| matches!(o, Op::Pass(_))).count(), room / 1024, bytes.len(), g0.len(), g1.len()));
        Replay { ops, pipes, g0, g1, buffers, loose, bytes, room: vec![0; room], textures: tex.iter().map(|t| t.as_ref().map(|t| t.t.clone())).collect(), screen, size, draws, said, upto: usize::MAX }
    }
    pub fn steps(&self) -> Vec<String> { self.ops.iter().map(|o| match o { Op::Pass(p) => format!("{} {}x{}, {} draws", p.name, p.key.1, p.key.2, p.draws.len()), Op::Copy(..) => "copy".into(), Op::Write { .. } => "write".into() }).collect() }
    pub fn passes(&self) -> Vec<String> { self.ops.iter().filter_map(|o| if let Op::Pass(p) = o { Some(format!("{} {}x{}, {} draws", p.name, p.key.1, p.key.2, p.draws.len())) } else { None }).collect() }
    /** one frame; `times`: where the card's clock is written down, two to a pass, from which place */
    pub fn frame(&mut self, dev: &Device, q: &Queue, times: Option<(&QuerySet, u32)>) -> CommandBuffer {
        for (at, b) in &self.bytes { self.room[*at..*at + b.len()].copy_from_slice(b); } if !self.room.is_empty() { q.write_buffer(&self.loose, 0, &self.room); }
        let mut e = dev.create_command_encoder(&Default::default()); let mut k = 0;
        for o in self.ops.iter().take(self.upto) { match o {
            Op::Copy(a, b, z) => e.copy_texture_to_texture(a.as_image_copy(), b.as_image_copy(), *z),
            Op::Write { t, level, at, size, row, data } => q.write_texture(TexelCopyTextureInfo { texture: t, mip_level: *level, origin: *at, aspect: TextureAspect::All }, data, TexelCopyBufferLayout { offset: 0, bytes_per_row: Some(*row), rows_per_image: Some(size.height) }, *size),
            Op::Pass(p) => {
                // (the samples themselves are not kept after the frame, as a browser does not)
                let keep = if p.last { StoreOp::Discard } else { StoreOp::Store };
                let cs: Vec<_> = p.colors.iter().map(|c| c.as_ref().map(|(view, load)| RenderPassColorAttachment { view, depth_slice: None, resolve_target: p.into.as_ref(), ops: Operations { load: *load, store: keep } })).collect();
                let mut r = e.begin_render_pass(&RenderPassDescriptor { label: Some(&p.name), color_attachments: &cs, depth_stencil_attachment: p.depth.as_ref().map(|(view, d, s)| RenderPassDepthStencilAttachment { view, depth_ops: d.map(|load| Operations { load, store: keep }), stencil_ops: s.map(|load| Operations { load, store: keep }) }), timestamp_writes: times.map(|(query_set, from)| RenderPassTimestampWrites { query_set, beginning_of_pass_write_index: Some(from + k * 2), end_of_pass_write_index: Some(from + k * 2 + 1) }), occlusion_query_set: None, multiview_mask: None }); k += 1;
                let (mut pipe, mut g0, mut g1, mut idx, mut verts, mut view, mut cut, mut st) = (usize::MAX, (usize::MAX, None), usize::MAX, usize::MAX, [(usize::MAX, 0u64); 16], [0f32; 4], [0u32; 4], u32::MAX);
                for d in &p.draws {
                    if d.pipe != pipe { r.set_pipeline(&self.pipes[d.pipe]); pipe = d.pipe; } if d.g0 != usize::MAX && (d.g0, d.at) != g0 { match d.at { Some(a) => r.set_bind_group(0, &self.g0[d.g0], &[a]), None => r.set_bind_group(0, &self.g0[d.g0], &[]) } g0 = (d.g0, d.at); } if d.g1 != usize::MAX && d.g1 != g1 { r.set_bind_group(1, &self.g1[d.g1], &[]); g1 = d.g1; }
                    for (k, v) in d.verts.iter().enumerate() { if verts[k] != *v { r.set_vertex_buffer(k as u32, self.buffers[v.0].slice(v.1..)); verts[k] = *v; } }
                    if d.view != view { r.set_viewport(d.view[0], d.view[1], d.view[2], d.view[3], 0.0, 1.0); view = d.view; } if d.cut != cut { r.set_scissor_rect(d.cut[0], d.cut[1], d.cut[2], d.cut[3]); cut = d.cut; } if let Some(b) = d.blend { r.set_blend_constant(b); } if d.stencil != st { r.set_stencil_reference(d.stencil); st = d.stencil; }
                    if let Some((b, fm)) = d.index { if b != idx { r.set_index_buffer(self.buffers[b].slice(..), fm); idx = b; } r.draw_indexed(d.from..d.from + d.count, 0, 0..d.many); } else { r.draw(d.from..d.from + d.count, 0..d.many); }
                }
            }
        } }
        e.finish()
    }
}
fn is_sampler(t: u64) -> bool { (35678..=35682).contains(&t) || (36289..=36311).contains(&t) }
