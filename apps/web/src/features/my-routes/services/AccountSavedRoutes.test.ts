// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { routePlan } from '../../../testing/fixtures';
import { savedRouteKey } from '../domain/savedRouteKey';
import { toSavedRoute } from '../domain/toSavedRoute';
import { useSavedRoutes } from '../hooks/useSavedRoutes';
import type { SavedRoute } from '../types';
import { LocalStorageAccountSavedRouteCache, type AccountSavedRouteState } from './AccountSavedRouteCache';
import { AccountSavedRoutes } from './AccountSavedRoutes';
import {
  savedRouteFromRow,
  savedRouteToRow,
  SavedRouteRemoteError,
  type SavedRouteRemote,
} from './SavedRouteRemote';

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
});

/** Máy chủ giả dùng chung cho nhiều "thiết bị"; `offline` giả lập mất mạng. */
class FakeServer implements SavedRouteRemote {
  readonly users = new Map<string, Map<string, SavedRoute>>();
  offline = false;
  rejectUpsert: SavedRouteRemoteError | null = null;

  private table(userId: string) {
    const table = this.users.get(userId) ?? new Map<string, SavedRoute>();
    this.users.set(userId, table);
    return table;
  }

  private check() {
    if (this.offline) throw new SavedRouteRemoteError('offline', 'unavailable');
  }

  async list(userId: string) {
    this.check();
    return [...this.table(userId).values()].sort((a, b) => (b.savedAt ?? 0) - (a.savedAt ?? 0));
  }

  async upsert(userId: string, route: SavedRoute) {
    this.check();
    if (this.rejectUpsert) throw this.rejectUpsert;
    this.table(userId).set(savedRouteKey(route), route);
  }

  async remove(userId: string, key: string) {
    this.check();
    this.table(userId).delete(key);
  }
}

/** Mỗi thiết bị có bộ nhớ riêng. */
function memoryCache() {
  let state: AccountSavedRouteState = { routes: [], queue: [] };
  return {
    read: () => state,
    write: (next: AccountSavedRouteState) => {
      state = next;
      return true;
    },
  };
}

const car = () => toSavedRoute(routePlan('car'));
const motorbike = () => toSavedRoute({ ...routePlan('bike'), vehicle: 'motorcycle' });
const device = (server: FakeServer, cache = memoryCache(), userId = 'u1') =>
  new AccountSavedRoutes(userId, cache, server);
const keys = (routes: SavedRoute[]) => routes.map(savedRouteKey);

describe('AccountSavedRoutes', () => {
  it('tuyến lưu và xóa trên máy này hiện đúng trên máy khác cùng tài khoản', async () => {
    const server = new FakeServer();
    const phone = device(server);
    const laptop = device(server);
    const route = car();
    phone.save(route);
    await phone.sync();
    await laptop.sync();
    expect(keys(laptop.snapshot().routes)).toEqual([savedRouteKey(route)]);

    laptop.remove(laptop.snapshot().routes[0]!.id);
    await laptop.sync();
    await phone.sync();
    expect(phone.snapshot()).toEqual({ routes: [], status: 'synced' });
  });

  it('tài khoản khác không thấy tuyến này', async () => {
    const server = new FakeServer();
    const mine = device(server);
    mine.save(car());
    await mine.sync();
    const other = device(server, memoryCache(), 'u2');
    await other.sync();
    expect(other.snapshot().routes).toEqual([]);
  });

  it('mất mạng: giữ thay đổi, có mạng lại thì gửi lên', async () => {
    const server = new FakeServer();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    server.offline = true;
    const cache = memoryCache();
    const phone = device(server, cache);
    phone.save(car());
    await phone.sync();
    expect(phone.snapshot().status).toBe('error');
    expect(phone.snapshot().routes).toHaveLength(1);

    server.offline = false;
    // Mở lại app: đối tượng mới, cùng bộ nhớ máy.
    const reopened = device(server, cache);
    await reopened.sync();
    expect(reopened.snapshot().status).toBe('synced');
    expect(cache.read().queue).toEqual([]);
    expect(await server.list('u1')).toHaveLength(1);
  });

  it('xóa khi mất mạng không bị bản trên máy chủ làm sống lại', async () => {
    const server = new FakeServer();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const phone = device(server);
    phone.save(car());
    await phone.sync();
    server.offline = true;
    phone.remove(phone.snapshot().routes[0]!.id);
    await phone.sync();
    server.offline = false;
    await phone.sync();
    expect(phone.snapshot().routes).toEqual([]);
    expect(await server.list('u1')).toEqual([]);
  });

  it('xóa trong lúc đang tải: kết quả tải về không khôi phục tuyến vừa xóa', async () => {
    const server = new FakeServer();
    const phone = device(server);
    phone.save(car());
    await phone.sync();
    const original = server.list.bind(server);
    let release = () => {};
    vi.spyOn(server, 'list').mockImplementationOnce(async (userId) => {
      const stale = await original(userId);
      await new Promise<void>((resolve) => (release = resolve));
      return stale;
    });
    const running = phone.sync();
    await vi.waitFor(() => expect(server.list).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve));
    phone.remove(phone.snapshot().routes[0]!.id);
    release();
    await running;
    expect(phone.snapshot().routes).toEqual([]);
    expect(await original('u1')).toEqual([]);
  });

  it('tài khoản đầy: báo limit, vẫn gửi lệnh xóa rồi gửi tiếp tuyến đang chờ', async () => {
    const server = new FakeServer();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const phone = device(server);
    phone.save(car());
    await phone.sync();
    server.rejectUpsert = new SavedRouteRemoteError('SAVED_ROUTE_LIMIT', 'limit');
    phone.save(motorbike());
    await phone.sync();
    expect(phone.snapshot().status).toBe('limit');
    expect(phone.snapshot().routes).toHaveLength(2);

    server.rejectUpsert = null;
    phone.remove(phone.snapshot().routes[1]!.id);
    await phone.sync();
    expect(phone.snapshot().status).toBe('synced');
    expect((await server.list('u1')).map((route) => route.vehicle)).toEqual(['motorcycle']);
  });

  it('adopt giữ thứ tự và để lại tuyến không mở lại được', async () => {
    const server = new FakeServer();
    const phone = device(server);
    const newer = { ...motorbike(), savedAt: undefined };
    const older = { ...car(), savedAt: undefined };
    const broken = { ...car(), id: 'broken', stops: undefined, destination: undefined };
    expect(phone.adopt([newer, older, broken])).toEqual([broken]);
    await phone.sync();
    expect(keys(phone.snapshot().routes)).toEqual(keys([newer, older]));
  });
});

