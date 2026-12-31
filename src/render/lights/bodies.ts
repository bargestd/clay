// The lit face of a placed light (docs/research/placeable-lights): its bulb, tube, panel or disc drawn where it is, at its size,
// in its colour and as bright as its candela over its area says, read from the lights' block in the vertex shader (no CPU
// work): so what is seen flickers, dims and goes out with the light it casts. One instanced draw of a small box a light,
// rounded in the shader; none where no light asks for it. A light carried by a model has the model's own lamp: `body` off.
import * as THREE from 'three';
import { LL_PARS_SHAPES } from './glsl';

const VERT = /* glsl */ `
${LL_PARS_SHAPES}
attribute float aI;
varying vec3 vCol;
varying vec3 vN;
varying vec3 vP;
void main() {
  int i = int(aI);
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  if (float(i) + 0.5 > llHead[1].w) return;
  vec4 A = llL[i * 4], B = llL[i * 4 + 1], C = llL[i * 4 + 2], D = llL[i * 4 + 3], X = llE[i * 2];
  int f = int(D.z);
  if ((f & 16384) == 0) return;
  int sh = (f >> 7) & 3;
  vec3 a = X.xyz, w = dot(B.xyz, B.xyz) > 0.5 ? B.xyz : normalize(cross(a, vec3(0.31, 0.9, 0.3))), b = cross(a, w), p = position, s = normalize(p), at;
  float area;
  if (sh == 0) { float r = max(sqrt(D.x), 0.012); at = s * r; area = 3.1416 * r * r; }
  else if (sh == 1) {
    float r = max(sqrt(D.x), 0.012), l = max(X.w - r, 0.0);
    at = a * (sign(p.x) * l) + (a * s.x + b * s.y + w * s.z) * r; area = 4.0 * X.w * r;
  } else {
    vec2 q = sh == 3 ? normalize(p.xy + 1e-5) * max(abs(p.x), abs(p.y)) : p.xy;
    // (its lit side on the light itself, a centimetre and a half of it behind)
    at = a * q.x * X.w + b * q.y * D.x + w * ((p.z - 1.0) * 0.0075); area = sh == 3 ? 3.1416 * X.w * X.w : 4.0 * X.w * D.x;
  }
  vN = sh > 1 ? w : normalize(at);
  vP = A.xyz + at;
  // (what the picture can show of its brightness: compressed, its colour kept until the bloom takes it)
  vec3 L = C.rgb / area;
  float y = max(dot(L, vec3(0.2126, 0.7152, 0.0722)), 1e-5);
  vCol = L / y * (6.0 * y / (y + 14.0));
  if (sh > 1 && p.z < 0.9) vCol *= 0.02;
  gl_Position = projectionMatrix * vec4(vP, 1.0);
}`;
const FRAG = /* glsl */ `
varying vec3 vCol;
varying vec3 vN;
varying vec3 vP;
void main() {
  float e = abs(dot(normalize(vN), normalize(vP)));
  gl_FragColor = vec4(vCol * (0.6 + 0.4 * e), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class LightBodies {
  readonly mesh: THREE.Mesh;
  private readonly geometry = new THREE.InstancedBufferGeometry();

  constructor(scene: THREE.Scene, cap: number) {
    const box = new THREE.BoxGeometry(2, 2, 2, 4, 6, 6), g = this.geometry;
    g.setIndex(box.getIndex());
    g.setAttribute('position', box.getAttribute('position'));
    g.setAttribute('aI', new THREE.InstancedBufferAttribute(Float32Array.from({ length: cap }, (_, i) => i), 1));
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.name = 'light bodies';
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  frame(kept: number): void {
    this.geometry.instanceCount = kept;
    this.mesh.visible = kept > 0;
  }
}
