import * as THREE from 'three';

/**
 * Key-light depth map of head and hair, read by every material as a deep-opacity
 * approximation: transmittance falls off exponentially with the distance a point
 * lies behind the first occluder. One cheap depth pass gives soft, volumetric
 * self-shadowing inside the hair and soft hair shadows on the skin.
 */
export class HairShadow {
  readonly target: THREE.WebGLRenderTarget;
  readonly camera: THREE.OrthographicCamera;
  readonly scene = new THREE.Scene();
  readonly uniforms: Record<string, THREE.IUniform>;
  private readonly center = new THREE.Vector3(0, -0.035, -0.01);
  private readonly radius = 0.26;
  private lastDir = new THREE.Vector3(0, 0, 0);
  dirty = true;

  constructor(size = 2048) {
    const depth = new THREE.DepthTexture(size, size, THREE.UnsignedIntType);
    depth.minFilter = THREE.NearestFilter;
    depth.magFilter = THREE.NearestFilter;
    this.target = new THREE.WebGLRenderTarget(size, size, { depthTexture: depth, depthBuffer: true });
    this.target.texture.generateMipmaps = false;
    const half = 0.2;
    this.camera = new THREE.OrthographicCamera(-half, half, half, -half, 0.01, this.radius * 2);
    this.uniforms = {
      uShadowMap: { value: depth },
      uShadowTexel: { value: new THREE.Vector2(1 / size, 1 / size) },
      uShadowRange: { value: this.camera.far - this.camera.near },
      uShadowEnabled: { value: 1 },
      uShadowMatrix: { value: new THREE.Matrix4() },
    };
  }

  update(renderer: THREE.WebGLRenderer, lightDir: THREE.Vector3, force = false) {
    if (!force && !this.dirty && lightDir.equals(this.lastDir)) return;
    this.lastDir.copy(lightDir);
    this.dirty = false;
    this.camera.position.copy(this.center).addScaledVector(lightDir, this.radius);
    this.camera.up.set(0, 1, 0);
    if (Math.abs(lightDir.y) > 0.99) this.camera.up.set(0, 0, 1);
    this.camera.lookAt(this.center);
    this.camera.updateMatrixWorld(true);
    this.camera.updateProjectionMatrix();
    // World → [0,1]³ shadow texture space.
    const m = this.uniforms.uShadowMatrix.value as THREE.Matrix4;
    m.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    m.multiply(this.camera.projectionMatrix).multiply(this.camera.matrixWorldInverse);

    const prevTarget = renderer.getRenderTarget();
    const prevAutoClear = renderer.autoClear;
    renderer.autoClear = true;
    renderer.setRenderTarget(this.target);
    renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(prevTarget);
    renderer.autoClear = prevAutoClear;
  }

  dispose() {
    this.target.dispose();
  }
}
