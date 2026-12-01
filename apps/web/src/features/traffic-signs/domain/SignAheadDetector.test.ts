import type { TrafficSignDto } from '@routetwin/shared';
import { describe, expect, it } from 'vitest';
import { RoutePath } from '../../guidance/domain/RoutePath';
import { nextSignAhead, signsOnRoute } from './SignAheadDetector';

// Tuyến thẳng từ nam lên bắc, dài khoảng 2,2 km.
const path = new RoutePath([
  {
    points: [
      [10.77, 106.7],
      [10.79, 106.7],
    ],
  },
]);
const sign = (id: string, lat: number, extra: Partial<TrafficSignDto> = {}): TrafficSignDto => ({
  id,
  label: id,
  category: 'warning',
  lat,
  lng: 106.7,
  createdAt: '2026-12-01T00:00:00Z',
  ...extra,
});

describe('signsOnRoute', () => {
  it('keeps nearby signs in travel order and drops signs on a parallel road', () => {
    const matched = signsOnRoute(path, [
      sign('far', 10.785),
      sign('parallel', 10.775, { lng: 106.701 }),
      // Lệch khoảng 44 m: vẫn tính, bù sai số khi ghim vị trí.
      sign('near', 10.78, { lng: 106.7004 }),
    ]);
    expect(matched.map((item) => item.sign.id)).toEqual(['near', 'far']);
  });

  it('ignores a one-way sign facing the opposite direction', () => {
    const matched = signsOnRoute(path, [
      sign('same', 10.775, { headingDeg: 350 }),
      sign('opposite', 10.78, { headingDeg: 180 }),
    ]);
    expect(matched.map((item) => item.sign.id)).toEqual(['same']);
  });
});

describe('nextSignAhead', () => {
  const onRoute = signsOnRoute(path, [sign('first', 10.78), sign('second', 10.781)]);
  const first = onRoute[0]!.progressMeters;

  it('announces from about 500 m before the sign', () => {
    expect(nextSignAhead(onRoute, first - 520, new Set())).toBeNull();
    expect(nextSignAhead(onRoute, first - 480, new Set())?.sign.id).toBe('first');
  });

  it('skips announced and already passed signs', () => {
    expect(nextSignAhead(onRoute, first - 100, new Set(['first']))?.sign.id).toBe('second');
    expect(nextSignAhead(onRoute, first + 50, new Set())?.sign.id).toBe('second');
  });
});
