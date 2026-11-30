# Tuyến đã lưu

- **Khách:** lưu trong trình duyệt qua `LocalStorageSavedRouteRepository`.
- **Đã đăng nhập:** đồng bộ giữa các thiết bị cùng tài khoản. Web đọc/ghi thẳng bảng `saved_routes` bằng Supabase (RLS chỉ-của-mình), không qua API Express. Cần migration `0010_saved_routes_sync.sql`.

Khôi phục tuyến giữ điểm ghé và phương tiện, rồi tính lại dữ liệu đường hiện tại.

## Cách đồng bộ

- Hai thiết bị nhận biết cùng một tuyến bằng `route_key` (`savedRouteKey`: loại, xe, tiêu chí, tránh phà, tọa độ các điểm).
- `AccountSavedRoutes` ghi vào bản sao trên máy trước, xếp thay đổi vào hàng đợi, gửi lên rồi tải danh sách mới. Mất mạng thì hàng đợi được giữ lại.
- Đồng bộ chạy khi đăng nhập, khi lưu/xóa, khi mở panel "Tuyến đã lưu", khi quay lại tab và khi có mạng trở lại. Chưa dùng Realtime, nên hai màn hình đang mở cạnh nhau không tự cập nhật ngay.
- Tuyến lưu lúc còn là khách được chuyển vào tài khoản đầu tiên đăng nhập trên trình duyệt đó. Đăng xuất thì danh sách của tài khoản bị ẩn.
- Tối đa 100 tuyến mỗi tài khoản. Khi hai thiết bị sửa cùng một tuyến, thay đổi gửi lên sau được giữ; thiết bị ngoại tuyến có thể tạo lại tuyến nó còn đang chờ gửi.

Chưa có đổi tên tuyến. Endpoint `/api/my-routes` vẫn trả HTTP 501 và web không dùng.
