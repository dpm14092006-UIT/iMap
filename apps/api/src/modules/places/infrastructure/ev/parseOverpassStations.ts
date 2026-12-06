import type { EvStation } from '../../application/ports/EvStationDirectory.js';

export type OverpassElement = {
  type: string;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
};

/** Đầu nối dòng điện một chiều (DC): chỉ công suất của các đầu này mới tính là "DC … kW". */
const dcSockets = /^socket:(chademo|type2_combo|ccs|tesla_supercharger|gb_dc|chaoji)(?::|$)/;

/** "150 kW", "22;50 kW", "7,2", "600 W": mặc định kW (quy ước OSM), W đổi sang kW. */
function kilowatts(value: string): number[] {
  return [...value.matchAll(/(\d+(?:[.,]\d+)?)\s*(kW|W)?/gi)]
    .map(([, number, unit]) => {
      const amount = Number(number!.replace(',', '.'));
      return unit?.toLowerCase() === 'w' ? amount / 1000 : amount;
    })
    .filter((kw) => kw > 0 && kw <= 1500)
    .map((kw) => Math.round(kw * 10) / 10);
}

function dcPowerKw(tags: Record<string, string>): number[] {
  const powers = Object.entries(tags)
    .filter(([key]) => dcSockets.test(key) && key.endsWith(':output'))
    .flatMap(([, value]) => kilowatts(value));
  return [...new Set(powers)].sort((a, b) => a - b);
}

/** Đọc kết quả Overpass cho `amenity=charging_station`. Chỉ gộp điểm trùng cả tên lẫn toạ độ. */
export function parseOverpassStations(elements: readonly OverpassElement[]): EvStation[] {
  const stations = new Map<string, EvStation>();
  for (const element of elements) {
    const lat = element.lat ?? element.center?.lat;
    const lng = element.lon ?? element.center?.lon;
    const tags = element.tags ?? {};
    // Trạm sạc xe máy/xe đạp điện không dùng cho ô tô nên bỏ qua khi chỉ ghi các loại này.
    if (lat === undefined || lng === undefined) continue;
    if (tags.motorcar === 'no' || (tags.bicycle === 'yes' && tags.motorcar !== 'yes' && !tags.car)) continue;
    const name = (tags.name || tags['name:vi'] || tags.brand || tags.operator || 'Trạm sạc xe điện').trim();
    const key = `${lat},${lng},${name}`;
    const powerKw = [...new Set([...(stations.get(key)?.powerKw ?? []), ...dcPowerKw(tags)])].sort(
      (a, b) => a - b,
    );
    stations.set(key, { name, lat, lng, powerKw });
  }
  return [...stations.values()];
}
