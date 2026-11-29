import * as THREE from 'three';
import { LIGHT_COUNT } from './glsl';

export interface LightSetup {
  /** Key light azimuth/elevation in degrees (azimuth 0 = from the front, 90 = from the character's left). */
  keyAzimuth: number;
  keyElevation: number;
  keyIntensity: number;
  fillIntensity: number;
  rimIntensity: number;
  ambient: number;
}

export const DEFAULT_LIGHTS: LightSetup = {
  keyAzimuth: 35,
  keyElevation: 38,
  keyIntensity: 2.4,
  fillIntensity: 0.5,
  rimIntensity: 2.6,
  ambient: 0.6,
};

function dirFromAngles(az: number, el: number): THREE.Vector3 {
  const a = THREE.MathUtils.degToRad(az), e = THREE.MathUtils.degToRad(el);
  return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)).normalize();
}

/** Shared light uniforms: key (warm), fill (cool, opposite side), rim (behind, above). */
export class LightRig {
  readonly uniforms: Record<string, THREE.IUniform> = {
    uLightDir: { value: Array.from({ length: LIGHT_COUNT }, () => new THREE.Vector3()) },
    uLightColor: { value: Array.from({ length: LIGHT_COUNT }, () => new THREE.Vector3()) },
    uSkyColor: { value: new THREE.Vector3() },
    uGroundColor: { value: new THREE.Vector3() },
    uUp: { value: new THREE.Vector3(0, 1, 0) },
  };
  setup: LightSetup = { ...DEFAULT_LIGHTS };
  /**
   * The turn that takes the room's directions into the head's own space. Everything is
   * drawn in the head's space, so a head that is tilted in the room is drawn by turning
   * the room (its lights, its "up", the camera and gravity) the other way about the head.
   */
  private readonly frame = new THREE.Quaternion();

  constructor() {
    this.apply(this.setup);
  }

  get keyDirection(): THREE.Vector3 {
    return this.uniforms.uLightDir.value[0] as THREE.Vector3;
  }

  /** Turn the room about the head: `q` takes the room's directions into the head's own space. */
  setFrame(q: THREE.Quaternion) {
    if (this.frame.equals(q)) return;
    this.frame.copy(q);
    this.apply(this.setup);
  }

  apply(s: LightSetup) {
    this.setup = { ...s };
    const dirs = this.uniforms.uLightDir.value as THREE.Vector3[];
    const cols = this.uniforms.uLightColor.value as THREE.Vector3[];
    dirs[0].copy(dirFromAngles(s.keyAzimuth, s.keyElevation)).applyQuaternion(this.frame);
    dirs[1].copy(dirFromAngles(s.keyAzimuth - 105, 12)).applyQuaternion(this.frame);
    dirs[2].copy(dirFromAngles(s.keyAzimuth + 155, 42)).applyQuaternion(this.frame);
    (this.uniforms.uUp.value as THREE.Vector3).set(0, 1, 0).applyQuaternion(this.frame);
    cols[0].set(1.0, 0.95, 0.88).multiplyScalar(s.keyIntensity);
    cols[1].set(0.97, 0.98, 1.0).multiplyScalar(s.fillIntensity);
    cols[2].set(1.0, 0.97, 0.94).multiplyScalar(s.rimIntensity);
    (this.uniforms.uSkyColor.value as THREE.Vector3).set(0.42, 0.425, 0.435).multiplyScalar(s.ambient);
    (this.uniforms.uGroundColor.value as THREE.Vector3).set(0.12, 0.11, 0.1).multiplyScalar(s.ambient);
  }
}
