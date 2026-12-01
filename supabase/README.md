# Supabase – owner N2

Liên kết project bằng Supabase CLI để giữ migration history đồng bộ:

```sh
supabase login
supabase link --project-ref <project-ref>
supabase db push --linked
```

Lệnh cuối áp dụng lần lượt `migrations/0001_initial.sql` đến migration mới nhất. Migration thứ hai thiết lập Auth/RLS, RPC PostGIS, báo cáo cộng đồng và private Storage bucket; migration thứ ba gỡ metadata/quota AI cũ và gắn ảnh minh chứng vào traffic reports; migration thứ tư tổng hợp các xác nhận gần đây mà vẫn giữ từng báo cáo gốc; migration thứ năm thêm quota dùng chung giữa các API instances; migration thứ sáu thêm phạm vi báo cáo theo ô tô/xe máy và phát phạm vi này qua Realtime. Có thể chạy SQL thủ công theo đúng thứ tự trong Dashboard, nhưng cần đánh dấu migration đã áp dụng trước khi quay lại dùng CLI.

Sau đó bật `pg_cron` trong Dashboard và chạy `ops/traffic-expiry-cron.sql` một lần. `GET /api/traffic-reports` vẫn ẩn ngay các báo cáo quá hạn nếu Cron chưa bật; Cron cập nhật trạng thái DB và phát Realtime event đúng lúc.

Không dùng secret key trong web. API nhận publishable key cùng access token của người dùng; Storage upload dùng phiên đăng nhập ở web và được giới hạn bằng RLS.


## Sửa lỗi RPC migration 0002–0004 (08/11/2026)

Đã sửa lỗi PostgreSQL `42P13: cannot change return type of existing function` khi hàm RPC đã tồn tại với cột trả về khác.

- Tạo lại các RPC có kiểu trả về thay đổi bằng `DROP FUNCTION IF EXISTS` theo đúng chữ ký, không dùng `CASCADE`; cấp lại quyền gọi hàm sau khi tạo.
- Xử lý cả hai chữ ký 7/8 tham số của `create_traffic_report` để tránh trùng overload khi chạy lại.
- Mỗi file có transaction và thông báo PostgREST tải lại schema sau commit.

Sau khi có schema từ `0001`, chạy **toàn bộ từng file theo thứ tự `0002 → 0003 → 0004`**. Khi phát lại chuỗi migration, cần kết thúc ở `0004` để giữ cấu trúc RPC mới nhất. Nếu SQL Editor còn query cũ, mở query mới và copy lại nội dung file đã sửa.

`repairs/0002_rpc_return_type_v2.sql` là bản sao thủ công của `0002`, có dòng nhận diện `FIXED-0002-RPC-RETURN-TYPE-v2`; dùng thay cho `0002`, không phải migration bổ sung.

Migration `0005` giới hạn Gemini traffic-image analysis ở 10 lượt/tài khoản/giờ và tìm điểm dừng/voice ở 5 lượt/tài khoản/phút cho từng tính năng. API chỉ gọi quota ảnh khi Gemini được bật; các hạn mức được tăng atomically trong Postgres để mọi instance dùng chung. Job `expire_stale_traffic_reports()` dọn bucket quota cũ hơn 48 giờ.

## Trạng thái áp dụng

| Migration | Đã chạy trên Supabase thật | Ghi chú |
| --- | --- | --- |
| `0005_backend_hardening.sql` | Có (11/11/2026, do chủ dự án chạy) | Bắt buộc cho API: nếu thiếu, `consume_user_feature_quota` không tồn tại và tìm điểm dừng/voice trả 503 `FEATURE_QUOTA_UNAVAILABLE`. |

Dự án Supabase mới phải chạy đủ `0001 → 0005` theo thứ tự. Migration `0005` xóa rồi tạo lại `create_traffic_report`, nên nên chạy lúc ít người dùng.

Migration `0006_vehicle_specific_traffic_routes.sql` bổ sung `vehicle_scope` mặc định `both` để giữ các báo cáo cũ tương thích. Cần áp dụng migration này trước khi triển khai API mới; nếu chưa chạy, RPC tạo báo cáo chưa nhận tham số `p_vehicle_scope`.

