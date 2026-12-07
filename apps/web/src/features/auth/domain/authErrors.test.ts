import { describe, expect, it } from 'vitest';
import { authErrorMessage } from './authErrors';

describe('authErrorMessage', () => {
  it.each([
    ['Invalid login credentials', 'Email hoặc mật khẩu'],
    ['Failed to fetch', 'Không kết nối được'],
    ['email rate limit exceeded', 'quá nhiều lần'],
    ['New password should be different from the old password.', 'phải khác mật khẩu cũ'],
    ['something unexpected', 'Không thể xác thực'],
  ])('maps "%s"', (raw, expected) => {
    expect(authErrorMessage(new Error(raw))).toContain(expected);
  });
});
