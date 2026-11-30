import { describe, expect, it, vi } from 'vitest';
import {
  bestByRoad,
  checkNearestByRoad,
  isComparisonComplete,
  MAX_ROUTE_CHECKS,
  type Checked,
} from './nearestByRoad';

const list = (...meters: number[]) =>
  meters.map((distanceMeters, index) => ({ place: { id: `p${index}` }, distanceMeters }));
const run = async (candidates: ReturnType<typeof list>, road: Record<string, number | null>) => {
  const checked = new Map<string, Checked<{ id: string }, string>>();
  const measure = vi.fn(async ({ id }: { id: string }) =>
    road[id] == null ? null : { route: id, roadMeters: road[id]! },
  );
  await checkNearestByRoad(candidates, checked, measure, new AbortController().signal);
  return { checked, measure };
};

describe('checkNearestByRoad', () => {
  it('kiểm tra tiếp khi điểm xa hơn theo đường thẳng vẫn có thể gần hơn theo đường đi', async () => {
    const candidates = list(100, 200, 300, 400, 5000);
    const { checked, measure } = await run(candidates, { p0: 3000, p1: 2800, p2: 2600, p3: 450, p4: 1 });
    expect(bestByRoad(checked)?.place.id).toBe('p3');
    // p4 xa theo đường thẳng hơn 450 m đường đi nên không thể gần hơn.
    expect(measure).toHaveBeenCalledTimes(4);
    expect(isComparisonComplete(candidates, checked, false)).toBe(true);
  });
  it('có trần số lần gọi và nói rõ khi chưa so hết', async () => {
    const candidates = list(1, 2, 3, 4, 5, 6, 7, 8);
    const road = Object.fromEntries(candidates.map(({ place }) => [place.id, 9000]));
    const { checked, measure } = await run(candidates, road);
    expect(measure).toHaveBeenCalledTimes(MAX_ROUTE_CHECKS);
    expect(isComparisonComplete(candidates, checked, true)).toBe(false);
  });
  it('dịch vụ chỉ đường hỏng thì dừng sau loạt đầu', async () => {
    const { measure, checked } = await run(list(1, 2, 3, 4, 5), {});
    expect(measure).toHaveBeenCalledTimes(3);
    expect(bestByRoad(checked)).toBeUndefined();
  });
});
