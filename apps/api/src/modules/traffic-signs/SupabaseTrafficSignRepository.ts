import type { TrafficSignDto, TrafficSignInput } from '@routetwin/shared';
import { AppError } from '../../shared/errors/AppError.js';
import { SupabaseClientFactory } from '../../shared/supabase/SupabaseClientFactory.js';

type DbTrafficSign = {
  id: string;
  label: string;
  category: TrafficSignDto['category'];
  lat: number;
  lng: number;
  heading_deg: number | null;
  created_at: string;
};

export interface TrafficSignRepository {
  listAlongRoute(path: [number, number][], accessToken: string): Promise<TrafficSignDto[]>;
  create(input: TrafficSignInput, accessToken: string): Promise<TrafficSignDto>;
  remove(id: string, accessToken: string): Promise<void>;
  report(id: string, accessToken: string): Promise<void>;
}

/** Biển báo lưu trong Postgres/PostGIS (migration 0012). */
export class SupabaseTrafficSignRepository implements TrafficSignRepository {
  constructor(private readonly clients = new SupabaseClientFactory()) {}

  async listAlongRoute(path: [number, number][], accessToken: string): Promise<TrafficSignDto[]> {
    const line = { type: 'LineString', coordinates: path.map(([lat, lng]) => [lng, lat]) };
    const { data, error } = await this.clients
      .create(accessToken)
      .rpc('get_traffic_signs_along_route', { p_line: JSON.stringify(line) });
    if (error) throw this.toAppError(error);
    return ((data ?? []) as DbTrafficSign[]).map((row) => this.toDto(row));
  }

  async create(input: TrafficSignInput, accessToken: string): Promise<TrafficSignDto> {
    const { data, error } = await this.clients
      .create(accessToken)
      .rpc('create_traffic_sign', {
        p_label: input.label,
        p_category: input.category,
        p_lat: input.lat,
        p_lng: input.lng,
        p_heading_deg: input.headingDeg ?? null,
      })
      .single();
    if (error) throw this.toAppError(error);
    return this.toDto(data as DbTrafficSign);
  }

  async remove(id: string, accessToken: string): Promise<void> {
    const { error } = await this.clients.create(accessToken).rpc('delete_traffic_sign', { p_id: id });
    if (error) throw this.toAppError(error);
  }

  async report(id: string, accessToken: string): Promise<void> {
    const { error } = await this.clients.create(accessToken).rpc('report_traffic_sign', { p_id: id });
    if (error) throw this.toAppError(error);
  }

  private toDto(row: DbTrafficSign): TrafficSignDto {
    return {
      id: row.id,
      label: row.label,
      category: row.category,
      lat: Number(row.lat),
      lng: Number(row.lng),
      ...(row.heading_deg === null ? {} : { headingDeg: Number(row.heading_deg) }),
      createdAt: row.created_at,
    };
  }

  private toAppError(error: { code?: string; message?: string }): AppError {
    if (error.code === 'P0001' && error.message?.includes('TRAFFIC_SIGN_RATE_LIMIT'))
      return new AppError(429, 'TRAFFIC_SIGN_RATE_LIMIT', 'Bạn đã gửi quá nhiều biển báo trong một giờ.');
    if (error.code === 'P0002') return new AppError(404, 'SIGN_NOT_FOUND', 'Không tìm thấy biển báo');
    if (error.code === '42501') return new AppError(401, 'AUTH_REQUIRED', 'Vui lòng đăng nhập lại');
    if (error.code === '22023' || error.code === '23514')
      return new AppError(400, 'INVALID_TRAFFIC_SIGN', 'Thông tin biển báo không hợp lệ');
    console.error('Supabase traffic sign operation failed', { code: error.code });
    return new AppError(503, 'TRAFFIC_SIGNS_UNAVAILABLE', 'Chưa tải được dữ liệu biển báo lúc này');
  }
}
