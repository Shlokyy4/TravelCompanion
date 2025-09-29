import polyline from '@mapbox/polyline';
import * as Location from 'expo-location';

// Decode ORS polyline to coordinates
export const decodePolyline = (encoded) => {
  return polyline.decode(encoded).map(([lat, lng]) => ({ latitude: lat, longitude: lng }));
};

// Calculate distance from point to polyline (simple nearest point approximation)
export const distanceToPolyline = (point, polylinePoints, threshold = 100) => {
  let minDist = Infinity;
  for (let i = 0; i < polylinePoints.length - 1; i++) {
    const dist = pointToSegmentDistance(point, polylinePoints[i], polylinePoints[i + 1]);
    if (dist < minDist) minDist = dist;
  }
  return minDist > threshold; // Returns true if deviated
};

// Helper: Distance from point to line segment
const pointToSegmentDistance = (p, a, b) => {
  const dx = b.longitude - a.longitude;
  const dy = b.latitude - a.latitude;
  if (dx === 0 && dy === 0) return getDistance(p, a); // a and b same

  const t = ((p.longitude - a.longitude) * dx + (p.latitude - a.latitude) * dy) / (dx * dx + dy * dy);
  const closest = t < 0 ? a : t > 1 ? b : { latitude: a.latitude + t * dy, longitude: a.longitude + t * dx };
  return getDistance(p, closest); // Use haversine or approx
};

// Haversine distance (in meters)
export const getDistance = (coord1, coord2) => {
  const toRad = (x) => (x * Math.PI) / 180;
  const R = 6371e3; // Earth radius
  const dLat = toRad(coord2.latitude - coord1.latitude);
  const dLng = toRad(coord2.longitude - coord1.longitude);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(coord1.latitude)) * Math.cos(toRad(coord2.latitude)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
};