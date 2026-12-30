// What is written on the Pesa Link: one small picture, drawn once at load. Its cells are those wasm/accra-train pesa.rs asks for, in 255ths of the
// width and 128ths of the height: the display's row over the top, the maker's name, the class, the danger sign, the number, the star, the bars, and the
// line of data along the foot.
import * as THREE from 'three';

const W = 2048, H = 1024, ux = W / 256, uy = H / 128;
export function marksTexture(line: string, aniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  const text = (t: string, x: number, y: number, size: number, font: string, colour = '#16181a', spread?: number): void => { g.font = `${font.replace('$', `${size * uy}px`)}`; g.fillStyle = colour; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x * ux, y * uy, spread ? spread * ux : undefined); };
  // the display: small round lamps, white, the words by the pixels of a small picture of them
  const nx = 176, ny = 22, small = document.createElement('canvas');
  small.width = nx; small.height = ny;
  const s = small.getContext('2d', { willReadFrequently: true })!;
  s.fillStyle = '#fff'; s.font = 'bold 21px "Arial Narrow", Arial, sans-serif'; s.textBaseline = 'middle';
  s.textAlign = 'left'; s.fillText('2', 5, 12.5); s.textAlign = 'center'; s.fillText(line, nx * 0.56, 12.5, nx * 0.8);
  const px = s.getImageData(0, 0, nx, ny).data, dx = W / nx, dy = (64 * uy) / ny;
  g.fillStyle = '#0b0c0d'; g.fillRect(0, 0, W, 64 * uy);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { g.fillStyle = px[(j * nx + i) * 4 + 3] > 110 ? '#f4f6ff' : '#17191b'; g.beginPath(); g.ellipse((i + 0.5) * dx, (j + 0.5) * dy, dx * 0.42, dy * 0.42, 0, 0, 7); g.fill(); }
  // the maker's name under its bow
  text('pesa', 30, 81, 19, '300 $ "Helvetica Neue", Arial, sans-serif', '#2d3135'); text('Bydgoszcz SA', 30, 93, 5, '$ "Helvetica Neue", Arial, sans-serif', '#4a4f54');
  g.strokeStyle = '#2d3135'; g.lineWidth = uy * 0.7; g.beginPath(); g.moveTo(6 * ux, 87 * uy); g.lineTo(6 * ux, 68 * uy); g.quadraticCurveTo(46 * ux, 66 * uy, 58 * ux, 84 * uy); g.stroke();
  text('2', 72, 81, 28, '$ "Helvetica Neue", Arial, sans-serif');
  // danger: high voltage
  g.beginPath(); g.moveTo(112 * ux, 66 * uy); g.lineTo(126 * ux, 94 * uy); g.lineTo(98 * ux, 94 * uy); g.closePath(); g.fillStyle = '#f2c21a'; g.fill(); g.strokeStyle = '#141414'; g.lineWidth = uy * 1.4; g.lineJoin = 'round'; g.stroke();
  g.beginPath(); for (const [k, [x, y]] of [[113.5, 73], [109, 83.5], [112, 83.5], [110.5, 91], [115.5, 80.5], [112.4, 80.5]].entries()) if (k) g.lineTo(x * ux, y * uy); else g.moveTo(x * ux, y * uy); g.closePath(); g.fillStyle = '#141414'; g.fill();
  text('002', 160, 81.5, 27, 'italic $ "Helvetica Neue", Arial, sans-serif', '#33373a');
  g.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 5, r = k & 1 ? 6 : 15.5; g.lineTo((208 + r * Math.cos(a)) * ux, (81 + r * Math.sin(a)) * uy); } g.closePath(); g.fillStyle = '#121212'; g.fill();
  g.fillStyle = '#121212';
  for (let k = 0; k < 4; k++) { const x = 226.5 + k * 5; g.beginPath(); g.moveTo((x + 9.5) * ux, 67 * uy); g.lineTo((x + 11.6) * ux, 67 * uy); g.lineTo((x + 2.1) * ux, 95 * uy); g.lineTo(x * ux, 95 * uy); g.closePath(); g.fill(); }
  text('DMU 002        120 km/h        KE-R-A-Mg-H', 128, 112, 20, '$ "Helvetica Neue", Arial, sans-serif', '#1f2224', 246);
  const t = new THREE.CanvasTexture(c);
  t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
