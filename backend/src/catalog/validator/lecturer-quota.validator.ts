import { ConflictException } from "@nestjs/common";

/**
 * UC05: giảm chỉ tiêu thấp hơn số sinh viên đang được phân công thì hệ thống
 * không cho lưu cho đến khi điều chỉnh phân công. Chỉ kiểm tra khi thực sự giảm:
 * giữ nguyên hoặc tăng chỉ tiêu luôn được phép.
 */
export class LecturerQuotaValidator {
  /** Trả về thông báo lỗi, hoặc null nếu hợp lệ. */
  static violation(
    next: number,
    current: number | null | undefined,
    load: number,
  ): string | null {
    if (current !== null && current !== undefined && next >= current)
      return null;
    if (next >= load) return null;
    return `Chỉ tiêu ${next} thấp hơn số sinh viên đang hướng dẫn (${load}). Hãy điều chỉnh phân công trước khi giảm chỉ tiêu`;
  }
  static assertNotBelowLoad(
    next: number,
    current: number | null | undefined,
    load: number,
  ) {
    const message = LecturerQuotaValidator.violation(next, current, load);
    if (message) throw new ConflictException(message);
  }
}
