// for fronts.mjs, in the playground's page: the painted sheet as a PNG, and its depths a byte each
import * as THREE from 'three';
export async function sheet(renderer: THREE.WebGLRenderer, t: THREE.WebGLRenderTarget): Promise<string> {
  const { width: w, height: h } = t, to = new THREE.WebGLRenderTarget(w, h), px = new Uint8Array(w * h * 4), was = renderer.getRenderTarget();
  const m = new THREE.ShaderMaterial({ depthTest: false, uniforms: { t: { value: t.texture } }, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'uniform sampler2D t; void main() { vec3 c = max(texelFetch(t, ivec2(gl_FragCoord.xy), 0).rgb, 0.0); gl_FragColor = vec4(sqrt(c / (c + 8.0)), 1.0); }' });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), stage = new THREE.Scene(); quad.frustumCulled = false; stage.add(quad);
  renderer.setRenderTarget(to); renderer.render(stage, new THREE.Camera()); renderer.readRenderTargetPixels(to, 0, 0, w, h, px); renderer.setRenderTarget(was);
  const c = new OffscreenCanvas(w, h), g = c.getContext('2d')!; g.putImageData(new ImageData(new Uint8ClampedArray(px.buffer), w, h), 0, 0);
  const b = await c.convertToBlob({ type: 'image/png' }); return new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result as string); f.readAsDataURL(b); });
}

export function deep(renderer: THREE.WebGLRenderer, t: THREE.WebGLRenderTarget): { w: number; h: number; b: string } {
  const { width: w, height: h } = t, px = new Uint8Array(w * h * 4), to = new THREE.WebGLRenderTarget(w, h), was = renderer.getRenderTarget(), one = new Uint8Array(w * h);
  const m = new THREE.ShaderMaterial({ depthTest: false, uniforms: { t: { value: t.texture } }, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'uniform sampler2D t; void main() { gl_FragColor = vec4(texelFetch(t, ivec2(gl_FragCoord.xy), 0).r); }' });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), stage = new THREE.Scene(); quad.frustumCulled = false; stage.add(quad);
  renderer.setRenderTarget(to); renderer.render(stage, new THREE.Camera()); renderer.readRenderTargetPixels(to, 0, 0, w, h, px); renderer.setRenderTarget(was); for (let i = 0; i < one.length; i++) one[i] = px[i * 4];
  let s = ''; for (let i = 0; i < one.length; i += 32768) s += String.fromCharCode(...one.subarray(i, i + 32768)); return { w, h, b: btoa(s) };
}
