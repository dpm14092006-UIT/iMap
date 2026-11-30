import { getSupabaseClient } from '../../auth/services/supabaseClient';
import type { Place } from '../../places/types';
import { savedRouteKey } from '../domain/savedRouteKey';
import { savedRouteStops } from '../domain/savedRouteQuery';
import type { SavedRoute } from '../types';

/** Số tuyến tối đa mỗi tài khoản; trùng với trigger trong migration 0010. */
export const ACCOUNT_SAVED_ROUTE_LIMIT = 100;

/** Tuyến đã lưu trên tài khoản. */
export interface SavedRouteRemote {
  list(userId: string): Promise<SavedRoute[]>;
  upsert(userId: string, route: SavedRoute): Promise<void>;
  remove(userId: string, key: string): Promise<void>;
}

/** `rejected`: máy chủ từ chối đúng bản ghi này (gửi lại y nguyên cũng vậy); `limit`: tài khoản đã đầy. */
export class SavedRouteRemoteError extends Error {
  constructor(
    message: string,
    readonly reason: 'unavailable' | 'rejected' | 'limit',
  ) {
    super(message);
    this.name = 'SavedRouteRemoteError';
  }
}

type SavedRouteRow = {
  id: string;
  title: string;
  kind: string;
  vehicle: string;
  objective: string;
  avoid_ferry: boolean;
  waypoints: unknown;
  saved_at: string;
};

const isPlace = (value: unknown): value is Place => {
  const place = value as Partial<Place> | null;
  return typeof place?.name === 'string' && Number.isFinite(place.lat) && Number.isFinite(place.lng);
};

export function savedRouteFromRow(row: SavedRouteRow): SavedRoute | null {
  const stops = row.waypoints;
  if (!Array.isArray(stops) || stops.length < 2 || !stops.every(isPlace)) return null;
  const origin = stops[0]!;
  const destination = stops[stops.length - 1]!;
  return {
    id: row.id,
    kind: row.kind === 'multi' ? 'multi' : 'route',
    title: row.title,
    origin,
    destination,
    stops,
    vehicle: row.vehicle === 'car' ? 'car' : 'motorcycle',
    objective: row.objective === 'distance' ? 'distance' : 'time',
    avoidFerry: row.avoid_ferry,
    savedAt: Date.parse(row.saved_at) || undefined,
    originId: origin.id,
    originName: origin.name,
    destinationId: destination.id,
    destinationName: destination.name,
  };
}

export function savedRouteToRow(userId: string, route: SavedRoute) {
  return {
    user_id: userId,
    route_key: savedRouteKey(route),
    title: route.title.slice(0, 300),
    kind: route.kind,
    vehicle: route.vehicle,
    objective: route.objective ?? 'time',
    avoid_ferry: route.avoidFerry ?? false,
    waypoints: savedRouteStops(route),
    saved_at: new Date(route.savedAt ?? Date.now()).toISOString(),
  };
}

function toRemoteError(error: { code?: string; message: string }): SavedRouteRemoteError {
  if (error.message.includes('SAVED_ROUTE_LIMIT')) return new SavedRouteRemoteError(error.message, 'limit');
  // Lớp 22 (dữ liệu sai) và 23 (vi phạm ràng buộc) của Postgres.
  const rejected = /^2[23]/.test(error.code ?? '');
  return new SavedRouteRemoteError(error.message, rejected ? 'rejected' : 'unavailable');
}

async function requireClient() {
  const client = await getSupabaseClient();
  if (!client) throw new SavedRouteRemoteError('Supabase chưa được cấu hình', 'unavailable');
  return client;
}

/** Đọc/ghi thẳng bảng saved_routes; RLS chỉ cho mỗi tài khoản đụng tới dòng của mình. */
export class SupabaseSavedRouteRemote implements SavedRouteRemote {
  async list(userId: string): Promise<SavedRoute[]> {
    const client = await requireClient();
    const { data, error } = await client
      .from('saved_routes')
      .select('id,title,kind,vehicle,objective,avoid_ferry,waypoints,saved_at')
      .eq('user_id', userId)
      .not('route_key', 'is', null)
      .order('saved_at', { ascending: false })
      .limit(ACCOUNT_SAVED_ROUTE_LIMIT);
    if (error) throw toRemoteError(error);
    return (data as SavedRouteRow[])
      .map(savedRouteFromRow)
      .filter((route): route is SavedRoute => route !== null);
  }

  async upsert(userId: string, route: SavedRoute): Promise<void> {
    const client = await requireClient();
    const { error } = await client
      .from('saved_routes')
      .upsert(savedRouteToRow(userId, route), { onConflict: 'user_id,route_key' });
    if (error) throw toRemoteError(error);
  }

  async remove(userId: string, key: string): Promise<void> {
    const client = await requireClient();
    const { error } = await client.from('saved_routes').delete().eq('user_id', userId).eq('route_key', key);
    if (error) throw toRemoteError(error);
  }
}
