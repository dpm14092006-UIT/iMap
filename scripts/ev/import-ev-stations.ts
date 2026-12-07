/**
 * Nhập trạm sạc từ file KML xuất bởi Google My Maps vào apps/api/data/ev/stations.json.
 *   npm run ev:import -- <đường-dẫn.kml>
 * File KML do người có quyền xuất bản đồ cung cấp. Chạy lại khi bản đồ gốc thay đổi.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { parseStationKml } from '../../apps/api/src/modules/places/infrastructure/ev/parseStationKml.js';

const sourceUrl = 'https://www.google.com/maps/d/viewer?mid=1BXlfFotk3L2rxJybz_QDggi4yYpMy50';
const outputPath = resolve(import.meta.dirname, '../../apps/api/data/ev/stations.json');

const inputPath = process.argv[2];
if (!inputPath) {
  console.error('Cách dùng: npm run ev:import -- <đường-dẫn.kml>');
  process.exit(1);
}

const stations = parseStationKml(await readFile(resolve(inputPath), 'utf8'));
if (stations.length === 0) {
  console.error('Không đọc được trạm nào. Hãy xuất bản đồ dạng KML (không phải KMZ).');
  process.exit(1);
}

await mkdir(dirname(outputPath), { recursive: true });
const importedAt = new Date().toISOString();
await writeFile(
  outputPath,
  `${JSON.stringify({ source: 'vinfast-map', sourceUrl, importedAt, stations })}\n`,
);
const withoutPower = stations.filter((station) => station.powerKw.length === 0).length;
console.log(`Đã ghi ${stations.length} trạm (${withoutPower} trạm không rõ công suất) vào ${outputPath}`);
