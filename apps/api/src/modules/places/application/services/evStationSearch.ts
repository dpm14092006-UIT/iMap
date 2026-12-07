import type { PoiCategory, PoiResult } from '@routetwin/shared';
import { haversineMeters } from '../../../../shared/geo/haversine.js';
import { detourMinutes, projectOnPath, type LatLng, type LatLngTuple } from '../../domain/poiGeometry.js';
import type {
  EvStation,
  EvStationDirectory,
  EvStationList,
  EvStationSource,
} from '../ports/EvStationDirectory.js';

const METERS_PER_DEGREE_LAT = 111_000;

/** Danh sách nhập sẵn bổ sung cho tìm theo danh mục "Sạc EV"; từ khóa tự do chỉ hỏi nhà cung cấp. */
export async function evStationsFor(
  directory: EvStationDirectory | undefined,
  term: { query?: string | undefined; category?: PoiCategory | undefined },
): Promise<EvStationList | null> {
  if (term.category !== 'ev' || term.query?.trim()) return null;
  return (await directory?.list()) ?? null;
}

const toResult = (
  station: EvStation,
  source: EvStationSource,
): Omit<PoiResult, 'distanceFromRouteM' | 'positionAlongRouteM' | 'detourMin'> => ({
  id: `evmap:${station.lat},${station.lng}:${station.name}`,
  name: station.name,
  address: '',
  lat: station.lat,
  lng: station.lng,
  category: 'ev',
  categoryCodes: [],
  powerKw: station.powerKw,
  source,
});

export function evStationsNearby(
  { stations, source }: EvStationList,
  center: LatLng,
  radiusM: number,
  limit: number,
): PoiResult[] {
  return stations
    .map((station) => ({ station, distance: haversineMeters(center, station) }))
    .filter(({ distance }) => distance <= radiusM)
    .sort((a, b) => a.distance - b.distance)
    .slice(0, limit)
    .map(({ station, distance }) => ({
      ...toResult(station, source),
      distanceFromRouteM: 0,
      positionAlongRouteM: 0,
      detourMin: 0,
      distanceFromCenterM: Math.round(distance),
    }));
}

/**
 * Trạm trong bán kính quanh tuyến. Khi nhiều hơn `limit`, chia tuyến thành `limit` đoạn và lần lượt lấy
 * trạm sát tuyến nhất của mỗi đoạn, để kết quả trải cả tuyến thay vì dồn ở đô thị đầu tuyến.
 */
export function evStationsAlongRoute(
  { stations, source }: EvStationList,
  path: readonly LatLngTuple[],
  radiusM: number,
  limit: number,
): PoiResult[] {
  // Lọc thô bằng khung bao của tuyến trước khi chiếu từng trạm lên tuyến.
  const lats = path.map(([lat]) => lat);
  const lngs = path.map(([, lng]) => lng);
  const latPad = radiusM / METERS_PER_DEGREE_LAT;
  const lngPad = latPad / Math.cos((Math.max(...lats.map(Math.abs)) * Math.PI) / 180);
  const [south, north] = [Math.min(...lats) - latPad, Math.max(...lats) + latPad];
  const [west, east] = [Math.min(...lngs) - lngPad, Math.max(...lngs) + lngPad];

  const near = stations
    .filter(({ lat, lng }) => lat >= south && lat <= north && lng >= west && lng <= east)
    .map((station) => ({ station, ...projectOnPath(station, path) }))
    .filter(({ distanceM }) => distanceM <= radiusM);

  const totalM = Math.max(1, ...near.map(({ alongM }) => alongM));
  const buckets: (typeof near)[] = Array.from({ length: limit }, () => []);
  for (const item of [...near].sort((a, b) => a.distanceM - b.distanceM))
    buckets[Math.min(limit - 1, Math.floor((item.alongM / totalM) * limit))]!.push(item);

  const chosen: typeof near = [];
  for (let round = 0; chosen.length < limit && buckets.some((bucket) => round < bucket.length); round++)
    for (const bucket of buckets) {
      const item = bucket[round];
      if (item && chosen.length < limit) chosen.push(item);
    }

  return chosen
    .sort((a, b) => a.alongM - b.alongM || a.distanceM - b.distanceM)
    .map(({ station, distanceM, alongM }) => ({
      ...toResult(station, source),
      distanceFromRouteM: Math.round(distanceM),
      positionAlongRouteM: Math.round(alongM),
      detourMin: detourMinutes(distanceM),
    }));
}

const DUPLICATE_RADIUS_M = 100;

/**
 * Gộp trạm trong danh sách nhập sẵn với kết quả nhà cung cấp: bỏ kết quả nhà cung cấp nằm trong 100 m
 * của một trạm nhập sẵn rồi xếp theo `sortBy`. Nếu vượt `limit`: quanh một tâm thì lấy các trạm gần nhất,
 * dọc tuyến thì lấy đều để trải cả tuyến.
 */
export function mergeEvResults(
  local: PoiResult[],
  remote: PoiResult[],
  limit: number,
  sortBy: 'route' | 'center',
): PoiResult[] {
  const extra = remote.filter(
    (poi) => !local.some((station) => haversineMeters(station, poi) <= DUPLICATE_RADIUS_M),
  );
  const key = (poi: PoiResult) =>
    sortBy === 'route' ? poi.positionAlongRouteM : (poi.distanceFromCenterM ?? 0);
  const all = [...local, ...extra].sort((a, b) => key(a) - key(b));
  if (sortBy === 'center' || all.length <= limit) return all.slice(0, limit);
  return Array.from({ length: limit }, (_, i) => all[Math.floor((i * all.length) / limit)]!);
}
