import type { TrafficSignDto } from '@routetwin/shared';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '../../../shared/i18n/I18nProvider';
import { spokenDistance } from '../../guidance/domain/navigationAnnouncement';
import { RoutePath } from '../../guidance/domain/RoutePath';
import { NavigationSpeaker } from '../../guidance/services/NavigationSpeaker';
import type { NavigationStatus } from '../../guidance/types';
import { playAlertFeedback, showLocalSystemNotification } from '../../notifications/services/alertFeedback';
import type { RoutePlan } from '../../routing/types';
import { trafficSignsApi } from '../api/trafficSignsApi';
import { nextSignAhead, signsOnRoute, speedLimitAt } from '../domain/SignAheadDetector';

/** Đang dẫn đường thì hỏi lại định kỳ để nhận biển người khác vừa thêm. */
const REFRESH_MS = 3 * 60_000;
/** Tải lỗi thì thử lại sớm hơn. */
const RETRY_MS = 30_000;
const BANNER_MS = 10_000;

export type SignAlert = { sign: TrafficSignDto; distanceAheadMeters: number };

type Options = {
  /** Token của thành viên đã đăng nhập; `null` (khách) thì không tải và không báo biển nào. */
  accessToken: string | null;
  /** Tuyến đang dẫn, hoặc tuyến đang xem. */
  route: RoutePlan | null;
  status: NavigationStatus;
  progressRatio: number;
  soundEnabled: () => boolean;
  /** Đang có cảnh báo sự cố: chờ nó đóng rồi mới báo biển, không chen ngang. */
  paused: boolean;
};

/**
 * Tính năng thành viên: tải biển báo dọc tuyến và báo trước từng biển khi đang dẫn đường
 * (mỗi biển một lần mỗi chuyến).
 */
export function useSignAlerts(options: Options) {
  const { route, status, progressRatio, paused } = options;
  const { language, t } = useI18n();
  const [speaker] = useState(() => new NavigationSpeaker());
  const [loaded, setLoaded] = useState<{ routeId: string; signs: TrafficSignDto[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [generation, setGeneration] = useState(0);
  const [alert, setAlert] = useState<SignAlert | null>(null);
  const announced = useRef(new Set<string>());
  const latest = useRef(options);
  latest.current = options;

  // Chỉ phụ thuộc việc có đăng nhập hay không, để token tự làm mới không làm tải lại.
  const isMember = Boolean(options.accessToken);
  const routeId = isMember ? (route?.id ?? null) : null;
  const path = useMemo(() => (route ? new RoutePath(route.legs) : null), [route]);
  const refresh = useCallback(() => setGeneration((value) => value + 1), []);

  useEffect(() => {
    const current = latest.current.route;
    if (!routeId || !current) {
      // Đăng xuất thì bỏ luôn dữ liệu đã tải.
      setLoaded(null);
      setFailed(false);
      return;
    }
    const controller = new AbortController();
    let timer: number | undefined;
    const load = async () => {
      let delay = REFRESH_MS;
      try {
        const accessToken = latest.current.accessToken;
        if (!accessToken) return;
        const signs = await trafficSignsApi.alongRoute(
          current.legs.flatMap((leg) => leg.points),
          accessToken,
          controller.signal,
        );
        if (controller.signal.aborted) return;
        setLoaded({ routeId, signs });
        setFailed(false);
      } catch {
        if (controller.signal.aborted) return;
        setFailed(true);
        delay = RETRY_MS;
      }
      timer = window.setTimeout(() => void load(), delay);
    };
    void load();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [routeId, generation]);

  const onRoute = useMemo(
    () => (path && loaded?.routeId === routeId ? signsOnRoute(path, loaded.signs) : []),
    [path, loaded, routeId],
  );

  useEffect(() => {
    setAlert(null);
  }, [routeId]);
  // Kết thúc chuyến thì lần đi sau được báo lại.
  useEffect(() => {
    if (status === 'idle') {
      announced.current.clear();
      setAlert(null);
    }
  }, [status]);

  useEffect(() => {
    if (status !== 'navigating' || !path || paused || alert) return;
    const ahead = nextSignAhead(onRoute, progressRatio * path.totalMeters, announced.current);
    if (!ahead) return;
    announced.current.add(ahead.sign.id);
    setAlert({ sign: ahead.sign, distanceAheadMeters: ahead.distanceAheadMeters });
    const audible = latest.current.soundEnabled();
    playAlertFeedback(audible);
    const body = t('Đoạn đường phía trước có biển báo “{sign}”.', { sign: ahead.sign.label });
    if (document.visibilityState !== 'visible')
      void showLocalSystemNotification(t('Biển báo trên tuyến'), body, `sign-${ahead.sign.id}`);
  }, [status, path, paused, alert, onRoute, progressRatio, t]);

  const alertId = alert?.sign.id;
  const alertRef = useRef(alert);
  alertRef.current = alert;
  useEffect(() => {
    if (!alertId) return;
    // Đọc sau tiếng chuông, rồi tự đóng banner.
    const speak = window.setTimeout(() => {
      const current = alertRef.current;
      if (!current || !latest.current.soundEnabled()) return;
      speaker.speak(
        t('Phía trước {distance} có biển báo: {sign}.', {
          distance: spokenDistance(current.distanceAheadMeters, language),
          sign: current.sign.label,
        }),
        language,
      );
    }, 850);
    const hide = window.setTimeout(() => setAlert(null), BANNER_MS);
    return () => {
      window.clearTimeout(speak);
      window.clearTimeout(hide);
    };
  }, [alertId, language, speaker, t]);

  return {
    alert: paused ? null : alert,
    dismiss: useCallback(() => setAlert(null), []),
    onRoute,
    speedLimitKph:
      status === 'navigating' && path ? speedLimitAt(onRoute, progressRatio * path.totalMeters) : null,
    loading: Boolean(routeId) && loaded?.routeId !== routeId && !failed,
    failed,
    refresh,
  };
}
