import type { NearbyPoiRequest, PoiResult } from '@routetwin/shared';
import { haversineMeters } from '../../../../shared/geo/haversine.js';
import { PoiLookup } from '../services/PoiLookup.js';
import { evStationsFor, evStationsNearby, mergeEvResults } from '../services/evStationSearch.js';
import type { EvStationDirectory } from '../ports/EvStationDirectory.js';
import type { PoiSearchProvider } from '../ports/PoiSearchProvider.js';
import { dedupeByCoordinates } from '../poiResult.js';

/** Tìm địa điểm thật quanh một tâm (một điểm mẫu), xếp theo khoảng cách tới tâm. */
export class SearchPoisNearbyUseCase {
  private readonly lookup: PoiLookup;

  constructor(
    provider: PoiSearchProvider,
    private readonly evDirectory?: EvStationDirectory,
  ) {
    this.lookup = new PoiLookup(provider);
  }

  async execute(request: NearbyPoiRequest): Promise<PoiResult[]> {
    const evList = await evStationsFor(this.evDirectory, request);
    if (!evList) return this.searchProvider(request);
    const center = { lat: request.lat, lng: request.lng };
    const local = evStationsNearby(evList, center, request.radiusM, request.limit);
    // Danh sách nhập sẵn đã đủ dùng nên lỗi của nhà cung cấp không làm hỏng kết quả.
    const remote = await this.searchProvider(request).catch((): PoiResult[] => []);
    return mergeEvResults(local, remote, request.limit, 'center');
  }

  private async searchProvider(request: NearbyPoiRequest): Promise<PoiResult[]> {
    const center = { lat: request.lat, lng: request.lng };
    const found = await this.lookup.find([center], request, request.radiusM, request.limit);
    const results = found
      .map((poi): PoiResult => {
        const distance = Math.round(haversineMeters(center, poi));
        return {
          ...poi,
          distanceFromRouteM: 0,
          positionAlongRouteM: 0,
          detourMin: 0,
          distanceFromCenterM: distance,
        };
      })
      .filter((poi) => poi.distanceFromCenterM! <= request.radiusM)
      .sort((a, b) => a.distanceFromCenterM! - b.distanceFromCenterM!);
    return dedupeByCoordinates(results);
  }
}
