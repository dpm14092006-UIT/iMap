/**
 * Nhập trạm sạc ô tô điện của Việt Nam từ OpenStreetMap (Overpass API) vào apps/api/data/ev/stations.json.
 *   npm run ev:import:osm
 * Dữ liệu © OpenStreetMap contributors (ODbL). Ghi đè file do `ev:import` (KML) tạo; chạy lại để cập nhật.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import {
  parseOverpassStations,
  type OverpassElement,
} from '../../apps/api/src/modules/places/infrastructure/ev/parseOverpassStations.js';

const endpoint = process.env.OVERPASS_URL ?? 'https://overpass-api.de/api/interpreter';
const query = `[out:json][timeout:180];
area["ISO3166-1"="VN"][admin_level=2]->.vn;
nwr["amenity"="charging_station"](area.vn);
out center tags;`;
const outputPath = resolve(import.meta.dirname, '../../apps/api/data/ev/stations.json');

const response = await fetch(endpoint, {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'iMap-ev-import' },
  body: new URLSearchParams({ data: query }),
  signal: AbortSignal.timeout(200_000),
});
if (!response.ok) {
  console.error(`Overpass trả về ${response.status}. Thử lại sau hoặc đặt OVERPASS_URL sang máy chủ khác.`);
  process.exit(1);
}
const { elements } = (await response.json()) as { elements: OverpassElement[] };
const stations = parseOverpassStations(elements);
if (stations.length === 0) {
  console.error('Overpass không trả về trạm nào.');
  process.exit(1);
}

await mkdir(dirname(outputPath), { recursive: true });
const importedAt = new Date().toISOString();
await writeFile(
  outputPath,
  `${JSON.stringify({ source: 'osm', sourceUrl: 'https://www.openstreetmap.org/copyright', importedAt, stations })}\n`,
);
const withPower = stations.filter((station) => station.powerKw.length > 0).length;
console.log(`Đã ghi ${stations.length} trạm (${withPower} trạm có công suất DC) vào ${outputPath}`);
