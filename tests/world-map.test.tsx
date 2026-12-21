// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createLanguageSession } from '@/i18n/session';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { WorldMap, fromMapPoint, routeSegments, toMapPoint } from '@/ui/WorldMap';
import { ExpandedMap } from '@/ui/ExpandedMap';
import { findRoute } from '@/navigation';

describe('World mini-map', () => {
  beforeAll(() => {
    // jsdom has no top layer or layout; the dialog uses the native popover attribute.
    Object.assign(HTMLElement.prototype, {
      showPopover() {},
      hidePopover() {},
      scrollIntoView() {},
    });
    Object.assign(Element.prototype, { getAnimations: () => [], checkVisibility: () => true });
    document.head.append(
      Object.assign(document.createElement('style'), {
        textContent: '[popover] { display: block !important }',
      }),
    );
  });
  afterEach(cleanup);

  it('projects lat/lon onto the 360 x 180 equirectangular canvas', () => {
    expect(toMapPoint(0, 0)).toEqual({ x: 180, y: 90 });
    expect(toMapPoint(90, -180)).toEqual({ x: 0, y: 0 });
    expect(toMapPoint(-90, 180)).toEqual({ x: 360, y: 180 });
  });

  it('round-trips a point and clamps latitude to the flyable range', () => {
    const point = toMapPoint(48.85, 2.35);
    const back = fromMapPoint(point.x, point.y);
    expect(back.lat).toBeCloseTo(48.85, 6);
    expect(back.lon).toBeCloseTo(2.35, 6);
    expect(fromMapPoint(180, -100).lat).toBe(85);
    expect(fromMapPoint(180, 400).lat).toBe(-85);
  });

  it('wraps longitude past the antimeridian', () => {
    expect(fromMapPoint(370, 90).lon).toBeCloseTo(-170, 6);
    expect(fromMapPoint(-10, 90).lon).toBeCloseTo(170, 6);
  });

  it('renders the translated label and places the aircraft marker', async () => {
    const session = await createLanguageSession({
      saved: 'en',
      languages: ['en'],
      save: () => true,
    });
    const html = renderToStaticMarkup(
      <LanguageProvider session={session}>
        <WorldMap lat={0} lon={0} headingDeg={90} onFly={() => undefined} />
      </LanguageProvider>,
    );
    expect(html).toContain('aria-label="World map"');
    expect(html).toContain('translate(180 90) rotate(90)');
    expect(html).toContain('viewBox="0 0 360 180"');
  });

  it('flies to the clicked point', async () => {
    const session = await createLanguageSession({
      saved: 'en',
      languages: ['en'],
      save: () => true,
    });
    const onFly = vi.fn<(lat: number, lon: number) => void>();
    render(
      <LanguageProvider session={session}>
        <WorldMap lat={0} lon={0} headingDeg={0} onFly={onFly} />
      </LanguageProvider>,
    );
    const map = screen.getByRole('button', { name: 'World map' });
    const svg = map.querySelector('svg');
    if (!svg) throw new Error('missing map svg');
    // The SVG is the element the pointer is measured against, not the padded button.
    vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue({
      left: 100,
      top: 50,
      right: 460,
      bottom: 230,
      width: 360,
      height: 180,
      x: 100,
      y: 50,
      toJSON: () => ({}),
    });
    fireEvent.click(map, { clientX: 280, clientY: 140, detail: 1 });
    expect(onFly).toHaveBeenCalledWith(0, 0);
    fireEvent.click(map, { clientX: 100, clientY: 50, detail: 1 });
    expect(onFly).toHaveBeenLastCalledWith(85, -180);
    fireEvent.click(map, { clientX: 460, clientY: 230, detail: 1 });
    expect(onFly).toHaveBeenLastCalledWith(-85, -180);
  });

  it('moves an aim cursor with the arrow keys and flies on Enter', async () => {
    const session = await createLanguageSession({
      saved: 'en',
      languages: ['en'],
      save: () => true,
    });
    const onFly = vi.fn<(lat: number, lon: number) => void>();
    render(
      <LanguageProvider session={session}>
        <WorldMap lat={0} lon={0} headingDeg={0} onFly={onFly} />
      </LanguageProvider>,
    );
    const map = screen.getByRole('button', { name: 'World map' });
    fireEvent.focus(map);
    fireEvent.keyDown(map, { key: 'ArrowRight' });
    fireEvent.keyDown(map, { key: 'ArrowUp', shiftKey: true });
    // The Button primitive turns Enter/Space into a click with detail 0.
    fireEvent.click(map, { detail: 0 });
    expect(onFly).toHaveBeenCalledTimes(1);
    expect(onFly).toHaveBeenCalledWith(expect.closeTo(1, 6), expect.closeTo(5, 6));
  });

  it('keeps Escape from reaching the flight menu shortcut', async () => {
    const session = await createLanguageSession({
      saved: 'en',
      languages: ['en'],
      save: () => true,
    });
    render(
      <LanguageProvider session={session}>
        <WorldMap lat={0} lon={0} headingDeg={0} onFly={() => undefined} />
      </LanguageProvider>,
    );
    const map = screen.getByRole('button', { name: 'World map' });
    fireEvent.focus(map);
    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    map.dispatchEvent(escape);
    expect(escape.defaultPrevented).toBe(true);
  });

  it('draws the route polyline and marks the active fix', async () => {
    const session = await createLanguageSession({
      saved: 'en',
      languages: ['en'],
      save: () => true,
    });
    const route = findRoute('kbos-kjfk');
    if (!route) throw new Error('missing route');
    const html = renderToStaticMarkup(
      <LanguageProvider session={session}>
        <WorldMap
          lat={42.36}
          lon={-71}
          headingDeg={0}
          onFly={() => undefined}
          route={route}
          routeFixIndex={2}
        />
      </LanguageProvider>,
    );
    expect(routeSegments(route)).toHaveLength(1);
    expect(html).toContain('tf-worldmap-route');
    expect(html.match(/class="tf-worldmap-fix"/g)?.length).toBe(route.fixes.length - 1);
    expect(html.match(/tf-worldmap-fix tf-worldmap-fix-active/g)?.length).toBe(1);
    const active = route.fixes[2];
    if (!active) throw new Error('missing fix');
    const point = toMapPoint(active.lat, active.lon);
    expect(html).toContain(`cx="${point.x}" cy="${point.y}"`);
  });

  it('splits a route leg that crosses the antimeridian', () => {
    const route = {
      id: 'wrap',
      name: 'wrap',
      from: 'A',
      to: 'B',
      cruiseAltM: 1000,
      fixes: [
        { id: 'A', lat: 0, lon: 170, kind: 'waypoint' as const },
        { id: 'B', lat: 0, lon: -170, kind: 'waypoint' as const },
      ],
    };
    const segments = routeSegments(route);
    expect(segments).toHaveLength(2);
    expect(segments[0]).toBe('M350 90 L360 90');
    expect(segments[1]).toBe('M0 90 L10 90');
  });

  it('opens the expanded map from the expand button', async () => {
    const session = await createLanguageSession({
      saved: 'en',
      languages: ['en'],
      save: () => true,
    });
    const onExpand = vi.fn<() => void>();
    render(
      <LanguageProvider session={session}>
        <WorldMap lat={0} lon={0} headingDeg={0} onFly={() => undefined} onExpand={onExpand} />
      </LanguageProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Expand map' }));
    expect(onExpand).toHaveBeenCalledTimes(1);
  });

  it('pins a point on the expanded map and flies there on confirm', async () => {
    const session = await createLanguageSession({
      saved: 'en',
      languages: ['en'],
      save: () => true,
    });
    const onFly = vi.fn<(lat: number, lon: number) => void>();
    const onClose = vi.fn<() => void>();
    render(
      <LanguageProvider session={session}>
        <ExpandedMap lat={0} lon={0} headingDeg={0} onFly={onFly} onClose={onClose} />
      </LanguageProvider>,
    );
    const svg = document.querySelector('.tf-expanded-map-svg');
    if (!svg) throw new Error('missing expanded map svg');
    vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      right: 800,
      bottom: 400,
      width: 800,
      height: 400,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    const fly = screen.getByRole('button', { name: 'Fly here' });
    expect(fly.hasAttribute('disabled')).toBe(true);
    fireEvent.pointerDown(svg, { clientX: 400, clientY: 200, pointerId: 1 });
    fireEvent.pointerUp(svg, { clientX: 400, clientY: 200, pointerId: 1 });
    expect(fly.hasAttribute('disabled')).toBe(false);
    fireEvent.click(fly);
    expect(onFly).toHaveBeenCalledTimes(1);
    expect(onFly).toHaveBeenCalledWith(expect.closeTo(0, 3), expect.closeTo(0, 3));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes the expanded map on Escape', async () => {
    const session = await createLanguageSession({
      saved: 'en',
      languages: ['en'],
      save: () => true,
    });
    const onClose = vi.fn<() => void>();
    render(
      <LanguageProvider session={session}>
        <ExpandedMap lat={0} lon={0} headingDeg={0} onFly={() => undefined} onClose={onClose} />
      </LanguageProvider>,
    );
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();
  });
});
