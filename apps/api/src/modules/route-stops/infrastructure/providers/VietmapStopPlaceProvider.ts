import type { StopCategory, StopPlace } from '@routetwin/shared';
import { mapWithConcurrency } from '../../../../shared/async/mapWithConcurrency.js';
import { AppError } from '../../../../shared/errors/AppError.js';
import type { PoiCandidate, PoiSearchProvider } from '../../../places/application/ports/PoiSearchProvider.js';
import { normalizeText } from '../../../places/domain/poiGeometry.js';
import { matchesQueryName } from '../../../places/domain/poiRelevance.js';
import type { StopPlaceProvider, StopSearchArea } from '../../application/ports/StopPlaceProvider.js';

type Term = { keyword: string; categoryCodes: readonly string[]; excludeName?: string };

/**
 * Từ khóa và mã danh mục VietMap. Mã đã quan sát thật (01/12/2026, quanh Q1 TP.HCM); loại chưa chắc mã
 * thì chỉ gửi từ khóa và giữ những nơi có từ khóa trong tên.
 */
const terms: Record<StopCategory, Term> = {
  fuel: { keyword: 'xăng', categoryCodes: ['10009'] },
  cafe: { keyword: 'cà phê', categoryCodes: ['1001', '1001-1'] },
  restaurant: { keyword: 'nhà hàng', categoryCodes: ['1002', '1005'] },
  pharmacy: { keyword: 'nhà thuốc', categoryCodes: [] },
  atm: { keyword: 'ATM', categoryCodes: [] },
  toilets: { keyword: 'nhà vệ sinh', categoryCodes: [] },
  // Chỉ gửi từ khóa "trường" thì VietMap trả quảng trường, cửa hàng "Trường ..."; phải lọc bằng mã.
  school: {
    keyword: 'trường',
    categoryCodes: ['13002', '13003', '13004', '13005', '13006', '13007', '13008', '13009', '13010', '13015'],
  },
  hospital: { keyword: 'bệnh viện', categoryCodes: ['7003'], excludeName: 'thú y' },
  parking: { keyword: 'bãi giữ xe', categoryCodes: [] },
  park: { keyword: 'công viên', categoryCodes: [] },
  library: { keyword: 'thư viện', categoryCodes: [] },
  bus_stop: { keyword: 'trạm xe buýt', categoryCodes: [] },
  train_station: { keyword: 'ga', categoryCodes: ['11010'] },
  rest_area: { keyword: 'trạm dừng chân', categoryCodes: ['10006'] },
};

/** VietMap Autocomplete chỉ nhận vòng tròn tối đa 5 km. */
const MAX_RADIUS_METERS = 5000;
/** Place v4 tính phí theo lượt: chỉ lấy toạ độ cho vài điểm gần nhất. */
export const MAX_LOCATED_STOPS = 8;
const SEARCH_CONCURRENCY = 4;
const LOCATE_CONCURRENCY = 4;

const unavailable = () =>
  new AppError(502, 'STOP_PLACES_UNAVAILABLE', 'Chưa lấy được địa điểm từ VietMap. Vui lòng thử lại sau.');

/** Tìm điểm dừng bằng VietMap: một lượt Autocomplete cho mỗi tâm, rồi Place v4 cho các điểm gần nhất. */
export class VietmapStopPlaceProvider implements StopPlaceProvider {
  constructor(private readonly provider: PoiSearchProvider) {}

  async search(category: StopCategory, area: StopSearchArea): Promise<StopPlace[]> {
    const term = terms[category];
    const radiusM = Math.min(MAX_RADIUS_METERS, Math.round(area.radiusMeters));
    const searched = await mapWithConcurrency(area.centers, SEARCH_CONCURRENCY, (center) =>
      this.provider.search({ text: term.keyword, center, radiusM, categoryCodes: term.categoryCodes }),
    );
    if (area.centers.length > 0 && !searched.some((item) => item.ok)) throw firstError(searched);

    // Mỗi tâm: bỏ điểm quá xa và điểm sai loại, xếp gần trước; rồi xen kẽ giữa các tâm để phủ cả tuyến.
    const lists = searched.map((item) =>
      item.ok
        ? item.value
            .filter((candidate) => candidate.distanceM === undefined || candidate.distanceM <= radiusM * 1.1)
            .filter(
              (candidate) => term.categoryCodes.length > 0 || matchesQueryName(candidate.name, term.keyword),
            )
            .filter((candidate) => !term.excludeName || !matchesQueryName(candidate.name, term.excludeName))
            .sort((a, b) => (a.distanceM ?? Infinity) - (b.distanceM ?? Infinity))
        : [],
    );
    const chosen: PoiCandidate[] = [];
    const seen = new Set<string>();
    for (
      let round = 0;
      chosen.length < MAX_LOCATED_STOPS && lists.some((list) => round < list.length);
      round++
    ) {
      for (const list of lists) {
        const candidate = list[round];
        if (!candidate || chosen.length >= MAX_LOCATED_STOPS) continue;
        const key = `${normalizeText(candidate.name)}|${normalizeText(candidate.address)}`;
        if (seen.has(candidate.id) || seen.has(key)) continue;
        seen.add(candidate.id);
        seen.add(key);
        chosen.push(candidate);
      }
    }

    const located = await mapWithConcurrency(chosen, LOCATE_CONCURRENCY, (candidate) =>
      this.provider.locate(candidate.id),
    );
    if (chosen.length > 0 && !located.some((item) => item.ok)) throw firstError(located);
    return located.flatMap((item, index) => {
      if (!item.ok) return [];
      const candidate = chosen[index]!;
      return [
        {
          id: `vietmap-${candidate.id}`,
          name: candidate.name || item.value.name,
          address: item.value.address || candidate.address || 'Chưa có địa chỉ',
          lat: item.value.lat,
          lng: item.value.lng,
          category,
          openingHours: null,
        },
      ];
    });
  }
}

/** Giữ lỗi rõ nghĩa của VietMap (chưa cấu hình, hết hạn mức); lỗi lạ thì báo chung. */
function firstError(results: readonly { ok: boolean; error?: unknown }[]): AppError {
  const error = results.find((item) => !item.ok)?.error;
  return error instanceof AppError ? error : unavailable();
}
