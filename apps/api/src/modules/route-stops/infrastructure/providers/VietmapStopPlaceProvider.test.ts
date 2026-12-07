import { describe, expect, it, vi } from 'vitest';
import type {
  PoiCandidate,
  PoiSearchProvider,
  PoiSearchRequest,
} from '../../../places/application/ports/PoiSearchProvider.js';
import { AppError } from '../../../../shared/errors/AppError.js';
import { MAX_LOCATED_STOPS, VietmapStopPlaceProvider } from './VietmapStopPlaceProvider.js';

const candidate = (id: string, name: string, distanceM?: number): PoiCandidate => ({
  id,
  name,
  address: `Địa chỉ ${id}`,
  categoryCodes: [],
  distanceM,
});

function fakeProvider(rows: PoiCandidate[][] | PoiCandidate[]) {
  const perCall = Array.isArray(rows[0]) ? (rows as PoiCandidate[][]) : [rows as PoiCandidate[]];
  let call = 0;
  const provider = {
    search: vi.fn(async (_request: PoiSearchRequest) => perCall[Math.min(call++, perCall.length - 1)]!),
    locate: vi.fn(async (id: string) => ({
      id,
      name: `Tên ${id}`,
      address: `Phố ${id}`,
      lat: 10.7,
      lng: 106.7,
    })),
  } satisfies PoiSearchProvider;
  return provider;
}

const center = { lat: 10.7769, lng: 106.7009 };

describe('VietMap stop places', () => {
  it('sends the category keyword and VietMap codes, then locates the nearest first', async () => {
    const provider = fakeProvider([candidate('far', 'Xăng Xa', 900), candidate('near', 'Xăng Gần', 100)]);
    const places = await new VietmapStopPlaceProvider(provider).search('fuel', {
      centers: [center],
      radiusMeters: 1000,
    });
    expect(provider.search).toHaveBeenCalledWith({
      text: 'xăng',
      center,
      radiusM: 1000,
      categoryCodes: ['10009'],
    });
    expect(places.map((place) => place.id)).toEqual(['vietmap-near', 'vietmap-far']);
    expect(places[0]).toMatchObject({
      name: 'Xăng Gần',
      address: 'Phố near',
      category: 'fuel',
      openingHours: null,
    });
    expect(places[0]).not.toHaveProperty('osmUrl');
  });

  it('keeps only names containing the keyword when the category has no VietMap code', async () => {
    const provider = fakeProvider([
      candidate('a', 'Thư Viện Quận 4', 300),
      candidate('b', 'Khu Phố Bên Kia', 200),
    ]);
    const places = await new VietmapStopPlaceProvider(provider).search('library', {
      centers: [center],
      radiusMeters: 2000,
    });
    expect(places.map((place) => place.name)).toEqual(['Thư Viện Quận 4']);
    expect(provider.locate).toHaveBeenCalledTimes(1);
  });

  it('filters schools by VietMap codes and drops animal hospitals', async () => {
    const provider = fakeProvider([
      candidate('vet', 'Bệnh Viện Thú Y', 100),
      candidate('h', 'Bệnh Viện Quận 4', 200),
    ]);
    const stops = new VietmapStopPlaceProvider(provider);
    const area = { centers: [center], radiusMeters: 2000 };
    expect((await stops.search('hospital', area)).map((place) => place.id)).toEqual(['vietmap-h']);
    await stops.search('school', area);
    expect(provider.search.mock.calls[1]![0].categoryCodes).toContain('13008');
  });

  it('caps the radius at 5 km, drops far rows and limits billed Place lookups', async () => {
    const many = Array.from({ length: 12 }, (_, i) => candidate(`p${i}`, `Nhà Thuốc ${i}`, i * 100));
    const provider = fakeProvider([...many, candidate('x', 'Nhà Thuốc Xa', 9000)]);
    const places = await new VietmapStopPlaceProvider(provider).search('pharmacy', {
      centers: [center],
      radiusMeters: 8000,
    });
    expect(provider.search.mock.calls[0]![0]).toMatchObject({ radiusM: 5000 });
    expect(provider.locate).toHaveBeenCalledTimes(MAX_LOCATED_STOPS);
    expect(places.some((place) => place.id === 'vietmap-x')).toBe(false);
  });

  it('searches every route sample, interleaves them and removes duplicates', async () => {
    const provider = fakeProvider([
      [candidate('a1', 'ATM A1', 50), candidate('dup', 'ATM Chung', 60)],
      [candidate('b1', 'ATM B1', 40), candidate('dup', 'ATM Chung', 70)],
    ]);
    const places = await new VietmapStopPlaceProvider(provider).search('atm', {
      centers: [center, { lat: 10.78, lng: 106.71 }],
      radiusMeters: 1500,
    });
    expect(provider.search).toHaveBeenCalledTimes(2);
    expect(places.map((place) => place.id)).toEqual(['vietmap-a1', 'vietmap-b1', 'vietmap-dup']);
  });

  it('keeps VietMap quota errors and hides unknown failures behind a Vietnamese message', async () => {
    const quota = new AppError(
      429,
      'PLACE_SEARCH_QUOTA',
      'VietMap Search đã đạt hạn mức hoặc chưa được bật.',
    );
    const failing = { search: vi.fn().mockRejectedValue(quota), locate: vi.fn() };
    await expect(
      new VietmapStopPlaceProvider(failing).search('fuel', { centers: [center], radiusMeters: 1000 }),
    ).rejects.toBe(quota);

    const broken = { search: vi.fn().mockRejectedValue(new Error('boom')), locate: vi.fn() };
    await expect(
      new VietmapStopPlaceProvider(broken).search('fuel', { centers: [center], radiusMeters: 1000 }),
    ).rejects.toMatchObject({ code: 'STOP_PLACES_UNAVAILABLE' });
  });

  it('returns an empty list (not an error) when VietMap finds nothing', async () => {
    const provider = fakeProvider([]);
    expect(
      await new VietmapStopPlaceProvider(provider).search('toilets', {
        centers: [center],
        radiusMeters: 1000,
      }),
    ).toEqual([]);
    expect(provider.locate).not.toHaveBeenCalled();
  });
});
