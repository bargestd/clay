import * as THREE from 'three';
import { DEG, clamp } from './math.js';

/* ------------------------------------------------------------- sun model -- */
/* Solar position at the equinox for a given latitude. time 0 = midnight,
   0.5 = solar noon. time.time is the authoritative preset field: loading a
   preset derives the sun from it, rotated by the time.azimuth offset, and a
   preset's stored sun.elevation/azimuth are those derived values. */
export function sunFromTime(time, latitude) {
  const H = (time - 0.5) * 2 * Math.PI;
  const lat = latitude * DEG;
  const sinAlt = clamp(Math.cos(lat) * Math.cos(H), -1, 1);
  const alt = Math.asin(sinAlt);
  let az;
  const denom = Math.cos(alt) * Math.cos(lat);
  if (Math.abs(denom) < 1e-5) {
    az = 0;
  } else {
    az = Math.acos(clamp((-Math.sin(alt) * Math.sin(lat)) / denom, -1, 1));
    if (H > 0) az = 2 * Math.PI - az;
  }
  return { elevation: alt / DEG, azimuth: az / DEG - 180 };
}

export function timeFromElevation(elevation, latitude, afternoon) {
  const c = clamp(Math.sin(elevation * DEG) / Math.max(Math.cos(latitude * DEG), 1e-4), -1, 1);
  const H = Math.acos(c);
  return clamp(0.5 + (afternoon ? 1 : -1) * H / (2 * Math.PI), 0, 1);
}

export function dirFromAngles(elevationDeg, azimuthDeg) {
  const e = elevationDeg * DEG;
  const a = azimuthDeg * DEG;
  const ce = Math.cos(e);
  return new THREE.Vector3(ce * Math.sin(a), Math.sin(e), ce * Math.cos(a)).normalize();
}