Lưu ý: `0003` giữ hành vi có sẵn là xóa bảng metadata/quota AI cũ; không xóa file ảnh trong Storage.

Đã kiểm tra bằng PostgreSQL nhúng (PGlite): chạy mới, chạy lặp từng file, phát lại cả chuỗi trên schema cuối, bảo toàn bản ghi giao thông mẫu, chữ ký RPC và quyền gọi, rollback khi lỗi. Auth/Storage/Realtime/PostGIS được mô phỏng trong kiểm tra này; đây không phải kiểm thử end-to-end trên Supabase thật.

## Migration 0007: lịch sử điểm đi/đến và Web Push cảnh báo trên tuyến

`0007_recent_places_and_route_push.sql` làm 3 việc:

- Sửa số người gửi báo cáo: báo cáo không còn `user_id` vẫn được tính là một người riêng, nên không còn hiện "từ 0 người".
- Thêm bảng `recent_places` và RPC `record_recent_place`. Mỗi tài khoản giữ 10 điểm đi và 10 điểm đến gần nhất, RLS chỉ cho đọc/xóa dữ liệu của chính mình.
- Thêm `push_subscriptions`, `route_watches` (tuyến đang đi, hết hạn sau 20 phút nếu không được làm mới) và các RPC `save_push_subscription` / `upsert_route_watch`. Hai RPC `find_route_watchers` và `delete_push_subscription` chỉ cấp cho `service_role`.

Muốn API gửi Web Push thì đặt trong `apps/api/.env`:

- `SUPABASE_SECRET_KEY`: khóa bí mật, chỉ đặt ở API, không bao giờ đặt ở web.
- `WEB_PUSH_PUBLIC_KEY` / `WEB_PUSH_PRIVATE_KEY`: tạo bằng `npx web-push generate-vapid-keys`.
- `WEB_PUSH_SUBJECT`: dạng `mailto:` hoặc `https://`.

Thiếu các biến này thì app vẫn cảnh báo khi đang mở (Realtime + banner + âm thanh), chỉ không có thông báo đẩy lúc tắt màn hình. Trên iPhone, Web Push chỉ hoạt động khi web đã được "Thêm vào Màn hình chính" (iOS 16.4+).

## Migration 0010: đồng bộ tuyến đã lưu theo tài khoản

`0010_saved_routes_sync.sql` thêm cột đồng bộ vào `saved_routes`, khóa duy nhất `(user_id, route_key)` và giới hạn 100 tuyến mỗi tài khoản. Cần chạy **trước khi** triển khai web mới. Nếu chưa chạy, web giữ tuyến trên máy, báo "Chưa đồng bộ được" và gửi lại sau.

Đã kiểm tra bằng PostgreSQL cục bộ (mô phỏng `auth`): chạy hai lần, upsert, ràng buộc, giới hạn 100 và RLS giữa hai tài khoản. Chưa chạy trên Supabase thật.

## Migration 0011: phiếu mức độ của cộng đồng

`0011_community_severity_votes.sql` tạo lại `get_traffic_reports_bbox` (dựa trên bản ở `0007`), thêm ba cột đếm phiếu Nhẹ/Vừa/Nặng. Chạy toàn bộ file trong SQL Editor. Chưa chạy thì web giữ mức do từng người gửi chọn.

## Migration 0012: biển báo giao thông do người dùng đóng góp

`0012_traffic_signs.sql` thêm bảng `traffic_signs` và ba RPC lưu, đọc dọc tuyến, xóa biển của chính mình. Cả ba chỉ dành cho tài khoản đã đăng nhập; khách và tài khoản ẩn danh bị chặn. Cần chạy toàn bộ file trong SQL Editor **trước khi** dùng tab "Biển báo"; nếu chưa chạy, API trả 503 `TRAFFIC_SIGNS_UNAVAILABLE`, các tính năng khác không bị ảnh hưởng.

Đã kiểm tra bằng PostgreSQL cục bộ (mô phỏng `auth` và các hàm PostGIS): chạy hai lần, gộp biển trùng, tách hai chiều, giới hạn 20 biển/giờ và quyền gọi. Chưa chạy trên Supabase thật.
