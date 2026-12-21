/**
 * Published flight routes: the fixes a real flight flies, in order, from
 * departure airport to arrival airport.
 *
 * KBOS -> KJFK uses the common SSOXS7 departure, the SSOXS / BUZRD / SEY
 * en-route fixes and the PARCH4 arrival (PARCH, CCC, ROBER, CRAIL).
 * Coordinates are the published fix positions (degrees, WGS84).
 */
export type RouteFixKind = 'airport' | 'waypoint';

export interface RouteFix {
  readonly id: string;
  readonly lat: number;
  readonly lon: number;
  readonly kind: RouteFixKind;
}

export interface FlightRoute {
  readonly id: string;
  readonly name: string;
  readonly from: string;
  readonly to: string;
  /** Cruise altitude in metres (the aircraft envelope snaps it to a selectable step). */
  readonly cruiseAltM: number;
  readonly fixes: readonly RouteFix[];
}

const FEET_TO_METERS = 0.3048;

export const FLIGHT_ROUTES: readonly FlightRoute[] = [
  {
    id: 'kbos-kjfk',
    name: 'Boston Logan to New York JFK',
    from: 'KBOS',
    to: 'KJFK',
    cruiseAltM: 8_000 * FEET_TO_METERS,
    fixes: [
      { id: 'KBOS', lat: 42.3629, lon: -71.0064, kind: 'airport' },
      { id: 'SSOXS', lat: 41.8368, lon: -70.7462, kind: 'waypoint' },
      { id: 'BUZRD', lat: 41.5461, lon: -70.9641, kind: 'waypoint' },
      { id: 'SEY', lat: 41.1674, lon: -71.5761, kind: 'waypoint' },
      { id: 'PARCH', lat: 41.0992, lon: -72.1207, kind: 'waypoint' },
      { id: 'CCC', lat: 40.9296, lon: -72.7989, kind: 'waypoint' },
      { id: 'ROBER', lat: 40.6855, lon: -73.0326, kind: 'waypoint' },
      { id: 'CRAIL', lat: 40.687, lon: -73.3434, kind: 'waypoint' },
      { id: 'KJFK', lat: 40.6399, lon: -73.7787, kind: 'airport' },
    ],
  },
];

export function findRoute(id: string): FlightRoute | undefined {
  return FLIGHT_ROUTES.find((route) => route.id === id);
}

/** Initial great-circle bearing from one fix to the next, in degrees [0, 360). */
export function routeBearingDeg(from: RouteFix, to: RouteFix): number {
  const toRad = Math.PI / 180;
  const lat1 = from.lat * toRad;
  const lat2 = to.lat * toRad;
  const dLon = (to.lon - from.lon) * toRad;
  const y = Math.sin(dLon) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  return ((((Math.atan2(y, x) * 180) / Math.PI) % 360) + 360) % 360;
}

/** Great-circle distance between two fixes in metres. */
export function routeDistanceM(from: RouteFix, to: RouteFix): number {
  const toRad = Math.PI / 180;
  const lat1 = from.lat * toRad;
  const lat2 = to.lat * toRad;
  const dLat = lat2 - lat1;
  const dLon = (to.lon - from.lon) * toRad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(a)));
}
