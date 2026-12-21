import {
  useCallback,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import { Button } from '@ui-sdk/react/button';
import { useUi } from '@/i18n/LanguageProvider';
import { LAND_PATHS } from './world-map-data';
import './world-map.css';

const MAP_WIDTH = 360;
const MAP_HEIGHT = 180;
const MAX_LAT = 85;

export interface MapPoint {
  readonly x: number;
  readonly y: number;
}

/** Equirectangular projection: x = lon + 180, y = 90 - lat, on a 360 x 180 canvas. */
export function toMapPoint(lat: number, lon: number): MapPoint {
  return { x: lon + 180, y: 90 - lat };
}

/** Inverse of toMapPoint. Latitude is clamped to the flyable range, longitude wraps. */
export function fromMapPoint(x: number, y: number): { lat: number; lon: number } {
  const lat = Math.max(-MAX_LAT, Math.min(MAX_LAT, 90 - y));
  const lon = ((((x - 180 + 180) % 360) + 360) % 360) - 180;
  return { lat, lon };
}

export interface WorldMapProps {
  readonly lat: number;
  readonly lon: number;
  readonly headingDeg: number;
  readonly onFly: (lat: number, lon: number) => void;
}

export function WorldMap({ lat, lon, headingDeg, onFly }: WorldMapProps) {
  const { t } = useUi();
  const svgRef = useRef<SVGSVGElement>(null);
  const [aim, setAim] = useState<MapPoint | null>(null);
  const [hover, setHover] = useState<MapPoint | null>(null);
  const land = useMemo(() => LAND_PATHS.map((d, index) => <path key={index} d={d} />), []);
  const plane = toMapPoint(lat, lon);

  // The SVG stretches the viewBox to its own box (preserveAspectRatio="none"), so the
  // pointer position maps linearly onto the 360 x 180 canvas.
  const pointAt = useCallback((clientX: number, clientY: number): MapPoint | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: ((clientX - rect.left) / rect.width) * MAP_WIDTH,
      y: ((clientY - rect.top) / rect.height) * MAP_HEIGHT,
    };
  }, []);

  const flyTo = useCallback(
    (point: MapPoint) => {
      const target = fromMapPoint(point.x, point.y);
      onFly(target.lat, target.lon);
    },
    [onFly],
  );

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    setHover(pointAt(event.clientX, event.clientY));
  };
  const onPointerLeave = () => setHover(null);
  const onClick = (event: React.MouseEvent<HTMLElement>) => {
    // Keyboard activation (Enter/Space) arrives as a click with detail 0 and no pointer position.
    if (event.detail === 0) {
      flyTo(aim ?? plane);
      return;
    }
    const point = pointAt(event.clientX, event.clientY);
    if (point) flyTo(point);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const step = event.shiftKey ? 1 : 5;
    const current = aim ?? plane;
    let next: MapPoint;
    switch (event.key) {
      case 'ArrowUp':
        next = { x: current.x, y: current.y - step };
        break;
      case 'ArrowDown':
        next = { x: current.x, y: current.y + step };
        break;
      case 'ArrowLeft':
        next = { x: current.x - step, y: current.y };
        break;
      case 'ArrowRight':
        next = { x: current.x + step, y: current.y };
        break;
      case 'Escape':
        // Keep Escape from bubbling to the flight menu shortcut.
        event.preventDefault();
        setAim(null);
        return;
      default:
        return;
    }
    event.preventDefault();
    setAim({
      x: Math.max(0, Math.min(MAP_WIDTH, next.x)),
      y: Math.max(0, Math.min(MAP_HEIGHT, next.y)),
    });
  };

  const cursor = aim ?? hover;
  return (
    <Button
      className="tf-worldmap"
      title={t('map.hint')}
      aria-label={t('map.title')}
      onClick={onClick}
      onKeyDown={onKeyDown}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      onFocus={() => setAim((old) => old ?? plane)}
      onBlur={() => setAim(null)}
    >
      <svg
        ref={svgRef}
        className="tf-worldmap-svg"
        viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
        preserveAspectRatio="none"
        aria-hidden="true"
        focusable="false"
      >
        <g className="tf-worldmap-land">{land}</g>
        {cursor && (
          <g className="tf-worldmap-aim" transform={`translate(${cursor.x} ${cursor.y})`}>
            <path d="M-6 0H-2M2 0H6M0 -6V-2M0 2V6" />
            <circle r="1.6" />
          </g>
        )}
        <g
          className="tf-worldmap-plane"
          transform={`translate(${plane.x} ${plane.y}) rotate(${headingDeg})`}
        >
          <path d="M0 -7 L4 5 L0 3 L-4 5 Z" />
        </g>
      </svg>
    </Button>
  );
}
