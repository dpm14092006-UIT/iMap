import type { ExplorePlacesResponse, StopCategory, StopPlace } from '@routetwin/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { MotionFix } from '../../../features/place-assistant/domain/turnAround';
import {
  findTurnAround,
  headingFromFixes,
  type TurnAround,
} from '../../../features/place-assistant/domain/turnAround';
import {
  bestByRoad,
  checkNearestByRoad,
  isComparisonComplete,
  type Candidate,
  type Checked,
} from '../../../features/place-assistant/domain/nearestByRoad';
import { sampleMotion } from '../../../features/guidance/services/sampleMotion';
import { assistantApi } from '../../../features/place-assistant/api/assistantApi';
import {
  needForCategory,
  QUICK_SEARCH_RADII_METERS,
  type AssistNeed,
  type QuickNeed,
} from '../../../features/place-assistant/domain/quickNeeds';
import { placeFromStop } from '../../../features/place-assistant/domain/stopPlace';
import { basicPlaceFromPoint } from '../../../features/places/domain/pointPlace';
import type { RouteApiClient } from '../../../features/routing/api/RouteApiClient';
import type { Place } from '../../../features/places/types';
import type { RoutePlan, TransportMode } from '../../../features/routing/types';
import type { LatLng } from '../../../shared/geo/types';
import { errorMessage } from '../../../shared/text/errorMessage';

export type QuickAssistState =
  | { status: 'searching'; need: AssistNeed; message?: string }
  | {
      status: 'found';
      need: AssistNeed;
      place: StopPlace;
      /** Khoảng cách đường thẳng; chỉ hiển thị khi không tính được đường đi. */
      straightMeters: number;
      /** Tuyến thật từ vị trí hiện tại; null khi dịch vụ chỉ đường lỗi. */
      plan: RoutePlan | null;
      /** Vị trí GPS lúc tìm, làm điểm xuất phát khi ghé rồi đi tiếp. */
      origin: Place;
      /** Cảnh báo phải quay đầu; null khi không thấy cần. */
      turnAround: TurnAround | null;
      /** Số điểm đã so quãng đường thật, và đã chắc đây là điểm gần nhất trong danh sách chưa. */
      comparedCount: number;
      comparisonComplete: boolean;
      foundAt: number;
    }
  | { status: 'error'; need: AssistNeed; message: string }
  /** AI chưa chắc người dùng cần loại nào: hỏi lại bằng vài lựa chọn. */
  | { status: 'clarify'; need: AssistNeed; question: string; suggestions: StopCategory[] };

/** Kết quả để lâu thì vị trí xuất phát đã cũ, không dẫn đường theo nó nữa. */
const RESULT_TTL_MS = 120_000;

type Options = {
  accessToken: string | null;
  vehicle: TransportMode;
  locate: () => Promise<{ point: LatLng }>;
  routeApi: RouteApiClient;
  onStartRoute: (plan: RoutePlan) => void;
  onOpenDirections: (place: ReturnType<typeof placeFromStop>) => void;
  readMotion?: (signal: AbortSignal) => Promise<MotionFix[]>;
  /** Các điểm còn lại của chuyến đang dẫn (B ở cuối); rỗng khi không có chuyến nào. */
  resumeStops?: readonly Place[];
  notify?: (message: string) => void;
};

/** API trả tối đa chừng này địa điểm cho một lượt tìm quanh vị trí. */
const API_PLACE_LIMIT = 8;

/**
 * Hỗ trợ nhanh một chạm: lấy GPS và hướng đang đi → tìm quanh đó → so quãng đường thật để chọn điểm
 * gần nhất → kiểm tra có phải quay đầu không → hỏi người dùng có đi ngay không.
 * Không tự đổi tuyến hay tự dẫn đường khi chưa được đồng ý.
 */
