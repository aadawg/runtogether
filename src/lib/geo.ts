import type { RoutePoint } from "@/lib/types";

const metersPerMile = 1609.344;

export function metersBetween(
  start: Pick<RoutePoint, "latitude" | "longitude">,
  end: Pick<RoutePoint, "latitude" | "longitude">,
) {
  const radiusMeters = 6371000;
  const lat1 = toRadians(start.latitude);
  const lat2 = toRadians(end.latitude);
  const deltaLat = toRadians(end.latitude - start.latitude);
  const deltaLon = toRadians(end.longitude - start.longitude);

  const a =
    Math.sin(deltaLat / 2) * Math.sin(deltaLat / 2) +
    Math.cos(lat1) *
      Math.cos(lat2) *
      Math.sin(deltaLon / 2) *
      Math.sin(deltaLon / 2);

  return radiusMeters * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function totalDistanceMeters(points: RoutePoint[]) {
  return points.reduce((total, point, index) => {
    if (index === 0) return total;
    return total + metersBetween(points[index - 1], point);
  }, 0);
}

export function formatDistance(meters: number) {
  const miles = meters / metersPerMile;
  if (miles < 0.1) return `${Math.round(meters)} m`;
  return `${miles.toFixed(2)} mi`;
}

export function formatElapsed(seconds: number) {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;

  if (hrs > 0) {
    return `${hrs}:${pad(mins)}:${pad(secs)}`;
  }

  return `${mins}:${pad(secs)}`;
}

export function formatPace(distanceMeters: number, elapsedSeconds: number) {
  const miles = distanceMeters / metersPerMile;
  if (miles < 0.01 || elapsedSeconds < 10) return "--";

  const secondsPerMile = elapsedSeconds / miles;
  const mins = Math.floor(secondsPerMile / 60);
  const secs = Math.round(secondsPerMile % 60);

  return `${mins}:${pad(secs)} /mi`;
}

export function formatSpeed(metersPerSecond: number | null | undefined) {
  if (typeof metersPerSecond !== "number") return "--";
  const milesPerHour = metersPerSecond * 2.236936;
  return `${milesPerHour.toFixed(1)} mph`;
}

export function formatAccuracy(meters: number | null | undefined) {
  if (typeof meters !== "number") return "--";
  return `±${Math.round(meters)} m`;
}

function toRadians(value: number) {
  return (value * Math.PI) / 180;
}

function pad(value: number) {
  return value.toString().padStart(2, "0");
}
