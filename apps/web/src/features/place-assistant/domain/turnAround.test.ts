import { describe, expect, it } from 'vitest';
import { findTurnAround, headingFromFixes } from './turnAround';

/** Tuyến đi thẳng về hướng Nam: [vĩ độ, kinh độ]. */
const south: [number, number][] = [
  [10.001, 106],
  [10.00095, 106],
  [10.0, 106],
];
const fix = (lat: number, speed: number | null = null, heading: number | null = null) => ({
  lat,
  lng: 106,
  accuracyMeters: 8,
  headingDegrees: heading,
  speedMetersPerSecond: speed,
});

describe('findTurnAround', () => {
  it('đang đi hướng Bắc mà tuyến đi hướng Nam: phải quay đầu, dù VietMap không có chỉ dẫn quay đầu', () => {
    expect(findTurnAround({ points: south, instructions: [{ sign: 0, distanceMeters: 100 }] }, 0)).toEqual({
      kind: 'now',
    });
  });
  it('góc lệch tính đúng qua mốc 0/360 độ và rẽ vuông góc không phải quay đầu', () => {
    const north: [number, number][] = [
      [10, 106],
      [10.001, 106],
    ];
    expect(findTurnAround({ points: north }, 355)).toBeNull();
    expect(findTurnAround({ points: south }, 90)).toBeNull();
  });
  it('chỉ dẫn quay đầu giữa tuyến: báo còn bao xa', () => {
    const instructions = [
      { sign: 0, distanceMeters: 240 },
      { sign: -98, distanceMeters: 300 },
    ];
    expect(findTurnAround({ points: south, instructions }, 180)).toEqual({ kind: 'later', meters: 240 });
  });
  it('không biết hướng đang đi: không đoán, chỉ nói tuyến bắt đầu về đâu', () => {
    expect(findTurnAround({ points: south }, null)).toEqual({ kind: 'unknown', startsToward: 'Nam' });
  });
});

describe('headingFromFixes', () => {
  it('ưu tiên hướng GPS khi đang chạy, bỏ qua khi đứng yên', () => {
    expect(headingFromFixes([fix(10, 5, 42)])).toBe(42);
    expect(headingFromFixes([fix(10, 0, 42), fix(10.00001, 0, 200)])).toBeNull();
  });
  it('suy hướng từ dịch chuyển lớn hơn sai số GPS', () => {
    expect(headingFromFixes([fix(10), fix(10.0003)])).toBeCloseTo(0, 0);
    expect(headingFromFixes([])).toBeNull();
  });
});
