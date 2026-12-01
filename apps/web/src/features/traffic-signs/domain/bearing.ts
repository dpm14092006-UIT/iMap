import type { LatLng } from '../../../shared/geo/types';

const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

/** Hướng đi từ `from` tới `to` (0 = bắc, 90 = đông). */
export function bearingDegrees(from: LatLng, to: LatLng): number {
  const dLng = toRadians(to.lng - from.lng);
  const y = Math.sin(dLng) * Math.cos(toRadians(to.lat));
  const x =
    Math.cos(toRadians(from.lat)) * Math.sin(toRadians(to.lat)) -
    Math.sin(toRadians(from.lat)) * Math.cos(toRadians(to.lat)) * Math.cos(dLng);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

/** Góc lệch nhỏ nhất giữa hai hướng, 0..180. */
export function headingDifference(a: number, b: number): number {
  return Math.abs(((((a - b + 540) % 360) + 360) % 360) - 180);
}
