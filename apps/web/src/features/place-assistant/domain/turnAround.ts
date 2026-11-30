import { approxDistanceMeters, bearingDegrees } from '../../../shared/geo/distance';
import type { LatLng } from '../../../shared/geo/types';

/** Mã quay đầu của VietMap (chuẩn GraphHopper). */
const U_TURN_SIGNS = new Set([-98, -8, 8]);
/** Đầu tuyến lệch hướng đang đi từ chừng này trở lên thì coi là phải quay lại. */
const REVERSE_ANGLE_DEG = 135;
/** Nhìn xa chừng này để lấy hướng đầu tuyến, bỏ qua đoạn cụt ngắn từ vị trí GPS ra mặt đường. */
const LOOKAHEAD_METERS = 25;
/** Chậm hơn mức này thì hướng GPS không đáng tin (đang đứng hoặc đi bộ rất chậm). */
const MIN_SPEED_MPS = 1.5;
const MIN_MOVE_METERS = 15;

export type CompassPoint = 'Bắc' | 'Đông Bắc' | 'Đông' | 'Đông Nam' | 'Nam' | 'Tây Nam' | 'Tây' | 'Tây Bắc';
const compass: readonly CompassPoint[] = [
  'Bắc',
  'Đông Bắc',
  'Đông',
  'Đông Nam',
  'Nam',
  'Tây Nam',
  'Tây',
  'Tây Bắc',
];

/**
 * - `now`: tuyến bắt đầu ngược hướng đang đi.
 * - `later`: giữa tuyến có chỉ dẫn quay đầu, cách `meters`.
 * - `unknown`: chưa biết đang đi hướng nào; chỉ nói được tuyến bắt đầu về hướng nào.
 */
export type TurnAround =
  { kind: 'now' } | { kind: 'later'; meters: number } | { kind: 'unknown'; startsToward: CompassPoint };

export type MotionFix = LatLng & {
  accuracyMeters: number;
  headingDegrees: number | null;
  speedMetersPerSecond: number | null;
};

/** Hướng đang di chuyển suy từ vài lần đo GPS; null khi không đủ chắc chắn. */
export function headingFromFixes(fixes: readonly MotionFix[]): number | null {
  const last = fixes.at(-1);
  if (!last) return null;
  if (last.headingDegrees !== null && (last.speedMetersPerSecond ?? 0) >= MIN_SPEED_MPS)
    return last.headingDegrees;
  const first = fixes[0]!;
  const moved = approxDistanceMeters(first, last);
  // Dịch chuyển phải lớn hơn sai số GPS, nếu không chỉ là nhiễu khi đứng yên.
  return moved >= Math.max(MIN_MOVE_METERS, last.accuracyMeters) ? bearingDegrees(first, last) : null;
}

/** `points`: hình học tuyến [vĩ độ, kinh độ]. */
function startBearing(points: readonly (readonly [number, number])[]): number | null {
  const [first] = points;
  if (!first) return null;
  const origin = { lat: first[0], lng: first[1] };
  let target: LatLng | null = null;
  for (const [lat, lng] of points.slice(1)) {
    target = { lat, lng };
    if (approxDistanceMeters(origin, target) >= LOOKAHEAD_METERS) break;
  }
  return target && approxDistanceMeters(origin, target) > 1 ? bearingDegrees(origin, target) : null;
}

export function findTurnAround(
  leg: {
    points: readonly (readonly [number, number])[];
    instructions?: readonly { sign?: number; distanceMeters: number }[];
  },
  heading: number | null,
): TurnAround | null {
  const start = startBearing(leg.points);
  if (start !== null && heading !== null) {
    const difference = Math.abs(((start - heading + 540) % 360) - 180);
    if (difference >= REVERSE_ANGLE_DEG) return { kind: 'now' };
  }
  let travelled = 0;
  for (const step of leg.instructions ?? []) {
    if (step.sign !== undefined && U_TURN_SIGNS.has(step.sign))
      return { kind: 'later', meters: Math.round(travelled) };
    travelled += step.distanceMeters;
  }
  if (heading === null && start !== null)
    return { kind: 'unknown', startsToward: compass[Math.round(start / 45) % 8]! };
  return null;
}