describe('useSavedRoutes khi đăng nhập', () => {
  it('chuyển tuyến của khách vào tài khoản và không lộ sau khi đăng xuất', async () => {
    const server = new FakeServer();
    let stored: SavedRoute[] = [car()];
    const repository = {
      load: () => stored,
      save: (routes: SavedRoute[]) => {
        stored = routes;
        return true;
      },
    };
    const createAccount = (userId: string) =>
      new AccountSavedRoutes(userId, new LocalStorageAccountSavedRouteCache(userId), server);
    const { result, rerender } = renderHook(
      ({ userId }: { userId: string | null }) => useSavedRoutes({ userId, repository, createAccount }),
      { initialProps: { userId: null as string | null }, wrapper: StrictMode },
    );
    expect(result.current.syncStatus).toBe('local');

    rerender({ userId: 'u1' });
    await waitFor(() => expect(result.current.syncStatus).toBe('synced'));
    expect(result.current.routes).toHaveLength(1);
    expect(stored).toEqual([]);
    expect(await server.list('u1')).toHaveLength(1);

    act(() => {
      result.current.save({ ...routePlan('bike'), vehicle: 'motorcycle' });
    });
    await waitFor(async () => expect(await server.list('u1')).toHaveLength(2));

    rerender({ userId: null });
    expect(result.current.routes).toEqual([]);
    rerender({ userId: 'u2' });
    await waitFor(() => expect(result.current.syncStatus).toBe('synced'));
    expect(result.current.routes).toEqual([]);
  });
});

describe('tuyến khách khi mở nhiều tab', () => {
  const setup = (initial: SavedRoute[]) => {
    const server = new FakeServer();
    const storage = { routes: initial };
    const repository = {
      load: () => storage.routes,
      save: (routes: SavedRoute[]) => {
        storage.routes = routes;
        return true;
      },
    };
    const createAccount = (userId: string) => new AccountSavedRoutes(userId, memoryCache(), server);
    const hook = renderHook(
      ({ userId }: { userId: string | null }) => useSavedRoutes({ userId, repository, createAccount }),
      { initialProps: { userId: null as string | null } },
    );
    return { server, storage, ...hook };
  };

  it('chuyển cả tuyến tab khác vừa lưu, không xóa mất', async () => {
    const { server, storage, result, rerender } = setup([car()]);
    storage.routes = [motorbike(), ...storage.routes];
    rerender({ userId: 'u1' });
    await waitFor(() => expect(result.current.syncStatus).toBe('synced'));
    expect(await server.list('u1')).toHaveLength(2);
    expect(storage.routes).toEqual([]);
  });

  it('không đưa lại tuyến mà tab khác đã chuyển đi', async () => {
    const { server, storage, result, rerender } = setup([car()]);
    storage.routes = [];
    rerender({ userId: 'u1' });
    await waitFor(() => expect(result.current.syncStatus).toBe('synced'));
    expect(await server.list('u1')).toEqual([]);
    rerender({ userId: null });
    expect(result.current.routes).toEqual([]);
  });
});

describe('dòng saved_routes', () => {
  it('đổi qua lại không mất điểm ghé và tùy chọn', () => {
    const route = { ...car(), avoidFerry: true, objective: 'distance' as const };
    const row = savedRouteToRow('u1', route);
    const loaded = savedRouteFromRow({ ...row, id: 'row-id' })!;
    expect(savedRouteKey(loaded)).toBe(row.route_key);
    expect(loaded.stops).toEqual(route.stops);
    expect(loaded.savedAt).toBe(route.savedAt);
  });

  it('bỏ qua dòng hỏng', () => {
    const row = { ...savedRouteToRow('u1', car()), id: 'x' };
    expect(savedRouteFromRow({ ...row, waypoints: [{ name: 'A' }] })).toBeNull();
  });
});
