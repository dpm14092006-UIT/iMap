import { useCallback, useEffect, useRef, useState } from 'react';
import type { RoutePlan } from '../../routing/types';
import {
  LocalStorageSavedRouteRepository,
  type SavedRouteRepository,
} from '../services/SavedRouteRepository';
import { LocalStorageAccountSavedRouteCache } from '../services/AccountSavedRouteCache';
import { AccountSavedRoutes, type AccountSavedRoutesSnapshot } from '../services/AccountSavedRoutes';
import { SupabaseSavedRouteRemote } from '../services/SavedRouteRemote';
import { upsertSavedRoute } from '../domain/savedRouteChanges';
import { toSavedRoute, type SaveRouteOptions } from '../domain/toSavedRoute';
import type { SavedRoute, SavedRouteSyncStatus } from '../types';

export type { SaveRouteOptions } from '../domain/toSavedRoute';

const defaultRepository = new LocalStorageSavedRouteRepository();
const defaultRemote = new SupabaseSavedRouteRemote();
const createDefaultAccount = (userId: string) =>
  new AccountSavedRoutes(userId, new LocalStorageAccountSavedRouteCache(userId), defaultRemote);

type Options = {
  /** Tài khoản thật đang đăng nhập; null là khách, chỉ lưu trên trình duyệt này. */
  userId?: string | null;
  repository?: SavedRouteRepository;
  createAccount?: (userId: string) => AccountSavedRoutes;
};

/**
 * Danh sách tuyến đã lưu. Khách: lưu trên thiết bị (`SavedRouteRepository`).
 * Đã đăng nhập: đồng bộ theo tài khoản (`AccountSavedRoutes`), gồm cả tuyến đã lưu lúc còn là khách.
 */
export function useSavedRoutes({
  userId = null,
  repository = defaultRepository,
  createAccount = createDefaultAccount,
}: Options = {}) {
  const [guestRoutes, setGuestRoutes] = useState<SavedRoute[]>(() => repository.load());
  // Multiple actions can run before React renders again; each one must see the preceding write.
  const guestRef = useRef(guestRoutes);
  // Lần ghi gần nhất thất bại thì bản trong bộ nhớ mới là bản đúng.
  const guestUnsavedRef = useRef(false);
  const accountRef = useRef<AccountSavedRoutes | null>(null);
  const [accountView, setAccountView] = useState<(AccountSavedRoutesSnapshot & { userId: string }) | null>(
    null,
  );

  /** Ghi danh sách khách xuống nơi lưu rồi cập nhật giao diện; trả về false nếu không ghi được. */
  const commitGuest = useCallback(
    (next: SavedRoute[]) => {
      const persisted = repository.save(next);
      guestUnsavedRef.current = !persisted;
      guestRef.current = next;
      setGuestRoutes(next);
      return persisted;
    },
    [repository],
  );

  useEffect(() => {
    if (!userId) return;
    const account = createAccount(userId);
    accountRef.current = account;
    account.subscribe((snapshot) => setAccountView({ ...snapshot, userId }));
    // Đọc lại nơi lưu: từ lúc mở trang, tab khác có thể đã lưu thêm hoặc đã chuyển tuyến khách đi.
    const guests = guestUnsavedRef.current ? guestRef.current : repository.load();
    guestRef.current = guests;
    setGuestRoutes(guests);
    const remaining = account.adopt(guests);
    if (remaining.length !== guests.length) commitGuest(remaining);
    void account.sync();

    // Quay lại tab hoặc có mạng trở lại: lấy thay đổi từ thiết bị khác và gửi phần còn chờ.
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') void account.sync();
    };
    window.addEventListener('online', refreshWhenVisible);
    window.addEventListener('focus', refreshWhenVisible);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      window.removeEventListener('online', refreshWhenVisible);
      window.removeEventListener('focus', refreshWhenVisible);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
      account.dispose();
      accountRef.current = null;
      setAccountView(null);
    };
  }, [userId, createAccount, commitGuest, repository]);

  const currentAccount = useCallback(
    () => (accountRef.current?.userId === userId ? accountRef.current : null),
    [userId],
  );

  /** Lưu tuyến lên đầu danh sách; nếu đã lưu đúng tuyến này (xem `savedRouteKey`) thì thay bằng bản mới. */
  const save = useCallback(
    (plan: RoutePlan, options?: SaveRouteOptions): boolean => {
      const item = toSavedRoute(plan, options);
      const account = currentAccount();
      return account ? account.save(item) : commitGuest(upsertSavedRoute(guestRef.current, item));
    },
    [commitGuest, currentAccount],
  );

  const remove = useCallback(
    (id: string): boolean => {
      const account = currentAccount();
      return account ? account.remove(id) : commitGuest(guestRef.current.filter((route) => route.id !== id));
    },
    [commitGuest, currentAccount],
  );

  const refresh = useCallback(() => void currentAccount()?.sync(), [currentAccount]);

  // Không bao giờ hiện danh sách của tài khoản trước khi vừa đổi tài khoản hoặc đăng xuất.
  const view = userId && accountView?.userId === userId ? accountView : null;
  const syncStatus: SavedRouteSyncStatus = userId ? (view?.status ?? 'syncing') : 'local';
  return { routes: userId ? (view?.routes ?? []) : guestRoutes, syncStatus, save, remove, refresh };
}