export function useQuickAssist({
  accessToken,
  vehicle,
  locate,
  routeApi,
  onStartRoute,
  onOpenDirections,
  readMotion = sampleMotion,
  resumeStops = [],
  notify = () => {},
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

  /** `input`: một nút có sẵn, hoặc câu người dùng gõ (Gemini hiểu thành loại địa điểm). */
  const start = async (input: QuickNeed | string) => {
    if (!accessToken) return;
    const typed = typeof input === 'string' ? input.trim() : null;
    if (typed !== null && typed.length < 2) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const { signal } = controller;
    let need: AssistNeed =
      typed === null ? (input as QuickNeed) : { label: typed, icon: 'sparkles', query: typed };
    setState({
      status: 'searching',
      need,
      ...(typed === null ? {} : { message: 'AI đang hiểu nhu cầu và tìm quanh bạn…' }),
    });
    const fail = (message: string) => setState({ status: 'error', need, message });
    try {
      const located = await locate();
      if (signal.aborted) return;
      // Vài giây theo dõi GPS để biết hướng đang đi và lấy vị trí mới nhất.
      const fixes = await readMotion(signal);
      if (signal.aborted) return;
      const latest = fixes.at(-1);
      const point = latest ? { lat: latest.lat, lng: latest.lng } : located.point;
      // Câu gõ tự do: hỏi AI một lần (kèm lượt tìm 1 km đầu), các lượt sau dùng loại đã hiểu.
      let firstPage: ExplorePlacesResponse | null = null;
      if (typed !== null) {
        firstPage = await assistantApi.explorePlaces(
          {
            query: typed,
            context: [],
            mode: 'nearby',
            center: point,
            vehicle,
            radiusMeters: QUICK_SEARCH_RADII_METERS[0],
          },
          signal,
          accessToken,
        );
        if (signal.aborted) return;
        if (firstPage.status === 'clarify') {
          setState({
            status: 'clarify',
            need,
            question: firstPage.question,
            suggestions: firstPage.suggestions,
          });
          return;
        }
        if (firstPage.status !== 'results' || firstPage.mode !== 'nearby') {
          fail('Không tìm được địa điểm.');
          return;
        }
        need = { ...needForCategory(firstPage.category), query: typed, understoodBy: firstPage.source };
      }
      const category = need.category!;
      const origin = basicPlaceFromPoint(point, 'gps');
      const checked = new Map<string, Checked<StopPlace, RoutePlan>>();
      const measure = async (place: StopPlace) => {
        const planned = await routeApi.createPlan([origin, placeFromStop(place)], vehicle);
        return 'error' in planned ? null : { route: planned, roadMeters: planned.distanceKm * 1000 };
      };
      let candidates: Candidate<StopPlace>[] = [];
      let truncated = false;
      for (const radiusMeters of QUICK_SEARCH_RADII_METERS) {
        const data =
          firstPage && radiusMeters === QUICK_SEARCH_RADII_METERS[0]
            ? firstPage
            : await assistantApi.explorePlaces(
                {
                  query: need.label,
                  context: [],
                  mode: 'nearby',
                  category,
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
        candidates = data.places;
        truncated = data.places.length >= API_PLACE_LIMIT;
        await checkNearestByRoad(candidates, checked, measure, signal);
        if (signal.aborted) return;
        // Chỉ dừng khi đường đi tốt nhất còn nằm trong bán kính đã tìm: ngoài đó có thể còn điểm gần hơn.
        const best = bestByRoad(checked);
        const failing = !best && checked.size > 0;
        if (failing || truncated || (best && best.roadMeters! <= radiusMeters)) break;
      }
      const best = bestByRoad(checked);
      const fallback = candidates[0];
      const chosen = best ?? fallback;
      if (!chosen) {
        fail('Không thấy điểm nào trong bán kính 5 km theo dữ liệu OpenStreetMap.');
        return;
      }
      const plan = best?.route ?? null;
      setState({
        status: 'found',
        need,
        place: chosen.place,
        straightMeters: chosen.distanceMeters,
        plan,
        origin,
        turnAround: plan ? findTurnAround(plan.legs[0]!, headingFromFixes(fixes)) : null,
        comparedCount: [...checked.values()].filter((item) => item.roadMeters !== null).length,
        comparisonComplete: isComparisonComplete(candidates, checked, truncated),
        foundAt: Date.now(),
      });
    } catch (cause) {
      if (!signal.aborted) fail(errorMessage(cause, 'Không tìm được địa điểm.'));
    }
  };

  /**
   * Người dùng bấm "Đi ngay". Đang có chuyến A→B thì ghé điểm này rồi đi tiếp đến các điểm còn lại,
   * không bỏ mất B. Điểm ghé không cần nằm trên tuyến cũ: có thể ở lối rẽ hay phải quay đầu.
   */
  const accept = async () => {
    if (state?.status !== 'found') return;
    if (Date.now() - state.foundAt > RESULT_TTL_MS) {
      void start(needForCategory(state.need.category!));
      return;
    }
    const found = state;
    if (!found.plan) {
      dismiss();
      onOpenDirections(placeFromStop(found.place));
      return;
    }
    if (!resumeStops.length) {
      dismiss();
      onStartRoute(found.plan);
      return;
    }
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setState({ status: 'searching', need: found.need, message: 'Đang tính tuyến ghé rồi đi tiếp…' });
    const detour = await routeApi.createPlan(
      [found.origin, placeFromStop(found.place), ...resumeStops],
      vehicle,
    );
    if (controller.signal.aborted) return;
    dismiss();
    if ('error' in detour) {
      notify('Chưa tính được tuyến đi tiếp sau khi ghé; đang dẫn đến điểm ghé trước.');
      onStartRoute(found.plan);
      return;
    }
    onStartRoute(detour);
  };

  const retry = () => {
    if (!state) return;
    const { need } = state;
    void start(need.category ? needForCategory(need.category) : (need.query ?? need.label));
  };
  /** Chọn một loại khi AI hỏi lại. */
  const pick = (category: StopCategory) => void start(needForCategory(category));

  return { state, start, accept, dismiss, retry, pick };
}
