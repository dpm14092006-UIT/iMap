import type { RouteObjective, RoutePlan, TransportMode } from '../routing/types';
import type { Place } from '../places/types';

export type SavedRoute = {
  id: string;
  kind: 'route' | 'multi';
  title: string;
  origin: Place;
  destination?: Place;
  stops?: Place[];
  vehicle: TransportMode;
  /** Tiêu chí (nhanh nhất / ngắn nhất) để tính lại đúng như lúc lưu. */
  objective?: RouteObjective;
  /** Có bật "tránh phà" lúc lưu không (chỉ tuyến chỉ đường). */
  avoidFerry?: boolean;
  /**
   * Chỉ có ở dữ liệu cũ: trước đây lưu cả tuyến (kèm hình học) nên localStorage nhanh đầy.
   * Giờ không lưu nữa vì khi mở lại luôn tính lại tuyến; khi đọc chỉ lấy `objective` rồi bỏ đi.
   */
  plan?: RoutePlan;
  /** Thời điểm lưu (ms), dùng để xếp thứ tự giữa các thiết bị. */
  savedAt?: number;
  originId: string;
  originName: string;
  destinationId: string;
  destinationName: string;
};

/** `local`: chưa đăng nhập, chỉ lưu trên trình duyệt; còn lại là trạng thái đồng bộ với tài khoản. */
export type SavedRouteSyncStatus = 'local' | 'syncing' | 'synced' | 'error' | 'limit';
