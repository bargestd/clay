//! What comes out is WGSL that holds: the things of GLSL that WGSL has no word for, each once, read and checked by naga.
use clay_shaders::{translate, tree::S, Attr};
const VS: &str = r#"#version 300 es
#define PUSH(p) p.z -= 0.001 * p.w
uniform mat4 m; uniform mat3 turn; uniform float many[5]; uniform highp usampler2D cells;
in vec3 position; in vec4 aPrm; flat out vec4 vPrm; out vec2 vUv;
bool snap(inout vec2 p, out float g) { g = 0.0; if (p.x < 0.0) return false; p += 1.0; g = p.y; return true; }
void main() {
  vec2 q = position.xz; float g; int i = 0;
  if (snap(q, g) && many[i++] > 0.5) q.y += many[i];
  for (int k = 0; k < 4; k++) { if (k == 2) continue; q.x += float(texelFetch(cells, ivec2(k, 0), 0).r) * mod(q.y, 3.0); }
  vPrm = aPrm; vUv = q; gl_Position = m * vec4(turn * position + vec3(q, g), 1.0); PUSH(gl_Position);
}"#;
const FS: &str = r#"#version 300 es
precision highp float;
uniform sampler2D pic[2]; uniform highp sampler2DShadow shade; uniform vec3 tint;
flat in vec4 vPrm; in vec2 vUv; out vec4 o;
void main() {
  int kind = int(vPrm.x + 0.5); vec3 c = kind > 1 ? texture(pic[0], vUv).rgb : textureLod(pic[1], vUv, 2.0).rgb;
  switch (kind) { case 0: c *= tint; break; case 1: default: c += dFdx(vUv.x); }
  if (c.r < 0.004) discard;
  o = vec4(c * texture(shade, vec3(vUv, 0.5)), 1.0);
}"#;
#[test]
fn both_stages_hold() {
    for z01 in [false, true] {
        let p = translate(VS, FS, &[Attr { name: "position".into(), at: 0, from: S::F }, Attr { name: "aPrm".into(), at: 1, from: S::U }], z01).unwrap();
        for s in [&p.vertex, &p.fragment] {
            let m = naga::front::wgsl::parse_str(s).unwrap_or_else(|e| panic!("{}\n{s}", e.emit_to_string(s)));
            naga::valid::Validator::new(naga::valid::ValidationFlags::all(), naga::valid::Capabilities::all()).validate(&m).unwrap_or_else(|e| panic!("{}\n{s}", e.emit_to_string(s)));
        }
        assert!(p.vertex.contains("@interpolate(flat)") && p.textures.iter().any(|t| t.name == "pic[1]"));
    }
}
