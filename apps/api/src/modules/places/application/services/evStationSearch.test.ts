import { describe, expect, it, vi } from 'vitest';
import { SearchPoisAlongRouteUseCase } from '../use-cases/SearchPoisAlongRouteUseCase.js';
import { SearchPoisNearbyUseCase } from '../use-cases/SearchPoisNearbyUseCase.js';
import type { EvStation } from '../ports/EvStationDirectory.js';

const station = (name: string, lat: number, lng = 106.7): EvStation => ({ name, lat, lng, powerKw: [60] });
const provider = () => ({ search: vi.fn(async () => []), locate: vi.fn() });
const directory = (stations: EvStation[] | null) => ({
  list: async () => (stations ? { source: 'osm' as const, stations } : null),
});
const path: [number, number][] = [
  [10.7, 106.7],
  [10.8, 106.7],
];

describe('tìm trạm sạc trong danh sách nhập sẵn', () => {
  it('quanh đây: xếp theo khoảng cách, bỏ trạm ngoài bán kính, gộp thêm kết quả nhà cung cấp', async () => {
    const remote = provider();
    const stations = [station('xa', 10.71), station('gần', 10.701), station('ngoài', 10.9)];
    const results = await new SearchPoisNearbyUseCase(remote, directory(stations)).execute({
      lat: 10.7,
      lng: 106.7,
      category: 'ev',
      radiusM: 2000,
      limit: 15,
    });
    expect(results.map((item) => item.name)).toEqual(['gần', 'xa']);
    expect(results[0]).toMatchObject({ source: 'osm', powerKw: [60], category: 'ev' });
    expect(remote.search).toHaveBeenCalled();
  });

  it('quanh đây: khi vượt giới hạn chỉ lấy các trạm gần nhất', async () => {
    const stations = [4, 1, 3, 2].map((i) => station(`${i}`, 10.7 + i * 0.001));
    const results = await new SearchPoisNearbyUseCase(provider(), directory(stations)).execute({
      lat: 10.7,
      lng: 106.7,
      category: 'ev',
      radiusM: 2000,
      limit: 2,
    });
    expect(results.map((item) => item.name)).toEqual(['1', '2']);
  });

  it('dọc tuyến: khi vượt giới hạn vẫn trải cả tuyến và xếp theo vị trí', async () => {
    const stations = [
      ...[0, 1, 2, 3, 4].map((i) => station(`đầu ${i}`, 10.701 + i * 0.001)),
      station('cuối', 10.799),
      station('lệch', 10.75, 106.8),
    ];
    const results = await new SearchPoisAlongRouteUseCase(provider(), directory(stations)).execute({
      path,
      category: 'ev',
      radiusM: 1500,
      limit: 2,
    });
    expect(results).toHaveLength(2);
    expect(results[0]!.name).toMatch(/^đầu/);
    expect(results[1]!.name).toBe('cuối');
  });

  it.each([
    ['chưa có dữ liệu', { category: 'ev' as const }, null],
    ['từ khóa tự do', { category: 'ev' as const, query: 'trạm sạc ABC' }, [station('a', 10.7)]],
    ['danh mục khác', { category: 'fuel' as const }, [station('a', 10.7)]],
  ])('%s thì dùng nhà cung cấp tìm kiếm', async (_label, term, stations) => {
    const remote = provider();
    await new SearchPoisAlongRouteUseCase(remote, directory(stations)).execute({
      path,
      radiusM: 1500,
      limit: 15,
      ...term,
    });
    expect(remote.search).toHaveBeenCalled();
  });

  it('bỏ kết quả nhà cung cấp trùng trạm nhập sẵn (< 100 m) và giữ phần còn lại', async () => {
    const remote = {
      search: vi.fn(async () => [
        { id: 'a', name: 'Trùng', address: '', categoryCodes: [], distanceM: 10 },
        { id: 'b', name: 'Khác', address: '', categoryCodes: [], distanceM: 20 },
      ]),
      locate: vi.fn(async (id: string) => ({
        id,
        name: id,
        address: 'VietMap',
        lat: id === 'a' ? 10.7001 : 10.705,
        lng: 106.7,
      })),
    };
    const results = await new SearchPoisNearbyUseCase(remote, directory([station('nhập sẵn', 10.7)])).execute(
      {
        lat: 10.7,
        lng: 106.7,
        category: 'ev',
        radiusM: 2000,
        limit: 15,
      },
    );
    expect(results.map((item) => item.name)).toEqual(['nhập sẵn', 'Khác']);
  });

  it('nhà cung cấp lỗi thì vẫn trả trạm nhập sẵn', async () => {
    const remote = { search: vi.fn(async () => Promise.reject(new Error('hết hạn mức'))), locate: vi.fn() };
    const results = await new SearchPoisNearbyUseCase(remote, directory([station('a', 10.7)])).execute({
      lat: 10.7,
      lng: 106.7,
      category: 'ev',
      radiusM: 2000,
      limit: 15,
    });
    expect(results.map((item) => item.name)).toEqual(['a']);
  });
});
