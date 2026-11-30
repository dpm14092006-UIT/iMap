// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { assistantApi } from '../../../features/place-assistant/api/assistantApi';
import { quickNeeds } from '../../../features/place-assistant/domain/quickNeeds';
import { RouteApiClient } from '../../../features/routing/api/RouteApiClient';
import { deferred, routePlan } from '../../../testing/fixtures';
import { useQuickAssist } from './useQuickAssist';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const fuel = quickNeeds[0]!;
const place = {
  id: 'osm-node-1',
  name: 'Trạm A',
  address: '',
  category: 'fuel' as const,
  lat: 10.005,
  lng: 106.005,
  osmUrl: 'https://www.openstreetmap.org/node/1',
  openingHours: null,
};
const found = (places: { place: typeof place; distanceMeters: number }[]) => ({
  status: 'results' as const,
  mode: 'nearby' as const,
  source: 'rules' as const,
  category: 'fuel' as const,
  places,
  radiusMeters: 1000,
  warnings: [],
  searchedAt: new Date().toISOString(),
});

function setup({
  accessToken = 'token' as string | null,
  locate = async () => ({ point: { lat: 10, lng: 106 } }),
} = {}) {
  const routeApi = new RouteApiClient();
  const createPlan = vi
    .spyOn(routeApi, 'createPlan')
    .mockResolvedValue({ ...routePlan('quick'), distanceKm: 0.7 });
  const explore = vi
    .spyOn(assistantApi, 'explorePlaces')
    .mockResolvedValue(found([{ place, distanceMeters: 640 }]));
  const onStartRoute = vi.fn();
  const onOpenDirections = vi.fn();
  const hook = renderHook(() =>
    useQuickAssist({
      readMotion: async () => [],
      accessToken,
      vehicle: 'motorcycle',
      locate,
      routeApi,
      onStartRoute,
      onOpenDirections,
    }),
  );
  return { hook, createPlan, explore, onStartRoute, onOpenDirections };
}

describe('useQuickAssist', () => {
  it('một chạm: tìm quanh GPS, tính đường, chỉ dẫn đường sau khi đồng ý', async () => {
    const { hook, createPlan, explore, onStartRoute } = setup();
    await act(() => hook.result.current.start(fuel));
    expect(explore.mock.calls[0]![0]).toMatchObject({
      category: 'fuel',
      skipIntent: true,
      center: { lat: 10, lng: 106 },
      radiusMeters: 1000,
    });
    expect(createPlan).toHaveBeenCalledTimes(1);
    expect(hook.result.current.state).toMatchObject({ status: 'found', place: { name: 'Trạm A' } });
    expect(onStartRoute).not.toHaveBeenCalled();
    act(() => hook.result.current.accept());
    expect(onStartRoute).toHaveBeenCalledWith(expect.objectContaining({ id: 'quick' }));
    expect(hook.result.current.state).toBeNull();
  });

  it('không có gì trong 1 km thì mở rộng 5 km; vẫn không có thì báo rõ', async () => {
    const { hook, explore, createPlan } = setup();
    explore.mockResolvedValue(found([]));
    await act(() => hook.result.current.start(fuel));
    expect(explore.mock.calls.map(([request]) => request.radiusMeters)).toEqual([1000, 5000]);
    expect(createPlan).not.toHaveBeenCalled();
    expect(hook.result.current.state).toMatchObject({ status: 'error' });
  });

  it('không lấy được GPS thì không đoán vị trí', async () => {
    const { hook, explore } = setup({
      locate: async () => {
        throw new Error('Không xác định được vị trí hiện tại.');
      },
    });
    await act(() => hook.result.current.start(fuel));
    expect(explore).not.toHaveBeenCalled();
    expect(hook.result.current.state).toMatchObject({
      status: 'error',
      message: 'Không xác định được vị trí hiện tại.',
    });
  });

  it('lỗi tính đường: mở bảng chỉ đường thay vì tự dẫn đường', async () => {
    const { hook, createPlan, onStartRoute, onOpenDirections } = setup();
    createPlan.mockResolvedValue({ error: 'lỗi' });
    await act(() => hook.result.current.start(fuel));
    expect(hook.result.current.state).toMatchObject({ status: 'found', plan: null, straightMeters: 640 });
    act(() => hook.result.current.accept());
    expect(onStartRoute).not.toHaveBeenCalled();
    expect(onOpenDirections).toHaveBeenCalledWith(expect.objectContaining({ id: 'osm-node-1' }));
  });

  it('bấm Không khi đang tìm thì kết quả về sau bị bỏ qua', async () => {
    const gps = deferred<{ point: { lat: number; lng: number } }>();
    const { hook, explore } = setup({ locate: () => gps.promise });
    let running!: Promise<void>;
    act(() => {
      running = hook.result.current.start(fuel);
    });
    act(() => hook.result.current.dismiss());
    await act(async () => {
      gps.resolve({ point: { lat: 10, lng: 106 } });
      await running;
    });
    expect(explore).not.toHaveBeenCalled();
    expect(hook.result.current.state).toBeNull();
  });

  it('kết quả để quá 2 phút thì tìm lại, không dẫn từ vị trí cũ', async () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    const { hook, explore, onStartRoute } = setup();
    await act(() => hook.result.current.start(fuel));
    now.mockReturnValue(1_000_000 + 121_000);
    await act(async () => hook.result.current.accept());
    expect(onStartRoute).not.toHaveBeenCalled();
    expect(explore).toHaveBeenCalledTimes(2);
  });

  it('khách chưa đăng nhập không gọi gì', async () => {
    const { hook, explore } = setup({ accessToken: null });
    await act(() => hook.result.current.start(fuel));
    expect(explore).not.toHaveBeenCalled();
    expect(hook.result.current.state).toBeNull();
  });

  it('chọn điểm gần nhất theo đường đi, không theo đường thẳng', async () => {
    const { hook, explore, createPlan } = setup();
    const other = { ...place, id: 'osm-node-2', name: 'Trạm B' };
    explore.mockResolvedValue(
      found([
        { place, distanceMeters: 200 },
        { place: other, distanceMeters: 600 },
      ]),
    );
    // Trạm A sát bên nhưng phải đi vòng 2,5 km; trạm B chỉ 0,7 km.
    createPlan.mockImplementation(async (stops) => ({
      ...routePlan(stops[1]!.id),
      distanceKm: stops[1]!.id === place.id ? 2.5 : 0.7,
    }));
    await act(() => hook.result.current.start(fuel));
    expect(hook.result.current.state).toMatchObject({
      status: 'found',
      place: { name: 'Trạm B' },
      comparedCount: 2,
      comparisonComplete: true,
    });
    expect(explore).toHaveBeenCalledTimes(1);
  });
});
