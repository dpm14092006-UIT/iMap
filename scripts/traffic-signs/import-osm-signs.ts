/**
 * Nhập biển báo từ file xem trước (`npm run signs:export:osm`) vào bảng `traffic_signs` qua RPC
 * `import_traffic_signs` (migration 0013, phải áp dụng trước).
 *
 *   npm run signs:import:osm                      chạy thử: chỉ in những gì sẽ nhập, không ghi gì
 *   npm run signs:import:osm -- --apply           ghi vào Supabase
 *   npm run signs:import:osm -- --include-undescribed   cả biển chỉ có nhãn "Biển báo <mã>"
 *
 * Cần SUPABASE_URL và SUPABASE_SECRET_KEY (hoặc SUPABASE_SERVICE_ROLE_KEY) trong apps/api/.env hoặc môi
 * trường. Khóa này bỏ qua RLS: chỉ chạy trên máy bạn, không đưa vào web. Chạy lại an toàn: biển trùng
 * (cùng tên, cùng chiều, trong 25 m) bị bỏ qua.
 */
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { trafficSignInputSchema } from '@routetwin/shared';
import {
  selectImportableSigns,
  type OsmSign,
} from '../../apps/api/src/modules/traffic-signs/parseOsmSigns.js';

const root = resolve(import.meta.dirname, '../..');
const previewPath = resolve(root, 'apps/api/data/traffic-signs/osm-signs.preview.json');
const envPath = resolve(root, 'apps/api/.env');
if (existsSync(envPath)) process.loadEnvFile(envPath);

const apply = process.argv.includes('--apply');
const includeUndescribed = process.argv.includes('--include-undescribed');
const batchSize = 200;

let signs: OsmSign[];
try {
  signs = (JSON.parse(await readFile(previewPath, 'utf8')) as { signs: OsmSign[] }).signs;
} catch {
  console.error('Chưa có file xem trước. Chạy "npm run signs:export:osm" trước.');
  process.exit(1);
}

const candidates = selectImportableSigns(signs, includeUndescribed).map(
  ({ label, category, lat, lng, headingDeg }) => ({
    label,
    category,
    lat,
    lng,
    ...(headingDeg === undefined ? {} : { headingDeg }),
  }),
);
const valid = candidates.filter((sign) => trafficSignInputSchema.safeParse(sign).success);

const byCategory = new Map<string, number>();
for (const sign of valid) byCategory.set(sign.category, (byCategory.get(sign.category) ?? 0) + 1);
console.log(
  `Trong file: ${signs.length} biển; chọn nhập: ${valid.length} (bỏ ${signs.length - valid.length}).`,
);
console.log(`Theo nhóm: ${[...byCategory].map(([name, count]) => `${name} ${count}`).join(', ')}`);
console.log(
  'Mẫu:',
  valid
    .slice(0, 5)
    .map((sign) => `${sign.label} (${sign.lat}, ${sign.lng})`)
    .join(' | '),
);

if (!apply) {
  console.log('\nChạy thử, chưa ghi gì. Thêm --apply để nhập vào Supabase.');
  process.exit(0);
}

const url = process.env.SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !secret) {
  console.error('Thiếu SUPABASE_URL hoặc SUPABASE_SECRET_KEY trong apps/api/.env.');
  process.exit(1);
}
const supabase = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });

let inserted = 0;
let skipped = 0;
for (let start = 0; start < valid.length; start += batchSize) {
  const { data, error } = await supabase
    .rpc('import_traffic_signs', { p_signs: valid.slice(start, start + batchSize) })
    .single<{ inserted: number; skipped: number }>();
  if (error) {
    console.error(`Lỗi ở lô bắt đầu từ ${start}: ${error.message}. Đã nhập ${inserted} biển trước đó.`);
    process.exit(1);
  }
  inserted += data.inserted;
  skipped += data.skipped;
}
console.log(`\nXong: nhập ${inserted} biển, bỏ qua ${skipped} biển trùng hoặc không hợp lệ.`);
