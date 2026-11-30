import type { StopPlace } from '@routetwin/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { assistantApi } from '../../../features/place-assistant/api/assistantApi';
import {
  QUICK_SEARCH_RADII_METERS,
  type QuickNeed,
} from '../../../features/place-assistant/domain/quickNeeds';
import { placeFromStop } from '../../../features/place-assistant/domain/stopPlace';
import { basicPlaceFromPoint } from '../../../features/places/domain/pointPlace';
import type { RouteApiClient } from '../../../features/routing/api/RouteApiClient';
import type { RoutePlan, TransportMode } from '../../../features/routing/types';
import type { LatLng } from '../../../shared/geo/types';
import { errorMessage } from '../../../shared/text/errorMessage';

export type QuickAssistState =
  | { status: 'searching'; need: QuickNeed }
  | {
      status: 'found';
      need: QuickNeed;
      place: StopPlace;
      /** Khoảng cách đường thẳng; chỉ hiển thị khi không tính được đường đi. */
      straightMeters: number;
      /** Tuyến thật từ vị trí hiện tại; null khi dịch vụ chỉ đường lỗi. */
      plan: RoutePlan | null;
      foundAt: number;
    }
  | { status: 'error'; need: QuickNeed; message: string };

/** Kết quả để lâu thì vị trí xuất phát đã cũ, không dẫn đường theo nó nữa. */
const RESULT_TTL_MS = 120_000;

type Options = {
  accessToken: string | null;
  vehicle: TransportMode;
  locate: () => Promise<{ point: LatLng }>;
  routeApi: RouteApiClient;
  onStartRoute: (plan: RoutePlan) => void;
  onOpenDirections: (place: ReturnType<typeof placeFromStop>) => void;
};

/**
 * Hỗ trợ nhanh một chạm: lấy GPS → tìm điểm gần nhất → tính đường → hỏi người dùng có đi ngay không.
 * Không tự đổi tuyến hay tự dẫn đường khi chưa được đồng ý.
 */
export function useQuickAssist({
  accessToken,
  vehicle,
  locate,
  routeApi,
  onStartRoute,
  onOpenDirections,
}: Options) {
  const [state, setState] = useState<QuickAssistState | null>(null);
  const request = useRef<AbortController | null>(null);

  const dismiss = useCallback(() => {
    request.current?.abort();
    request.current = null;
    setState(null);
  }, []);

  // Đăng xuất / đổi tài khoản thì bỏ lượt đang chạy; rời màn hình cũng vậy.
  useEffect(() => dismiss, [accessToken, dismiss]);

  const start = async (need: QuickNeed) => {
    if (!accessToken) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const { signal } = controller;
    setState({ status: 'searching', need });
    const fail = (message: string) => setState({ status: 'error', need, message });
    try {
      const { point } = await locate();
      if (signal.aborted) return;
      let nearest: { place: StopPlace; distanceMeters: number } | undefined;
      for (const radiusMeters of QUICK_SEARCH_RADII_METERS) {
        const data = await assistantApi.explorePlaces(
          {
            query: need.label,
            context: [],
            mode: 'nearby',
            category: need.category,
            skipIntent: true,
            center: point,
            vehicle,
            radiusMeters,
          },
          signal,
          accessToken,
        );
        if (signal.aborted) return;
        if (data.status !== 'results' || data.mode !== 'nearby') {
          fail('Không tìm được địa điểm.');
          return;
        }
        nearest = data.places[0];
        if (nearest) break;
      }
      if (!nearest) {
        fail('Không thấy điểm nào trong bán kính 5 km theo dữ liệu OpenStreetMap.');
        return;
      }
      const planned = await routeApi.createPlan(
        [basicPlaceFromPoint(point, 'gps'), placeFromStop(nearest.place)],
        vehicle,
      );
      if (signal.aborted) return;
      setState({
        status: 'found',
        need,
        place: nearest.place,
        straightMeters: nearest.distanceMeters,
        plan: 'error' in planned ? null : planned,
        foundAt: Date.now(),
      });
    } catch (cause) {
      if (!signal.aborted) fail(errorMessage(cause, 'Không tìm được địa điểm.'));
    }
  };

  /** Người dùng bấm "Đi ngay". */
  const accept = () => {
    if (state?.status !== 'found') return;
    if (Date.now() - state.foundAt > RESULT_TTL_MS) {
      void start(state.need);
      return;
    }
    dismiss();
    if (state.plan) onStartRoute(state.plan);
    else onOpenDirections(placeFromStop(state.place));
  };

  const retry = () => {
    if (state) void start(state.need);
  };

  return { state, start, accept, dismiss, retry };
}
