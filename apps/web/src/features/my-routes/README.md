# N1 – My Routes

- **Khách:** tuyến lưu ở localStorage của trình duyệt (`LocalStorageSavedRouteRepository`).
- **Đã đăng nhập:** đồng bộ theo tài khoản qua bảng `saved_routes` (Supabase + RLS, cần migration `0010`).
  `AccountSavedRoutes` ghi vào máy trước, giữ hàng đợi khi mất mạng, rồi gửi lên và tải danh sách mới nhất.
  Tuyến lưu lúc còn là khách được chuyển vào tài khoản khi đăng nhập.
- Không lưu lịch sử GPS thô hay hình học tuyến.
