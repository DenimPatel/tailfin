import { Button } from '@ui-sdk/react/button';
import { DialogClose, DialogTitle } from '@ui-sdk/react/dialog';
import { Minus, Plus, X } from 'lucide-react';
import { useCallback, useMemo, useRef, useState, type PointerEvent } from 'react';
import { useUi } from '@/i18n/LanguageProvider';
import { formatLatLon, type FlightRoute } from '@/navigation';
import { FlightDialog } from './MenuDialog';
import { LAND_PATHS } from './world-map-data';
import { fromMapPoint, routeSegments, toMapPoint } from './WorldMap';
import './expanded-map.css';

const MAP_WIDTH = 360;
const MAP_HEIGHT = 180;
const MIN_ZOOM = 1;
const MAX_ZOOM = 12;

interface View {
  readonly zoom: number;
  readonly cx: number;
  readonly cy: number;
}

export interface ExpandedMapProps {
  readonly lat: number;
  readonly lon: number;
  readonly headingDeg: number;
  readonly route?: FlightRoute | null;
  readonly routeFixIndex?: number | null;
  readonly onFly: (lat: number, lon: number) => void;
  readonly onClose: () => void;
}

function clampView(view: View): View {
  const zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, view.zoom));
  const halfW = MAP_WIDTH / (2 * zoom);
  const halfH = MAP_HEIGHT / (2 * zoom);
  return {
    zoom,
    cx: Math.max(halfW, Math.min(MAP_WIDTH - halfW, view.cx)),
    cy: Math.max(halfH, Math.min(MAP_HEIGHT - halfH, view.cy)),
  };
}

