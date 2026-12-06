import type { Role } from "../../shared/data/types";

/**
 * Giải thích vì sao một tài khoản chưa thấy đợt nào ở các trang xét duyệt và
 * hướng dẫn. Các trang này chỉ liệt kê đợt nằm trong phạm vi tài khoản (do máy
 * chủ quyết định), nên danh sách có thể ngắn hơn danh sách đợt ở các trang khác.
 * Giáo vụ mặc định có phạm vi mọi đợt và mọi bộ môn; chỉ khi tài khoản có bản
 * ghi phạm vi riêng thì mới bị giới hạn theo bản ghi đó.
 */
export function termScopeHints(roles: readonly Role[], guidance: boolean) {
  const hints: string[] = [];
  if (roles.includes("FACULTY"))
    hints.push(
      "Giáo vụ mặc định xem được mọi đợt và mọi bộ môn, nên danh sách trống nghĩa là hệ thống chưa có đợt nào (hãy tạo ở “Kỳ học & đợt đồ án”) hoặc tài khoản này đã bị giới hạn phạm vi riêng.",
    );
  if (roles.includes("LECTURER"))
    hints.push(
      guidance
        ? "Giảng viên cần có tên trong danh sách giảng viên của đợt."
        : "Giảng viên cần thuộc một nhóm duyệt hoặc được phân công hướng dẫn (đã chốt) trong đợt, và có tên trong danh sách giảng viên của đợt.",
    );
  if (roles.includes("STUDENT"))
    hints.push("Sinh viên cần có tên trong danh sách tham gia của đợt.");
  return hints;
}
