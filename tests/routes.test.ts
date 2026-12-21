import { describe, expect, it } from 'vitest';
import { LIGHT_CRUISE } from '@/config/flight-profiles';
import { FLIGHT_ROUTES, findRoute, routeBearingDeg, routeDistanceM } from '@/navigation';
import { createFlightModel, type MotionStep } from '@/simulation/flight-model';

const step = (dt: number, elapsed: number): MotionStep => ({
  dt,
  elapsed,
  weather: 'sky-clear',
  inCloud: 0,
  turnResponse: 'standard',
  autoLevel: true,
  level: false,
  rollAxis: 0,
  pitchAxis: 0,
  rudderAxis: 0,
  throttleAxis: 0,
});

describe('flight route catalog', () => {
  it('has the KBOS to KJFK route with the published fixes in order', () => {
    const route = findRoute('kbos-kjfk');
    if (!route) throw new Error('missing route');
    expect(route.fixes).toHaveLength(9);
    expect(route.fixes[0]?.id).toBe('KBOS');
    expect(route.fixes.at(-1)?.id).toBe('KJFK');
    expect(route.fixes.map((fix) => fix.id)).toEqual([
      'KBOS',
      'SSOXS',
      'BUZRD',
      'SEY',
      'PARCH',
      'CCC',
      'ROBER',
      'CRAIL',
      'KJFK',
    ]);
    for (const fix of route.fixes) {
      expect(fix.lat).toBeGreaterThanOrEqual(-90);
      expect(fix.lat).toBeLessThanOrEqual(90);
      expect(fix.lon).toBeGreaterThanOrEqual(-180);
      expect(fix.lon).toBeLessThanOrEqual(180);
    }
  });

  it('departs Boston heading south-east and is about 300 km long', () => {
    const route = findRoute('kbos-kjfk');
    if (!route) throw new Error('missing route');
    const first = route.fixes[0];
    const second = route.fixes[1];
    const last = route.fixes.at(-1);
    if (!first || !second || !last) throw new Error('missing fixes');
    const bearing = routeBearingDeg(first, second);
    expect(bearing).toBeGreaterThan(140);
    expect(bearing).toBeLessThan(180);
    const distanceKm = routeDistanceM(first, last) / 1000;
    expect(distanceKm).toBeGreaterThan(280);
    expect(distanceKm).toBeLessThan(340);
  });

  it('lists every route with at least two fixes and a positive cruise altitude', () => {
    expect(FLIGHT_ROUTES.length).toBeGreaterThan(0);
    for (const route of FLIGHT_ROUTES) {
      expect(route.fixes.length).toBeGreaterThanOrEqual(2);
      expect(route.cruiseAltM).toBeGreaterThan(0);
    }
  });
});

describe('route following', () => {
  it('steers toward the next fix, advances the fix index and completes at the last fix', () => {
    const flight = createFlightModel(LIGHT_CRUISE, { sampleElevation: () => 0 });
    flight.spawn({ headingDeg: 90, altM: 2438, label: 'KBOS' });
    flight.setAutopilot(true);
    flight.setTargetAltitude(2438);
    // A short route due north of the aircraft, 4 km apart, so it is reached quickly.
    const points = [
      { id: 'A', x: 0, z: -4000 },
      { id: 'B', x: 0, z: -8000 },
    ];
    flight.setRoute(points, 'test-route');
    expect(flight.telemetry.routeId).toBe('test-route');
    expect(flight.telemetry.routeFixIndex).toBe(0);
    expect(flight.telemetry.activeWaypoint).toBe('A');

    const dt = 1 / 60;
    let elapsed = 0;
    let sawSecondFix = false;
    let completed = false;
    for (let i = 0; i < 60 * 240 && !completed; i += 1) {
      elapsed += dt;
      flight.step(step(dt, elapsed));
      if (flight.telemetry.routeFixIndex === 1) sawSecondFix = true;
      if (flight.getRouteComplete()) completed = true;
    }
    expect(sawSecondFix).toBe(true);
    expect(completed).toBe(true);
    expect(flight.telemetry.routeId).toBeNull();
    expect(flight.telemetry.routeFixIndex).toBeNull();
  });

  it('turns the aircraft toward the first fix when the route is set', () => {
    const flight = createFlightModel(LIGHT_CRUISE, { sampleElevation: () => 0 });
    flight.spawn({ headingDeg: 90, altM: 2438, label: 'start' });
    flight.setAutopilot(true);
    flight.setTargetAltitude(2438);
    // The fix is due north (heading 0); the aircraft starts heading east (90).
    flight.setRoute([{ id: 'N', x: 0, z: -20000 }], 'turn-test');
    const dt = 1 / 60;
    let elapsed = 0;
    for (let i = 0; i < 60 * 30; i += 1) {
      elapsed += dt;
      flight.step(step(dt, elapsed));
    }
    const heading = ((flight.telemetry.headingDeg % 360) + 360) % 360;
    // After 30 s of a standard-rate turn it should be well on its way from 90 to 0.
    expect(heading).toBeLessThan(60);
    expect(heading).toBeGreaterThanOrEqual(0);
  });
});
