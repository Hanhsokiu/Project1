import * as bcrypt from "bcryptjs";

/**
 * Mật khẩu ban đầu của tài khoản tạo khi import chính là mã SV/GV và bắt buộc
 * đổi ở lần đăng nhập đầu tiên (mustChangePassword). Vì vậy không cần chi phí
 * băm 12 như mật khẩu người dùng tự đặt (AuthService vẫn dùng 12 khi đổi
 * mật khẩu). Mức 10 là mức tối thiểu OWASP khuyến nghị cho bcrypt và nhanh gấp
 * 4 lần, giúp import vài trăm tài khoản không bị quá thời gian.
 */
export const INITIAL_PASSWORD_ROUNDS = 10;

export function hashInitialPassword(code: string): Promise<string> {
  return bcrypt.hash(code, INITIAL_PASSWORD_ROUNDS);
}

/**
 * Băm lần lượt: bcryptjs chạy trên luồng chính nên chạy song song không nhanh
 * hơn, còn chạy lần lượt vẫn nhường luồng cho các yêu cầu khác giữa các lần băm.
 * Hàm này phải được gọi TRƯỚC khi mở giao dịch DB để không giữ khóa trong lúc băm.
 */
export async function hashInitialPasswords(
  codes: Iterable<string>,
): Promise<Map<string, string>> {
  const hashes = new Map<string, string>();
  for (const code of new Set(codes))
    hashes.set(code, await hashInitialPassword(code));
  return hashes;
}
