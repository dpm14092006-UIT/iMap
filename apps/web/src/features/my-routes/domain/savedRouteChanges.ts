import type { SavedRoute } from '../types';
import { savedRouteKey } from './savedRouteKey';

/** Một thay đổi trên máy này chưa gửi được lên tài khoản. `changeId` để chỉ gỡ đúng thay đổi đã gửi xong. */
export type SavedRouteChange = { changeId: string; key: string } & (
  { type: 'upsert'; route: SavedRoute } | { type: 'delete' }
);

/** Đưa tuyến lên đầu danh sách, thay bản cũ của đúng tuyến này nếu có. */
export function upsertSavedRoute(routes: SavedRoute[], route: SavedRoute): SavedRoute[] {
  const key = savedRouteKey(route);
  return [route, ...routes.filter((item) => savedRouteKey(item) !== key)];
}

/** Mỗi tuyến chỉ giữ thay đổi mới nhất: lưu rồi xóa khi đang mất mạng thì chỉ cần gửi lệnh xóa. */
export function queueChange(queue: SavedRouteChange[], change: SavedRouteChange): SavedRouteChange[] {
  return [...queue.filter((item) => item.key !== change.key), change];
}

/** Danh sách của tài khoản cộng các thay đổi chưa gửi, để kết quả tải về không ghi đè thao tác vừa làm. */
export function applyChanges(routes: SavedRoute[], queue: SavedRouteChange[]): SavedRoute[] {
  return queue.reduce(
    (list, change) =>
      change.type === 'upsert'
        ? upsertSavedRoute(list, change.route)
        : list.filter((route) => savedRouteKey(route) !== change.key),
    routes,
  );
}
