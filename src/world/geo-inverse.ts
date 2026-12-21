import {
  clampCPU,
  isPolarLatitude,
  mercatorY,
  polarLongitudeScale,
  wrapLongitudeDeg,
  type GeoTransform,
} from './geo-math';
import { DEG2RAD, MAX_WEB_MERCATOR_LAT, METERS_PER_LAT_DEG } from './world-constants';

/** Inverse of worldToGeo: the world position of a geographic point under this transform. */
export function geoToWorld(geo: GeoTransform, lat: number, lon: number): { x: number; z: number } {
  const deltaLon = wrapLongitudeDeg(lon - geo.lonDeg);
  if (isPolarLatitude(geo.latDeg)) {
    return {
      x: geo.worldCenterX + deltaLon * polarLongitudeScale(lat),
      z: geo.worldCenterZ + (geo.latDeg - lat) * METERS_PER_LAT_DEG,
    };
  }
  const clipped = clampCPU(lat, -MAX_WEB_MERCATOR_LAT, MAX_WEB_MERCATOR_LAT);
  const normY = clampCPU(mercatorY(clipped * DEG2RAD), 0, 1);
  return {
    x: geo.worldCenterX + deltaLon / (360 * geo.normPerMeter),
    z:
      geo.worldCenterZ +
      (normY - geo.normY0) / geo.normPerMeter +
      (clipped - lat) * METERS_PER_LAT_DEG,
  };
}
