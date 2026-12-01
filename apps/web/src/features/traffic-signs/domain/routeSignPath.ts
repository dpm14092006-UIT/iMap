import { projectOntoSegment } from '../../../shared/geo/polyline';
import { toLatLng, type Coordinate } from '../../../shared/geo/types';

/** Sai số tối đa khi bỏ bớt điểm (mét); nhỏ hơn nhiều so với bán kính tìm biển 60 m của máy chủ. */
const TOLERANCE_METERS = 10;
/** 5 chữ số thập phân ≈ 1 m, đủ chính xác và giữ request nhỏ. */
const round = (value: number) => Math.round(value * 1e5) / 1e5;

/** Rút gọn đường gấp khúc (Douglas–Peucker, không đệ quy) và làm tròn tọa độ. */
export function simplifyPath(points: Coordinate[], toleranceMeters = TOLERANCE_METERS): Coordinate[] {
  const keep = new Set([0, points.length - 1]);
  const ranges: [number, number][] = [[0, points.length - 1]];
  while (ranges.length) {
    const [first, last] = ranges.pop()!;
    let farthest = -1;
    let distance = toleranceMeters;
    for (let index = first + 1; index < last; index++) {
      const offset = projectOntoSegment(toLatLng(points[index]!), points[first]!, points[last]!);
      if (offset.distanceMeters > distance) {
        farthest = index;
        distance = offset.distanceMeters;
      }
    }
    if (farthest < 0) continue;
    keep.add(farthest);
    ranges.push([first, farthest], [farthest, last]);
  }
  return points
    .filter((_, index) => keep.has(index))
    .map(([lat, lng]): Coordinate => [round(lat), round(lng)]);
}

/** Chia thành các đoạn tối đa `size` điểm; đoạn sau bắt đầu ở điểm cuối của đoạn trước. */
export function chunkPath(points: Coordinate[], size: number): Coordinate[][] {
  const chunks: Coordinate[][] = [];
  for (let start = 0; start < points.length - 1; start += size - 1)
    chunks.push(points.slice(start, start + size));
  return chunks;
}
