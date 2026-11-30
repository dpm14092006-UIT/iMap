import type { SavedRouteChange } from '../domain/savedRouteChanges';
import type { SavedRoute } from '../types';

export type AccountSavedRouteState = { routes: SavedRoute[]; queue: SavedRouteChange[] };

export interface AccountSavedRouteCache {
  read(): AccountSavedRouteState;
  /** Trả về false nếu trình duyệt không cho ghi; khi đó trạng thái chỉ còn trong bộ nhớ của tab. */
  write(state: AccountSavedRouteState): boolean;
}

const isRoute = (route: SavedRoute | undefined) => Boolean(route?.origin?.name && route.kind);

/**
 * Bản sao trên máy của tuyến đã lưu theo từng tài khoản, kèm hàng đợi chưa đồng bộ.
 * Giúp xem được ngay và không mất thao tác khi mất mạng hoặc đóng tab.
 */
export class LocalStorageAccountSavedRouteCache implements AccountSavedRouteCache {
  private readonly key: string;
  private memory: AccountSavedRouteState | null = null;

  constructor(userId: string) {
    this.key = `routetwin-saved-routes-v2:account:${userId}`;
  }

  read(): AccountSavedRouteState {
    if (this.memory) return this.memory;
    try {
      const value = JSON.parse(localStorage.getItem(this.key) ?? 'null') as AccountSavedRouteState | null;
      return {
        routes: Array.isArray(value?.routes) ? value.routes.filter(isRoute) : [],
        queue: Array.isArray(value?.queue)
          ? value.queue.filter((change) => change?.key && (change.type === 'delete' || isRoute(change.route)))
          : [],
      };
    } catch {
      return { routes: [], queue: [] };
    }
  }

  write(state: AccountSavedRouteState): boolean {
    try {
      localStorage.setItem(this.key, JSON.stringify(state));
      this.memory = null;
      return true;
    } catch {
      this.memory = state;
      return false;
    }
  }
}