export function ExpandedMap({
  lat,
  lon,
  headingDeg,
  route = null,
  routeFixIndex = null,
  onFly,
  onClose,
}: ExpandedMapProps) {
  const { t } = useUi();
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const plane = toMapPoint(lat, lon);
  const [view, setView] = useState<View>(() => clampView({ zoom: 4, cx: plane.x, cy: plane.y }));
  const [pin, setPin] = useState<{ x: number; y: number } | null>(null);
  const land = useMemo(() => LAND_PATHS.map((d, index) => <path key={index} d={d} />), []);
  const segments = useMemo(() => (route ? routeSegments(route) : []), [route]);
  const fixes = useMemo(
    () =>
      route ? route.fixes.map((fix) => ({ id: fix.id, ...toMapPoint(fix.lat, fix.lon) })) : [],
    [route],
  );

  const halfW = MAP_WIDTH / (2 * view.zoom);
  const halfH = MAP_HEIGHT / (2 * view.zoom);
  const box = `${view.cx - halfW} ${view.cy - halfH} ${halfW * 2} ${halfH * 2}`;

  const pointAt = useCallback(
    (clientX: number, clientY: number): { x: number; y: number } | null => {
      const svg = svgRef.current;
      if (!svg) return null;
      const rect = svg.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      return {
        x: view.cx - halfW + ((clientX - rect.left) / rect.width) * halfW * 2,
        y: view.cy - halfH + ((clientY - rect.top) / rect.height) * halfH * 2,
      };
    },
    [view.cx, view.cy, halfW, halfH],
  );

  const zoomBy = (factor: number, at?: { x: number; y: number }) => {
    setView((old) => {
      const zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, old.zoom * factor));
      const anchor = at ?? { x: old.cx, y: old.cy };
      const ratio = old.zoom / zoom;
      return clampView({
        zoom,
        cx: anchor.x + (old.cx - anchor.x) * ratio,
        cy: anchor.y + (old.cy - anchor.y) * ratio,
      });
    });
  };

  const onPointerDown = (event: PointerEvent<SVGSVGElement>) => {
    drag.current = { x: event.clientX, y: event.clientY, moved: false };
    if (typeof event.currentTarget.setPointerCapture === 'function') {
      event.currentTarget.setPointerCapture(event.pointerId);
    }
  };
  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    const start = drag.current;
    if (!start) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) + Math.abs(dy) > 3) start.moved = true;
    if (!start.moved) return;
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    start.x = event.clientX;
    start.y = event.clientY;
    setView((old) =>
      clampView({
        zoom: old.zoom,
        cx: old.cx - (dx / rect.width) * (MAP_WIDTH / old.zoom),
        cy: old.cy - (dy / rect.height) * (MAP_HEIGHT / old.zoom),
      }),
    );
  };
  const onPointerUp = (event: PointerEvent<SVGSVGElement>) => {
    const start = drag.current;
    drag.current = null;
    if (start?.moved) return;
    const point = pointAt(event.clientX, event.clientY);
    if (point) setPin(point);
  };
  const onWheel = (event: React.WheelEvent<SVGSVGElement>) => {
    const point = pointAt(event.clientX, event.clientY) ?? undefined;
    zoomBy(event.deltaY < 0 ? 1.25 : 0.8, point);
  };

  const pinned = pin ? fromMapPoint(pin.x, pin.y) : null;
  const confirm = () => {
    if (!pinned) return;
    onFly(pinned.lat, pinned.lon);
    onClose();
  };

  return (
    <FlightDialog title={t('map.title')} name="tf-submenu tf-expanded-map" dismiss={onClose}>
      <header>
        <DialogTitle>{t('map.title')}</DialogTitle>
        <DialogClose className="tf-close" aria-label={t('map.close')} title={t('map.close')}>
          <X size={20} />
        </DialogClose>
      </header>
      <div className="tf-expanded-map-body">
        <svg
          ref={svgRef}
          className="tf-expanded-map-svg"
          viewBox={box}
          preserveAspectRatio="xMidYMid meet"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => {
            drag.current = null;
          }}
          onWheel={onWheel}
        >
          <rect
            className="tf-expanded-map-ocean"
            x={view.cx - halfW}
            y={view.cy - halfH}
            width={halfW * 2}
            height={halfH * 2}
          />
          <g className="tf-worldmap-land">{land}</g>
          {segments.length > 0 && (
            <g className="tf-worldmap-route">
              {segments.map((d, index) => (
                <path key={index} d={d} />
              ))}
            </g>
          )}
          {fixes.map((fix, index) => (
            <circle
              key={fix.id}
              className={
                index === routeFixIndex
                  ? 'tf-worldmap-fix tf-worldmap-fix-active'
                  : 'tf-worldmap-fix'
              }
              cx={fix.x}
              cy={fix.y}
              r={(index === routeFixIndex ? 2.6 : 1.4) / Math.sqrt(view.zoom)}
            />
          ))}
          {pin && (
            <g className="tf-expanded-map-pin" transform={`translate(${pin.x} ${pin.y})`}>
              <path d="M0 0 L-1.6 -4 L1.6 -4 Z" />
              <circle r="1.2" />
            </g>
          )}
          <g
            className="tf-worldmap-plane"
            transform={`translate(${plane.x} ${plane.y}) rotate(${headingDeg}) scale(${1 / Math.sqrt(view.zoom)})`}
          >
            <path d="M0 -7 L4 5 L0 3 L-4 5 Z" />
          </g>
        </svg>
        <div className="tf-expanded-map-controls">
          <Button
            className="tf-expanded-map-zoom"
            aria-label={t('map.zoomIn')}
            title={t('map.zoomIn')}
            onClick={() => zoomBy(1.5)}
          >
            <Plus size={18} />
          </Button>
          <Button
            className="tf-expanded-map-zoom"
            aria-label={t('map.zoomOut')}
            title={t('map.zoomOut')}
            onClick={() => zoomBy(1 / 1.5)}
          >
            <Minus size={18} />
          </Button>
        </div>
      </div>
      <footer className="tf-expanded-map-footer">
        <output className="tf-expanded-map-readout">
          {pinned ? formatLatLon(pinned.lat, pinned.lon, 2) : t('map.hint')}
        </output>
        <Button className="tf-expanded-map-fly" disabled={!pinned} onClick={confirm}>
          {t('map.flyHere')}
        </Button>
      </footer>
    </FlightDialog>
  );
}
