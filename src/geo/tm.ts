// Transverse Mercator on WGS84 (Snyder, USGS PP 1395, eqs. 8-9..8-25). Matches the pipeline's pyproj
// `+proj=tmerc +lat_0=5.61 +lon_0=-0.22 +k=1` to millimetres inside the 40 km ring.

const A = 6378137;
const F = 1 / 298.257223563;
const E2 = F * (2 - F);
const EP2 = E2 / (1 - E2);
const E4 = E2 * E2;
const E6 = E4 * E2;
const DEG = Math.PI / 180;

function meridian(phi: number): number {
  return A * ((1 - E2 / 4 - (3 * E4) / 64 - (5 * E6) / 256) * phi
    - ((3 * E2) / 8 + (3 * E4) / 32 + (45 * E6) / 1024) * Math.sin(2 * phi)
    + ((15 * E4) / 256 + (45 * E6) / 1024) * Math.sin(4 * phi)
    - ((35 * E6) / 3072) * Math.sin(6 * phi));
}

export class TransverseMercator {
  private readonly phi0: number;
  private readonly lam0: number;
  private readonly m0: number;

  constructor(lat0: number, lon0: number, private readonly k0 = 1) {
    this.phi0 = lat0 * DEG;
    this.lam0 = lon0 * DEG;
    this.m0 = meridian(this.phi0);
  }

  /** lat/lon (degrees) -> local metres (x east, y north) */
  forward(lat: number, lon: number): { x: number; y: number } {
    const phi = lat * DEG;
    const s = Math.sin(phi), c = Math.cos(phi), t = Math.tan(phi);
    const n = A / Math.sqrt(1 - E2 * s * s);
    const T = t * t, C = EP2 * c * c, a = (lon * DEG - this.lam0) * c;
    const a2 = a * a, a3 = a2 * a, a4 = a3 * a, a5 = a4 * a, a6 = a5 * a;
    const x = this.k0 * n * (a + ((1 - T + C) * a3) / 6 + ((5 - 18 * T + T * T + 72 * C - 58 * EP2) * a5) / 120);
    const y = this.k0 * (meridian(phi) - this.m0 + n * t * (a2 / 2 + ((5 - T + 9 * C + 4 * C * C) * a4) / 24
      + ((61 - 58 * T + T * T + 600 * C - 330 * EP2) * a6) / 720));
    return { x, y };
  }

  /** local metres -> lat/lon (degrees) */
  inverse(x: number, y: number): { lat: number; lon: number } {
    const m = this.m0 + y / this.k0;
    const mu = m / (A * (1 - E2 / 4 - (3 * E4) / 64 - (5 * E6) / 256));
    const e1 = (1 - Math.sqrt(1 - E2)) / (1 + Math.sqrt(1 - E2));
    const phi1 = mu + ((3 * e1) / 2 - (27 * e1 ** 3) / 32) * Math.sin(2 * mu)
      + ((21 * e1 * e1) / 16 - (55 * e1 ** 4) / 32) * Math.sin(4 * mu)
      + ((151 * e1 ** 3) / 96) * Math.sin(6 * mu) + ((1097 * e1 ** 4) / 512) * Math.sin(8 * mu);
    const s = Math.sin(phi1), c = Math.cos(phi1), t = Math.tan(phi1);
    const C1 = EP2 * c * c, T1 = t * t;
    const N1 = A / Math.sqrt(1 - E2 * s * s);
    const R1 = (A * (1 - E2)) / Math.pow(1 - E2 * s * s, 1.5);
    const D = x / (N1 * this.k0);
    const D2 = D * D, D3 = D2 * D, D4 = D3 * D, D5 = D4 * D, D6 = D5 * D;
    const phi = phi1 - ((N1 * t) / R1) * (D2 / 2 - ((5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * EP2) * D4) / 24
      + ((61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * EP2 - 3 * C1 * C1) * D6) / 720);
    const lam = this.lam0 + (D - ((1 + 2 * T1 + C1) * D3) / 6
      + ((5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * EP2 + 24 * T1 * T1) * D5) / 120) / c;
    return { lat: phi / DEG, lon: lam / DEG };
  }
}
