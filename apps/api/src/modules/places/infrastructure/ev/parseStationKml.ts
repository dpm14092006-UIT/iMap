import type { EvStation } from '../../application/ports/EvStationDirectory.js';

const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

const decodeText = (value: string) =>
  value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>|&(#x?[0-9a-f]+|\w+);/gi, (match, cdata, entity: string) => {
      if (cdata !== undefined) return cdata as string;
      if (!entity.startsWith('#')) return entities[entity] ?? match;
      const hex = entity[1]?.toLowerCase() === 'x';
      return String.fromCodePoint(Number.parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10));
    })
    .trim();

const tagText = (xml: string, tag: string) => {
  const found = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`).exec(xml);
  return found ? decodeText(found[1]!) : '';
};

/** Chỉ nhận số ghi kèm "DC … kW"; tên lớp dạng khoảng ("150 - 360kW") không khớp nên không bị đoán. */
const powersIn = (text: string) => [...text.matchAll(/DC\s*(\d+)\s*kW/gi)].map((found) => Number(found[1]));

/** Tên lớp chỉ có đúng một mức ("Trạm sạc 120kW") thì dùng làm phương án dự phòng. */
const singleLayerPower = (layer: string) => {
  const numbers = layer.match(/\d+/g) ?? [];
  return numbers.length === 1 && /kW/i.test(layer) ? [Number(numbers[0])] : [];
};

/** Đọc KML xuất từ Google My Maps. Chỉ gộp điểm trùng cả tên lẫn toạ độ. */
export function parseStationKml(kml: string): EvStation[] {
  const stations = new Map<string, EvStation>();
  const folders = kml.match(/<Folder>[\s\S]*?<\/Folder>/g) ?? [kml];
  for (const folder of folders) {
    const layer = tagText(folder.split('<Placemark')[0]!, 'name');
    for (const [placemark] of folder.matchAll(/<Placemark[\s>][\s\S]*?<\/Placemark>/g)) {
      const name = tagText(placemark, 'name');
      const [lng, lat] = tagText(placemark, 'coordinates').split(',').map(Number);
      if (!name || !Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      const own = powersIn(decodeText(placemark));
      const powers = own.length > 0 ? own : singleLayerPower(layer);
      const key = `${lat},${lng},${name}`;
      const existing = stations.get(key);
      const powerKw = [...new Set([...(existing?.powerKw ?? []), ...powers])].sort((a, b) => a - b);
      stations.set(key, { name, lat: lat!, lng: lng!, powerKw });
    }
  }
  return [...stations.values()];
}
