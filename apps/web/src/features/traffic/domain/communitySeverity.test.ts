import { describe, expect, it } from 'vitest';
import { communitySeverity } from './communitySeverity';
import { toIncidents, toReportsMapLayer } from './trafficPresentation';

const votes = (low: number, medium: number, high: number) => ({ low, medium, high });

describe('communitySeverity', () => {
  it('một người chọn Nặng không thắng được đa số chọn Vừa', () => {
    expect(communitySeverity(votes(0, 2, 1))).toEqual({ level: 'medium', voters: 3 });
    expect(communitySeverity(votes(1, 0, 3))).toEqual({ level: 'high', voters: 4 });
  });
  it('chia đều thì lấy mức giữa thấp hơn', () => {
    expect(communitySeverity(votes(0, 1, 1))?.level).toBe('medium');
    expect(communitySeverity(votes(2, 0, 2))?.level).toBe('low');
  });
  it('chưa đủ hai người hoặc database cũ thì không kết luận', () => {
    expect(communitySeverity(votes(0, 0, 1))).toBeNull();
    expect(communitySeverity(undefined)).toBeNull();
  });
  it('bản đồ và danh sách dùng mức cộng đồng, vẫn giữ mức người gửi', () => {
    const report = {
      id: '1',
      incidentType: 'traffic_jam' as const,
      severity: 'high' as const,
      vehicleScope: 'both' as const,
      lat: 10,
      lng: 106,
      status: 'active' as const,
      createdAt: '2026-12-01T00:00:00.000Z',
      communitySeverityVotes: votes(0, 2, 1),
    };
    expect(toIncidents([report])[0]).toMatchObject({ severity: 'medium', reportedSeverity: 'high' });
    expect(toReportsMapLayer([report]).features[0]!.properties.severity).toBe('medium');
  });
});
