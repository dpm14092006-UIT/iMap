/**
 * Xuất biển báo giao thông Việt Nam từ OpenStreetMap ra file XEM TRƯỚC, chưa ghi vào Supabase.
 *   npm run signs:export:osm
 * Kết quả: apps/api/data/traffic-signs/osm-signs.preview.json (© OpenStreetMap contributors, ODbL).
 * Nhập vào bảng `traffic_signs` là bước riêng, chỉ làm sau khi đã xem file và đồng ý.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import {
  parseOsmSigns,
  type OsmSignElement,
} from '../../apps/api/src/modules/traffic-signs/parseOsmSigns.js';

const endpoints = process.env.OVERPASS_URL
  ? [process.env.OVERPASS_URL]
  : ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
const query = `[out:json][timeout:180];
area["ISO3166-1"="VN"][admin_level=2]->.vn;
(node["traffic_sign"](area.vn);node["highway"="traffic_sign"](area.vn););
out tags center;`;
const outputPath = resolve(import.meta.dirname, '../../apps/api/data/traffic-signs/osm-signs.preview.json');

async function fetchElements(): Promise<OsmSignElement[]> {
  for (let attempt = 0; attempt < 4; attempt++) {
    for (const endpoint of endpoints) {
      try {
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'iMap-signs-export' },
          body: new URLSearchParams({ data: query }),
          signal: AbortSignal.timeout(200_000),
        });
        if (response.ok) return ((await response.json()) as { elements: OsmSignElement[] }).elements;
        console.error(`${endpoint}: ${response.status}`);
      } catch (error) {
        console.error(`${endpoint}: ${(error as Error).message}`);
      }
    }
    await new Promise((done) => setTimeout(done, 30_000 * (attempt + 1)));
  }
  throw new Error('Overpass đang quá tải. Thử lại sau.');
}

const signs = parseOsmSigns(await fetchElements());
if (signs.length === 0) {
  console.error('Không có biển báo nào.');
  process.exit(1);
}
const described = signs.filter((sign) => sign.described).length;

await mkdir(dirname(outputPath), { recursive: true });
await writeFile(
  outputPath,
  `${JSON.stringify({ source: 'osm', license: 'ODbL', exportedAt: new Date().toISOString(), signs }, null, 1)}\n`,
);
console.log(`Đã ghi ${signs.length} biển (${described} biển có nhãn chữ mô tả) vào ${outputPath}`);
