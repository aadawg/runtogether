"use client";

import type { RoutePoint } from "@/lib/types";

type SimpleMapProps = {
  points: RoutePoint[];
};

export function SimpleMap({ points }: SimpleMapProps) {
  const bounds = getBounds(points);
  const projectedPoints = points.map((point) => project(point, bounds));
  const path = projectedPoints.map((point) => `${point.x},${point.y}`).join(" ");
  const current = projectedPoints[projectedPoints.length - 1];

  return (
    <div className="map" aria-label="Runner route map">
      <svg viewBox="0 0 100 100" role="img">
        <defs>
          <pattern id="grid" width="10" height="10" patternUnits="userSpaceOnUse">
            <path d="M 10 0 L 0 0 0 10" fill="none" stroke="rgba(30, 41, 59, 0.08)" strokeWidth="0.6" />
          </pattern>
        </defs>
        <rect width="100" height="100" rx="5" fill="#f8fafc" />
        <rect width="100" height="100" rx="5" fill="url(#grid)" />
        {points.length > 1 ? (
          <polyline points={path} fill="none" stroke="#0f766e" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        ) : null}
        {points.length === 1 ? <circle cx="50" cy="50" r="3" fill="#0f766e" /> : null}
        {current ? (
          <>
            <circle cx={current.x} cy={current.y} r="5.5" fill="rgba(244, 114, 88, 0.22)" />
            <circle cx={current.x} cy={current.y} r="2.8" fill="#f15d44" />
          </>
        ) : (
          <text x="50" y="51" textAnchor="middle" className="map-empty">
            Waiting for GPS
          </text>
        )}
      </svg>
    </div>
  );
}

function getBounds(points: RoutePoint[]) {
  if (!points.length) {
    return {
      minLat: 0,
      maxLat: 1,
      minLon: 0,
      maxLon: 1,
    };
  }

  const lats = points.map((point) => point.latitude);
  const lons = points.map((point) => point.longitude);
  let minLat = Math.min(...lats);
  let maxLat = Math.max(...lats);
  let minLon = Math.min(...lons);
  let maxLon = Math.max(...lons);

  if (maxLat === minLat) {
    minLat -= 0.00025;
    maxLat += 0.00025;
  }

  if (maxLon === minLon) {
    minLon -= 0.00025;
    maxLon += 0.00025;
  }

  return {
    minLat,
    maxLat,
    minLon,
    maxLon,
  };
}

function project(
  point: Pick<RoutePoint, "latitude" | "longitude">,
  bounds: ReturnType<typeof getBounds>,
) {
  const padding = 8;
  const width = 100 - padding * 2;
  const x = padding + ((point.longitude - bounds.minLon) / (bounds.maxLon - bounds.minLon)) * width;
  const y = padding + (1 - (point.latitude - bounds.minLat) / (bounds.maxLat - bounds.minLat)) * width;

  return {
    x: clamp(x),
    y: clamp(y),
  };
}

function clamp(value: number) {
  return Math.min(95, Math.max(5, value)).toFixed(2);
}
