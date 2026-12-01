import type { StopCategory, StopPlace } from '@routetwin/shared';

/** Vùng tìm: một hoặc vài vòng tròn cùng bán kính (quanh một điểm, hoặc các điểm mẫu dọc tuyến). */
export type StopSearchArea = {
  centers: readonly { lat: number; lng: number }[];
  radiusMeters: number;
};

export interface StopPlaceProvider {
  search(category: StopCategory, area: StopSearchArea): Promise<StopPlace[]>;
}
