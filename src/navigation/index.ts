export {
  formatLatLon,
  isSharedInput,
  haversineDistanceKm,
  landmarkToLocationResult,
  parseCoordinates,
  searchGlobalPlaces,
  type GlobalLocationResult,
  type GlobalLocationSource,
  type ParsedCoordinate,
} from './global-geocoder';
export { searchLocalLandmarks } from './landmark-search';
export {
  findLandmarkById,
  GLOBAL_LANDMARKS,
  type GlobalLandmark,
  type LandmarkCategory,
} from './global-landmarks.catalog';
export { pickRandomFlight, type RandomFlight } from './random-flight';
export {
  buildCompactLocationTag,
  buildRegionTeleportInput,
  formatAltitudeLevelMeters,
  GLOBAL_QUICK_JUMPS,
  LANDMARK_ID_TO_REGION,
  REGION_TO_LANDMARK_ID,
  resolveInitialLocationMeta,
  type QuickJumpPreset,
} from './region-presets';

export {
  FLIGHT_ROUTES,
  findRoute,
  routeBearingDeg,
  routeDistanceM,
  type FlightRoute,
  type RouteFix,
  type RouteFixKind,
} from './routes.catalog';
