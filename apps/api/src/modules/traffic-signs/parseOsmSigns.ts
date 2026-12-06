import type { TrafficSignCategory } from '@routetwin/shared';

export type OsmSignElement = {
  type: string;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
};

export type OsmSign = {
  label: string;
  category: TrafficSignCategory;
  lat: number;
  lng: number;
  headingDeg?: number;
  /** Mã biển trong OSM, để đối chiếu; không phải dữ liệu của bảng `traffic_signs`. */
  osmCode: string;
  /** `true` khi nhãn là chữ mô tả (tên, chữ trên biển hoặc tên đã biết), `false` khi chỉ là "Biển báo <mã>". */
  described: boolean;
};

const categoryByPrefix: Record<string, TrafficSignCategory> = {
  P: 'prohibition',
  W: 'warning',
  R: 'mandatory',
  I: 'information',
  S: 'supplementary',
};

/** Chỉ những mã QCVN 41 đã được đối chiếu; mã khác dùng nhãn chung "Biển báo <mã>" thay vì đoán tên. */
const knownNames: Record<string, string> = {
  'P.102': 'Cấm đi ngược chiều',
  'P.123a': 'Cấm rẽ trái',
  'P.123b': 'Cấm rẽ phải',
  'P.124a': 'Cấm quay xe',
  'P.130': 'Cấm dừng xe và đỗ xe',
  'P.131a': 'Cấm đỗ xe',
  'P.127': 'Tốc độ tối đa cho phép',
};

const cardinal: Record<string, number> = {
  north: 0,
  northeast: 45,
  east: 90,
  southeast: 135,
  south: 180,
  southwest: 225,
  west: 270,
  northwest: 315,
};

const headingFrom = (direction: string | undefined): number | undefined => {
  if (!direction) return undefined;
  const value = direction.trim().toLowerCase();
  const degrees =
    value in cardinal ? cardinal[value] : /^\d+(\.\d+)?$/.test(value) ? Number(value) : undefined;
  return degrees === undefined ? undefined : ((degrees % 360) + 360) % 360;
};

const codeOf = (tags: Record<string, string>): string =>
  (tags.traffic_sign ?? tags['traffic_sign:forward'] ?? tags['traffic_sign:backward'] ?? '')
    .split(';')[0]!
    .replace(/^VN:/i, '')
    .replace(/\[.*\]$/, '')
    .trim();

/** Rút mã QCVN 41 ("P.102") từ giá trị tự do như "P.102: Wrong way"; không có thì giữ nguyên. */
const normalizeCode = (code: string): string =>
  /^([PWRIS])\.(\d+[a-z]?)\b/i.exec(code)?.slice(1).join('.') ?? code;

/** `traffic_sign=yes` chỉ đánh dấu có biển, không cho biết biển gì nên không đủ để cảnh báo. */
const isGeneric = (code: string) => ['yes', 'no', 'unknown'].includes(code.toLowerCase());

/** Chuyển một node biển báo OSM sang dạng của app; `null` nếu không có toạ độ hoặc không nhận ra biển. */
export function parseOsmSign(element: OsmSignElement): OsmSign | null {
  const lat = element.lat ?? element.center?.lat;
  const lng = element.lon ?? element.center?.lon;
  const tags = element.tags ?? {};
  const code = normalizeCode(codeOf(tags));
  const ownText = (tags.name || tags.inscription || '').trim();
  if (lat === undefined || lng === undefined || !code || (isGeneric(code) && !ownText)) return null;

  const maxspeed = Number.parseInt(tags.maxspeed ?? '', 10);
  const speedText = Number.isFinite(maxspeed) ? ` ${maxspeed} km/h` : '';
  const own = ownText;
  const prefix = /^([PWRIS])\./.exec(code)?.[1];
  let category: TrafficSignCategory = prefix ? categoryByPrefix[prefix]! : 'unknown';
  let label: string | undefined = own || undefined;

  if (!label) {
    if (code === 'maxspeed' || code === 'P.127') label = `Tốc độ tối đa${speedText || ' cho phép'}`;
    else if (code === 'stop') label = 'Dừng lại';
    else if (code === 'give_way') label = 'Nhường đường';
    else label = knownNames[code];
  }
  if (['maxspeed', 'stop', 'give_way'].includes(code)) category = 'prohibition';

  const heading = headingFrom(tags.direction ?? tags['traffic_sign:direction']);
  return {
    label: label ?? `Biển báo ${code}`,
    category,
    lat,
    lng,
    ...(heading === undefined ? {} : { headingDeg: heading }),
    osmCode: code,
    described: label !== undefined,
  };
}

/** Bỏ biển trùng nhãn và cách nhau dưới ~1 m. */
export function parseOsmSigns(elements: readonly OsmSignElement[]): OsmSign[] {
  const seen = new Map<string, OsmSign>();
  for (const element of elements) {
    const sign = parseOsmSign(element);
    if (sign) seen.set(`${sign.label}|${sign.lat.toFixed(5)}|${sign.lng.toFixed(5)}`, sign);
  }
  return [...seen.values()];
}

/** Biển nên nhập: mặc định chỉ biển có nhãn chữ mô tả, vì nhãn "Biển báo <mã>" không giúp người lái hiểu cảnh báo. */
export function selectImportableSigns(signs: readonly OsmSign[], includeUndescribed = false): OsmSign[] {
  return signs.filter((sign) => includeUndescribed || sign.described);
}
