import { useCallback, useState } from 'react';
import type { LatLng } from '../../../shared/geo/types';

type LocationFix = { point: LatLng; accuracyMeters: number };

/** Đổi mã lỗi Geolocation của trình duyệt sang thông báo tiếng Việt. */
function geolocationErrorMessage(error: GeolocationPositionError): string {
  if (error.code === error.PERMISSION_DENIED)
    return 'Không lấy được vị trí. Hãy cấp quyền định vị cho trình duyệt.';
  if (error.code === error.TIMEOUT) return 'Định vị quá lâu. Hãy thử lại ở nơi thoáng hơn.';
  return 'Không xác định được vị trí hiện tại.';
}

/**
 * Lấy vị trí GPS hiện tại của thiết bị.
 * `locate()` trả Promise để nơi gọi có thể dùng vị trí ngay (vd. đặt làm điểm xuất phát).
 */
export function useCurrentLocation() {
  const [location, setLocation] = useState<LatLng | null>(null);

  const locate = useCallback(
    () =>
      new Promise<LocationFix>((resolve, reject) => {
        if (!navigator.geolocation) {
          reject(new Error('Thiết bị này không hỗ trợ định vị.'));
          return;
        }
        const read = (options: PositionOptions, onError: PositionErrorCallback) =>
          navigator.geolocation.getCurrentPosition(
            (position) => {
              const point = { lat: position.coords.latitude, lng: position.coords.longitude };
              setLocation(point);
              resolve({ point, accuracyMeters: Math.round(position.coords.accuracy) });
            },
            onError,
            options,
          );
        const fail = (error: GeolocationPositionError) => reject(new Error(geolocationErrorMessage(error)));
        // Máy không có chip GPS (laptop) hoặc đang trong nhà thường không kịp lấy vị trí chính xác cao:
        // thử lại bằng định vị Wi-Fi/mạng trước khi báo lỗi.
        read({ enableHighAccuracy: true, maximumAge: 10_000, timeout: 9000 }, (error) => {
          if (error.code === error.PERMISSION_DENIED) fail(error);
          else read({ enableHighAccuracy: false, maximumAge: 30_000, timeout: 10_000 }, fail);
        });
      }),
    [],
  );

  return { location, locate };
}
