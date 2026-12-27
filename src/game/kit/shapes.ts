// The physics' shapes drawn over the world as the physics has them (wasm/accra-phys shapes.rs, sent 15 times a second
// while they are shown): the editor's Debug and the command line (`shapes`). One draw of lines, made the first time it is
// asked for and nothing before; in no game that ships with it off.
import * as THREE from 'three';

/** the kinds, by their bit: what each is called and its colour */
export const SHAPE_KINDS: readonly { name: string; colour: string }[] = [
  { name: 'Ground', colour: '#6f8f5a' }, { name: 'Buildings', colour: '#8fa7c4' }, { name: 'Props', colour: '#d9a441' }, { name: 'Vehicles', colour: '#3fb6ff' },
  { name: 'People', colour: '#5fe08a' }, { name: 'Ragdolls', colour: '#ff7ad1' }, { name: 'Sensors', colour: '#b07cff' }, { name: 'Broken pieces', colour: '#ff9a5a' },
  { name: 'Street cars', colour: '#2f7fa8' }, { name: 'Street people', colour: '#3a9a63' }, { name: 'Contacts', colour: '#ff3b30' },
];
export const ALL_SHAPES = (1 << SHAPE_KINDS.length) - 1;

export class ShapeLines {
  private now: THREE.InterleavedBuffer | null = null;
  private readonly geo = new THREE.BufferGeometry();
  readonly object: THREE.LineSegments;
  /** lines drawn, and what drawing them out cost the game's worker (ms) */
  lines = 0; ms = 0;
  constructor() {
    const mat = new THREE.ShaderMaterial({
      uniforms: { uCol: { value: SHAPE_KINDS.map((k) => new THREE.Color(k.colour)) }, uThrough: { value: 1 } },
      vertexShader: `attribute float kind; varying vec3 vC; varying float vA; uniform vec3 uCol[${SHAPE_KINDS.length}];
        void main(){ float k = mod(kind, 16.0); vC = uCol[int(k + 0.5)]; vA = kind > 15.5 ? 0.45 : 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: 'varying vec3 vC; varying float vA; void main(){ gl_FragColor = vec4(vC, vA); }',
      transparent: true, depthWrite: false, depthTest: false, fog: false, toneMapped: false,
    });
    this.object = new THREE.LineSegments(this.geo, mat);
    this.object.frustumCulled = false;
    this.object.renderOrder = 900;
    this.object.name = 'physics shapes';
  }
  take(at: readonly number[], v: Float32Array, ms: number): void {
    // (a buffer for the most lines so far: the GPU's is made again only when there are more)
    if (v.length > (this.now?.array.length ?? 0)) {
      this.geo.dispose();
      const b = new THREE.InterleavedBuffer(new Float32Array(Math.ceil(v.length * 1.3 / 4) * 4), 4).setUsage(THREE.DynamicDrawUsage);
      this.geo.setAttribute('position', new THREE.InterleavedBufferAttribute(b, 3, 0));
      this.geo.setAttribute('kind', new THREE.InterleavedBufferAttribute(b, 1, 3));
      this.now = b;
    }
    const b = this.now;
    if (b) { (b.array as Float32Array).set(v); b.clearUpdateRanges(); b.addUpdateRange(0, v.length); b.needsUpdate = true; }
    this.geo.setDrawRange(0, v.length / 4);
    this.object.position.set(at[0], at[1], at[2]);
    this.lines = v.length / 8; this.ms = ms;
  }
  dispose(): void { this.object.removeFromParent(); this.geo.dispose(); (this.object.material as THREE.Material).dispose(); }
}
