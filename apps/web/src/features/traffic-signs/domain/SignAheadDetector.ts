import type { TrafficSignDto } from '@routetwin/shared';
import type { RoutePath } from '../../guidance/domain/RoutePath';
import { bearingDegrees, headingDifference } from './bearing';

export type SignOnRoute = {
  sign: TrafficSignDto;
  /** Vị trí của biển, mét dọc tuyến tính từ điểm xuất phát. */
  progressMeters: number;
};

/** Biển cách tim đường dưới bao nhiêu mét thì coi là nằm trên tuyến. */
export const SIGN_CORRIDOR_METERS = 50;
/** Báo trước khi còn cách biển bao xa (mét, đo dọc tuyến). */
export const SIGN_LOOKAHEAD_METERS = 500;
/** Lệch hướng quá mức này là biển của chiều ngược lại hoặc đường cắt ngang. */
const MAX_HEADING_DIFFERENCE_DEG = 60;
/** Đo hướng tuyến trên một đoạn ngắn quanh biển (mét). */
const BEARING_SPAN_METERS = 20;

/**
 * Các biển áp dụng cho tuyến này, xếp theo thứ tự đi qua. Tuyến đi qua cùng chỗ hai lần (đi rồi về)
 * thì khớp ở lần đi gần nhất theo hình học.
 */
export function signsOnRoute(path: RoutePath, signs: TrafficSignDto[]): SignOnRoute[] {
  const matched: SignOnRoute[] = [];
  for (const sign of signs) {
    const match = path.closest(sign);
    if (!match || match.distance > SIGN_CORRIDOR_METERS) continue;
    if (sign.headingDeg !== undefined) {
      const routeHeading = bearingDegrees(
        path.pointAt(match.progress - BEARING_SPAN_METERS / 2),
        path.pointAt(match.progress + BEARING_SPAN_METERS / 2),
      );
      if (headingDifference(routeHeading, sign.headingDeg) > MAX_HEADING_DIFFERENCE_DEG) continue;
    }
    matched.push({ sign, progressMeters: match.progress });
  }
  return matched.sort((a, b) => a.progressMeters - b.progressMeters);
}

/** Biển gần nhất phía trước chưa được báo; `null` khi chưa tới gần biển nào. */
export function nextSignAhead(
  signs: SignOnRoute[],
  progressMeters: number,
  announced: ReadonlySet<string>,
): (SignOnRoute & { distanceAheadMeters: number }) | null {
  for (const item of signs) {
    const distanceAheadMeters = item.progressMeters - progressMeters;
    if (distanceAheadMeters < 0 || announced.has(item.sign.id)) continue;
    return distanceAheadMeters <= SIGN_LOOKAHEAD_METERS ? { ...item, distanceAheadMeters } : null;
  }
  return null;
}

/** Dữ liệu biển còn thưa: qua biển tốc độ quá xa thì không còn chắc giới hạn đó, nên ẩn. */
export const SPEED_LIMIT_VALID_METERS = 2000;

export function speedLimitOf(label: string): number | null {
  const value = /tốc độ(?! tối thiểu)\D*(\d{1,3})\s*km/i.exec(label)?.[1];
  return value ? Number(value) : null;
}

/** Giới hạn tốc độ của biển gần nhất vừa đi qua; `null` khi không biết. */
export function speedLimitAt(signs: SignOnRoute[], progressMeters: number): number | null {
  for (let index = signs.length - 1; index >= 0; index -= 1) {
    const { sign, progressMeters: at } = signs[index]!;
    const limit = speedLimitOf(sign.label);
    if (limit === null || at > progressMeters) continue;
    return progressMeters - at <= SPEED_LIMIT_VALID_METERS ? limit : null;
  }
  return null;
}
