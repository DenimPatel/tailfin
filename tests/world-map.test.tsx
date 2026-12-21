// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createLanguageSession } from '@/i18n/session';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { WorldMap, fromMapPoint, toMapPoint } from '@/ui/WorldMap';

describe('World mini-map', () => {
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
});
