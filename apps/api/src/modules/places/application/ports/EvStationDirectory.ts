export type EvStation = {
  name: string;
  lat: number;
  lng: number;
  /** Công suất DC (kW), tăng dần; rỗng nếu nguồn không ghi. */
  powerKw: number[];
};

export const evStationSources = ['vinfast-map', 'osm'] as const;
export type EvStationSource = (typeof evStationSources)[number];

export type EvStationList = { source: EvStationSource; stations: readonly EvStation[] };

/** Danh sách trạm sạc nhập sẵn. `null` nghĩa là chưa có dữ liệu, nơi gọi dùng nhà cung cấp tìm kiếm. */
export interface EvStationDirectory {
  list(): Promise<EvStationList | null>;
}
