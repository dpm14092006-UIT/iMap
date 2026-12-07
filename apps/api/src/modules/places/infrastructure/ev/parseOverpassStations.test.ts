import { describe, expect, it } from 'vitest';
import { parseOverpassStations } from './parseOverpassStations.js';

describe('parseOverpassStations', () => {
  it('lấy toạ độ của node và tâm của way, công suất chỉ từ đầu nối DC', () => {
    const result = parseOverpassStations([
      {
        type: 'node',
        lat: 10.7,
        lon: 106.7,
        tags: {
          name: 'VinFast A',
          'socket:type2_combo:output': '150 kW',
          'socket:type2:output': '22 kW',
          'socket:chademo:output': '50;100 kW',
        },
      },
      {
        type: 'way',
        center: { lat: 21, lon: 105.8 },
        tags: { operator: 'EVN', 'socket:ccs:output': '600 W' },
      },
    ]);
    expect(result).toEqual([
      { name: 'VinFast A', lat: 10.7, lng: 106.7, powerKw: [50, 100, 150] },
      { name: 'EVN', lat: 21, lng: 105.8, powerKw: [0.6] },
    ]);
  });

  it('đặt tên mặc định, gộp điểm trùng, bỏ điểm không có toạ độ và trạm không cho ô tô', () => {
    const tags = { 'socket:ccs:output': '60 kW' };
    expect(
      parseOverpassStations([
        { type: 'node', lat: 1, lon: 2, tags },
        { type: 'node', lat: 1, lon: 2, tags: { 'socket:ccs:output': '120 kW' } },
        { type: 'node', tags },
        { type: 'node', lat: 3, lon: 4, tags: { motorcar: 'no' } },
        { type: 'node', lat: 5, lon: 6, tags: { bicycle: 'yes' } },
      ]),
    ).toEqual([{ name: 'Trạm sạc xe điện', lat: 1, lng: 2, powerKw: [60, 120] }]);
  });
});
