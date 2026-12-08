import { describe, expect, it } from 'vitest';
import { signGlyph } from './signMarkers';

describe('signGlyph', () => {
  it('biển tốc độ hiện số km/h', () => {
    expect(signGlyph({ label: 'Tốc độ tối đa 50 km/h', category: 'prohibition' })).toBe('50');
    expect(signGlyph({ label: 'Giới hạn tốc độ 40 km/h', category: 'prohibition' })).toBe('40');
  });

  it('biển khác hiện ký hiệu theo nhóm', () => {
    expect(signGlyph({ label: 'Cấm đỗ xe', category: 'prohibition' })).toBe('✕');
    expect(signGlyph({ label: 'Đường trơn trượt', category: 'warning' })).toBe('!');
  });
});
