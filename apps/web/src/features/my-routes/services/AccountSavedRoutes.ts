import { applyChanges, queueChange, type SavedRouteChange } from '../domain/savedRouteChanges';
import { savedRouteKey } from '../domain/savedRouteKey';
import { savedRouteStops } from '../domain/savedRouteQuery';
import type { SavedRoute, SavedRouteSyncStatus } from '../types';
import type { AccountSavedRouteCache } from './AccountSavedRouteCache';
import { SavedRouteRemoteError, type SavedRouteRemote } from './SavedRouteRemote';

export type AccountSyncStatus = Exclude<SavedRouteSyncStatus, 'local'>;
export type AccountSavedRoutesSnapshot = { routes: SavedRoute[]; status: AccountSyncStatus };

let changeCounter = 0;
const newChangeId = () => `${Date.now()}-${++changeCounter}-${Math.random().toString(36).slice(2, 8)}`;

const upsertChange = (route: SavedRoute): SavedRouteChange => ({
  changeId: newChangeId(),
  type: 'upsert',
  key: savedRouteKey(route),
  route,
});

/**
 * Tuyến đã lưu của một tài khoản: ghi vào máy trước, rồi gửi hàng đợi lên máy chủ và tải danh sách mới nhất.
 * Gửi thất bại thì thay đổi nằm lại trong hàng đợi cho lần đồng bộ sau.
 */
export class AccountSavedRoutes {
  private status: AccountSyncStatus = 'syncing';
  private running: Promise<void> | null = null;
  private again = false;
  private disposed = false;
  private listener: ((snapshot: AccountSavedRoutesSnapshot) => void) | null = null;

  constructor(
    readonly userId: string,
    private readonly cache: AccountSavedRouteCache,
    private readonly remote: SavedRouteRemote,
  ) {}

  snapshot(): AccountSavedRoutesSnapshot {
    return { routes: this.cache.read().routes, status: this.status };
  }

  subscribe(listener: (snapshot: AccountSavedRoutesSnapshot) => void): void {
    this.listener = listener;
    this.emit();
  }

  /** Ngừng nhận kết quả (đăng xuất, đổi tài khoản). Hàng đợi vẫn nằm trên máy cho lần đăng nhập sau. */
  dispose(): void {
    this.disposed = true;
    this.listener = null;
  }

  save(route: SavedRoute): boolean {
    return this.change([upsertChange(route)]);
  }

  remove(id: string): boolean {
    const route = this.cache.read().routes.find((item) => item.id === id);
    if (!route) return true;
    return this.change([{ changeId: newChangeId(), type: 'delete', key: savedRouteKey(route) }]);
  }

  /**
   * Nhận các tuyến lưu lúc chưa đăng nhập. Trả về những tuyến vẫn phải để lại ở kho của máy: tuyến không đủ
   * điểm để mở lại, hoặc tất cả nếu không ghi bền được (tránh mất dữ liệu).
   */
  adopt(guestRoutes: SavedRoute[]): SavedRoute[] {
    const usable = guestRoutes.filter((route) => savedRouteStops(route).length >= 2);
    if (!usable.length) return guestRoutes;
    const existing = new Set(this.cache.read().routes.map(savedRouteKey));
    // Danh sách xếp mới nhất trước: thêm từ cũ tới mới để giữ nguyên thứ tự.
    const changes = [...usable]
      .reverse()
      .filter((route) => !existing.has(savedRouteKey(route)))
      .map((route, index) =>
        upsertChange({ ...route, savedAt: route.savedAt ?? Date.now() - usable.length + index }),
      );
    if (!this.change(changes)) return guestRoutes;
    return guestRoutes.filter((route) => !usable.includes(route));
  }

  /** Chạy một lượt đồng bộ; gọi khi đang chạy thì chạy thêm một lượt ngay sau đó. */
  sync(): Promise<void> {
    if (this.running) {
      this.again = true;
      return this.running;
    }
    this.running = this.runSync().finally(() => {
      this.running = null;
    });
    return this.running;
  }

  private change(changes: SavedRouteChange[]): boolean {
    const state = this.cache.read();
    const persisted = this.cache.write({
      routes: applyChanges(state.routes, changes),
      queue: changes.reduce(queueChange, state.queue),
    });
    this.emit();
    void this.sync();
    return persisted;
  }

  private async runSync(): Promise<void> {
    do {
      this.again = false;
      this.setStatus('syncing');
      let outcome: AccountSyncStatus;
      try {
        outcome = await this.flush();
        const remoteRoutes = await this.remote.list(this.userId);
        if (this.disposed) return;
        const { queue } = this.cache.read();
        this.cache.write({ routes: applyChanges(remoteRoutes, queue), queue });
      } catch (error) {
        outcome = 'error';
        console.warn('[saved-routes]', error);
      }
      if (this.disposed) return;
      this.setStatus(outcome);
    } while (this.again);
  }

  private async flush(): Promise<AccountSyncStatus> {
    let outcome: AccountSyncStatus = 'synced';
    // Xóa trước để giải phóng chỗ khi tài khoản đang đầy. Mỗi tuyến chỉ có một thay đổi nên đổi thứ tự được.
    const pending = [...this.cache.read().queue].sort(
      (a, b) => Number(a.type === 'upsert') - Number(b.type === 'upsert'),
    );
    for (const change of pending) {
      if (this.disposed) break;
      // Người dùng đã đổi ý trong lúc chờ: thay đổi mới hơn sẽ được gửi ở lượt sau.
      if (!this.cache.read().queue.some((item) => item.changeId === change.changeId)) continue;
      try {
        if (change.type === 'upsert') await this.remote.upsert(this.userId, change.route);
        else await this.remote.remove(this.userId, change.key);
      } catch (error) {
        // Máy chủ chỉ từ chối bản ghi này thì vẫn gửi tiếp các bản khác; mất kết nối thì dừng cả lượt.
        if (!(error instanceof SavedRouteRemoteError) || error.reason === 'unavailable') throw error;
        outcome = error.reason === 'limit' ? 'limit' : 'error';
        console.warn('[saved-routes]', error);
        continue;
      }
      const state = this.cache.read();
      this.cache.write({ ...state, queue: state.queue.filter((item) => item.changeId !== change.changeId) });
    }
    return outcome;
  }

  private setStatus(status: AccountSyncStatus): void {
    this.status = status;
    this.emit();
  }

  private emit(): void {
    this.listener?.(this.snapshot());
  }
}
