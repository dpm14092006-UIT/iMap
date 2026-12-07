const messages: [RegExp, string][] = [
  [/invalid login credentials/i, 'Email hoặc mật khẩu chưa đúng. Vui lòng kiểm tra lại.'],
  [/email not confirmed/i, 'Hãy xác nhận email trước khi đăng nhập.'],
  [
    /failed to fetch|networkerror|load failed/i,
    'Không kết nối được máy chủ tài khoản. Hãy kiểm tra mạng rồi thử lại.',
  ],
  [
    /rate limit|too many requests|for security purposes/i,
    'Bạn thử quá nhiều lần. Vui lòng đợi ít phút rồi thử lại.',
  ],
  [/should be different from the old/i, 'Mật khẩu mới phải khác mật khẩu cũ.'],
  [/password should|weak password/i, 'Mật khẩu quá yếu. Hãy dùng mật khẩu dài và khó đoán hơn.'],
];

/** Đổi lỗi tiếng Anh của Supabase thành thông báo cho người dùng; lỗi lạ thì dùng câu chung. */
export function authErrorMessage(cause: unknown): string {
  const detail = cause instanceof Error ? cause.message : '';
  return (
    messages.find(([pattern]) => pattern.test(detail))?.[1] ??
    'Không thể xác thực tài khoản lúc này. Vui lòng thử lại.'
  );
}
