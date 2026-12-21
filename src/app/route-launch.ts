import type { TeleportLocationInput } from '@/contracts';
import { routeBearingDeg, type FlightRoute } from '@/navigation';

export interface RouteLauncherDeps {
  readonly teleportToLocation: (loc: TeleportLocationInput) => void;
  readonly setAutopilot: (enabled: boolean) => void;
  readonly setTargetAltitude: (meters: number) => number;
  readonly getWorldAtGeo: (lat: number, lon: number) => { x: number; z: number };
  readonly setRoute: (
    points: readonly { id: string; x: number; z: number }[],
    routeId: string | null,
  ) => void;
}

/** Teleport to the first fix, turn the autopilot on and hand the route to the guidance. */
export function routeLauncher(
  director: Pick<RouteLauncherDeps, 'teleportToLocation' | 'setAutopilot' | 'setTargetAltitude'>,
  terrain: Pick<RouteLauncherDeps, 'getWorldAtGeo'>,
  flightDynamics: Pick<RouteLauncherDeps, 'setRoute'>,
): (route: FlightRoute) => void {
  return (route) => {
    const first = route.fixes[0];
    const second = route.fixes[1];
    if (!first || !second) return;
    director.teleportToLocation({
      lat: first.lat,
      lon: first.lon,
      label: route.name,
      headingDeg: routeBearingDeg(first, second),
      recommendedAltM: route.cruiseAltM,
    });
    director.setAutopilot(true);
    director.setTargetAltitude(route.cruiseAltM);
    const points = route.fixes.map((fix) => {
      const world = terrain.getWorldAtGeo(fix.lat, fix.lon);
      return { id: fix.id, x: world.x, z: world.z };
    });
    flightDynamics.setRoute(points, route.id);
  };
}

/** Report a finished route once; the guidance clears its completion flag when read. */
export function pollRouteComplete(
  flightDynamics: { getRouteComplete(): boolean },
  callbacks: { onCockpitToast?: (toast: { type: 'route'; name: string }) => void } | undefined,
  name: string,
): void {
  if (flightDynamics.getRouteComplete()) callbacks?.onCockpitToast?.({ type: 'route', name });
}
