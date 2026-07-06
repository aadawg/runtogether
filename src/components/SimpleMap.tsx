"use client";

import type { RoutePoint } from "@/lib/types";

/* eslint-disable @next/next/no-img-element */

type SimpleMapProps = {
  points: RoutePoint[];
};

type Pixel = {
  x: number;
  y: number;
};

const tileSize = 256;
const mapWidth = 360;
const mapHeight = 280;
const zoom = 16;

export function SimpleMap({ points }: SimpleMapProps) {
  const current = points[points.length - 1];

  if (!current) {
    return (
      <div className="map map-empty-state" aria-label="Runner route map">
        <span>Waiting for trusted GPS</span>
      </div>
    );
  }

  const center = latLonToPixel(current.latitude, current.longitude, zoom);
  const tiles = getTiles(center);
  const projectedPoints = points.map((point) => project(point, center));
  const path = projectedPoints.map((point) => `${point.x},${point.y}`).join(" ");
  const accuracyRadius = getAccuracyRadius(current);

  return (
    <div className="map" aria-label="Runner route map">
      <div className="tile-stage">
        {tiles.map((tile) => (
          <img
            key={`${tile.x}-${tile.y}`}
            alt=""
            className="map-tile"
            src={`https://tile.openstreetmap.org/${zoom}/${wrapTileX(tile.x)}/${tile.y}.png`}
            style={{
              left: `${(tile.left / mapWidth) * 100}%`,
              top: `${(tile.top / mapHeight) * 100}%`,
              width: `${(tileSize / mapWidth) * 100}%`,
              height: `${(tileSize / mapHeight) * 100}%`,
            }}
          />
        ))}
        <svg className="route-layer" viewBox={`0 0 ${mapWidth} ${mapHeight}`} aria-hidden="true">
          {points.length > 1 ? (
            <polyline
              points={path}
              fill="none"
              stroke="#d7ff37"
              strokeWidth="5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ) : null}
          <circle
            cx={mapWidth / 2}
            cy={mapHeight / 2}
            r={accuracyRadius}
            fill="rgba(215, 255, 55, 0.16)"
            stroke="rgba(215, 255, 55, 0.45)"
            strokeWidth="1.4"
          />
          <circle cx={mapWidth / 2} cy={mapHeight / 2} r="8" fill="#050608" stroke="#d7ff37" strokeWidth="4" />
        </svg>
        <div className="map-attribution">© OpenStreetMap</div>
      </div>
    </div>
  );
}

function getTiles(center: Pixel) {
  const startX = Math.floor((center.x - mapWidth / 2) / tileSize);
  const endX = Math.floor((center.x + mapWidth / 2) / tileSize);
  const startY = Math.floor((center.y - mapHeight / 2) / tileSize);
  const endY = Math.floor((center.y + mapHeight / 2) / tileSize);
  const maxTile = 2 ** zoom - 1;
  const tiles: Array<{ x: number; y: number; left: number; top: number }> = [];

  for (let x = startX; x <= endX; x += 1) {
    for (let y = Math.max(0, startY); y <= Math.min(maxTile, endY); y += 1) {
      tiles.push({
        x,
        y,
        left: x * tileSize - center.x + mapWidth / 2,
        top: y * tileSize - center.y + mapHeight / 2,
      });
    }
  }

  return tiles;
}

function project(point: Pick<RoutePoint, "latitude" | "longitude">, center: Pixel) {
  const pixel = latLonToPixel(point.latitude, point.longitude, zoom);
  return {
    x: clamp(pixel.x - center.x + mapWidth / 2, -20, mapWidth + 20),
    y: clamp(pixel.y - center.y + mapHeight / 2, -20, mapHeight + 20),
  };
}

function latLonToPixel(latitude: number, longitude: number, mapZoom: number) {
  const sinLatitude = Math.sin((clamp(latitude, -85.05112878, 85.05112878) * Math.PI) / 180);
  const scale = tileSize * 2 ** mapZoom;

  return {
    x: ((longitude + 180) / 360) * scale,
    y: (0.5 - Math.log((1 + sinLatitude) / (1 - sinLatitude)) / (4 * Math.PI)) * scale,
  };
}

function getAccuracyRadius(point: RoutePoint) {
  if (typeof point.accuracy_meters !== "number") return 26;
  const metersPerPixel = (156543.03392 * Math.cos((point.latitude * Math.PI) / 180)) / 2 ** zoom;
  return clamp(point.accuracy_meters / metersPerPixel, 12, 105);
}

function wrapTileX(x: number) {
  const tileCount = 2 ** zoom;
  return ((x % tileCount) + tileCount) % tileCount;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}
