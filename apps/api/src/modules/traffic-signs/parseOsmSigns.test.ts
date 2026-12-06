import { describe, expect, it } from 'vitest';
import { parseOsmSign, parseOsmSigns, selectImportableSigns } from './parseOsmSigns.js';

const node = (tags: Record<string, string>, lat = 10.7, lon = 106.7) => ({ type: 'node', lat, lon, tags });

describe('parseOsmSign', () => {
  it('nhận mã QCVN 41 đã biết và hướng theo độ hoặc tên hướng', () => {
    expect(parseOsmSign(node({ traffic_sign: 'VN:P.102', direction: '90' }))).toMatchObject({
      label: 'Cấm đi ngược chiều',
      category: 'prohibition',
      headingDeg: 90,
      described: true,
    });
    expect(parseOsmSign(node({ traffic_sign: 'VN:W.201a', direction: 'south' }))).toMatchObject({
      label: 'Biển báo W.201a',
      category: 'warning',
      headingDeg: 180,
      described: false,
    });
  });

  it('tốc độ tối đa lấy số từ thẻ maxspeed; chữ trên biển được ưu tiên', () => {
    expect(parseOsmSign(node({ traffic_sign: 'maxspeed', maxspeed: '40' }))?.label).toBe(
      'Tốc độ tối đa 40 km/h',
    );
    expect(parseOsmSign(node({ traffic_sign: 'VN:P.102', name: 'Cấm xe tải' }))?.label).toBe('Cấm xe tải');
  });

  it('bỏ biển không có mã hoặc toạ độ, và không đoán hướng khi giá trị lạ', () => {
    expect(parseOsmSign(node({ highway: 'traffic_sign' }))).toBeNull();
    expect(parseOsmSign(node({ traffic_sign: 'yes' }))).toBeNull();
    expect(parseOsmSign(node({ traffic_sign: 'yes', name: 'Cấm xe tải' }))?.label).toBe('Cấm xe tải');
    expect(parseOsmSign(node({ traffic_sign: 'P.102: Wrong way' }))?.label).toBe('Cấm đi ngược chiều');
    expect(parseOsmSign({ type: 'node', tags: { traffic_sign: 'stop' } })).toBeNull();
    expect(parseOsmSign(node({ traffic_sign: 'stop', direction: 'forward' }))).not.toHaveProperty(
      'headingDeg',
    );
  });
});

describe('parseOsmSigns', () => {
  it('gộp biển trùng nhãn và vị trí', () => {
    expect(parseOsmSigns([node({ traffic_sign: 'stop' }), node({ traffic_sign: 'stop' })])).toHaveLength(1);
  });
});

describe('selectImportableSigns', () => {
  it('mặc định chỉ lấy biển có nhãn mô tả', () => {
    const signs = parseOsmSigns([node({ traffic_sign: 'stop' }), node({ traffic_sign: 'city_limit' }, 11)]);
    expect(selectImportableSigns(signs).map((sign) => sign.label)).toEqual(['Dừng lại']);
    expect(selectImportableSigns(signs, true)).toHaveLength(2);
  });
});
