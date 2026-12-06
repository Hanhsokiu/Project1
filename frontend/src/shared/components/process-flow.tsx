import { Link, matchPath, useLocation } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import type { Role } from "../data/types";

/**
 * Quy trình của một đợt đồ án, viết một lần và dùng ở nhiều nơi:
 * thanh "Bạn đang ở bước nào" đầu mỗi trang và các giai đoạn ở trang chủ.
 * Tên bước trùng với tên nhóm trên menu trái (STAFF_GROUP_LABELS trong WorkspaceLayout) để người dùng dễ đối chiếu.
 * Chỉ là nội dung hiển thị – không đọc/ghi dữ liệu và không quyết định quyền truy cập.
 */
export interface FlowStep {
  key: string;
  /** Tên nhóm trong route-manifest mà bước này gom lại. */
  group: string;
  title: string;
  /** Trang đầu tiên của bước. */
  to: string;
}

/** Giáo vụ Khoa và quản trị viên điều hành cả đợt theo 5 bước. */
export const STAFF_FLOW: readonly FlowStep[] = [
  {
    key: "prepare",
    group: "Danh mục & kế hoạch",
    title: "Chuẩn bị đợt đồ án",
    to: "/terms",
  },
  {
    key: "register",
    group: "Đăng ký & đề cương",
    title: "Đăng ký & phân công",
    to: "/registration/list",
  },
  {
    key: "proposal",
    group: "Đề cương & xét duyệt",
    title: "Đề cương & xét duyệt",
    to: "/topic/review-groups",
  },
  {
    key: "guidance",
    group: "Hướng dẫn đồ án",
    title: "Hướng dẫn & báo cáo tuần",
    to: "/guidance/progress",
  },
  {
    key: "defense",
    group: "Xét điều kiện & bảo vệ",
    title: "Bảo vệ & chấm điểm",
    to: "/defense/eligibility",
  },
];

/** Giảng viên đi theo 4 bước, bắt đầu từ lúc nhận sinh viên. */
export const LECTURER_FLOW: readonly FlowStep[] = [
  {
    key: "receive",
    group: "Đăng ký & đề cương",
    title: "Đăng ký & phân công",
    to: "/registration/result",
  },
  {
    key: "proposal",
    group: "Đề cương & xét duyệt",
    title: "Đề cương & xét duyệt",
    to: "/topic/proposal",
  },
  {
    key: "guidance",
    group: "Hướng dẫn đồ án",
    title: "Hướng dẫn & báo cáo tuần",
    to: "/guidance/tasks",
  },
  {
    key: "defense",
    group: "Xét điều kiện & bảo vệ",
    title: "Bảo vệ & chấm điểm",
    to: "/defense/schedule",
  },
];

export function flowForRoles(
  roles: readonly Role[],
): readonly FlowStep[] | undefined {
  if (roles.some((role) => role === "ADMIN" || role === "FACULTY"))
    return STAFF_FLOW;
  if (roles.includes("LECTURER")) return LECTURER_FLOW;
  return undefined;
}

interface NextPage {
  to: string;
  label: string;
}

/** Việc nên làm sau khi xong trang hiện tại; khóa là đường dẫn mẫu trong route-manifest. */
const NEXT_FOR_STAFF: Record<string, NextPage> = {
  "/catalog/students": {
    to: "/catalog/lecturers",
    label: "Kiểm tra danh sách giảng viên",
  },
  "/catalog/lecturers": { to: "/terms", label: "Tạo hoặc chọn đợt đồ án" },
  "/catalog/import": {
    to: "/catalog/students",
    label: "Kiểm tra danh sách sinh viên vừa nhập",
  },
  "/terms/:id": {
    to: "/terms/:id/roster",
    label: "Thêm sinh viên và giảng viên vào đợt",
  },
  "/terms/:id/roster": {
    to: "/terms/:id/phases",
    label: "Lập kế hoạch các giai đoạn",
  },
  "/terms/:id/phases": {
    to: "/terms/:id/parameters",
    label: "Kiểm tra tham số đợt",
  },
  "/terms/:id/parameters": {
    to: "/terms/:id",
    label: "Quay lại trang đợt để mở đăng ký",
  },
  "/registration/list": {
    to: "/registration/assignment",
    label: "Phân công giảng viên hướng dẫn",
  },
  "/registration/assignment": {
    to: "/registration/result",
    label: "Xem kết quả phân công đã công bố",
  },
  "/registration/manual": {
    to: "/registration/assignment",
    label: "Quay lại trang phân công để chốt và công bố",
  },
  "/registration/result": {
    to: "/topic/review-groups",
    label: "Lập nhóm duyệt đề cương",
  },
  "/topic/review-groups": {
    to: "/topic/reviews",
    label: "Phân công và xét duyệt đề cương",
  },
  "/topic/reviews": {
    to: "/topic/dossier",
    label: "Chốt hồ sơ và nhận bản giấy",
  },
  "/topic/dossier": {
    to: "/guidance/progress",
    label: "Theo dõi tiến độ hướng dẫn",
  },
  "/guidance/progress": {
    to: "/defense/eligibility",
    label: "Xét điều kiện bảo vệ",
  },
  "/defense/eligibility": {
    to: "/defense/committees",
    label: "Lập hội đồng bảo vệ",
  },
  "/defense/committees": {
    to: "/defense/reviewers",
    label: "Phân công giảng viên phản biện",
  },
  "/defense/reviewers": { to: "/defense/schedule", label: "Xếp lịch bảo vệ" },
  "/defense/schedule": {
    to: "/defense/committee-grading",
    label: "Theo dõi chấm điểm của hội đồng",
  },
  "/defense/committee-grading": {
    to: "/defense/results",
    label: "Tổng hợp và công bố kết quả",
  },
};

const NEXT_FOR_LECTURER: Record<string, NextPage> = {
  "/registration/result": {
    to: "/topic/my",
    label: "Thống nhất đề tài với sinh viên",
  },
  "/topic/my": {
    to: "/topic/proposal",
    label: "Xem đề cương sinh viên đã nộp",
  },
  "/topic/proposal": {
    to: "/guidance/tasks",
    label: "Giao nhiệm vụ cho sinh viên",
  },
  "/guidance/tasks": {
    to: "/guidance/review",
    label: "Nhận xét báo cáo sinh viên đã nộp",
  },
  "/defense/schedule": {
    to: "/defense/reviewer-grading",
    label: "Chấm điểm phản biện (nếu bạn được phân công)",
  },
};

/** Trang quy trình và trang chủ của đợt có thêm `?termId=` để mở đúng đợt đang chọn. */
function withTerm(path: string, termId?: string) {
  if (!termId) return path;
  return path.startsWith("/topic/") || path.startsWith("/guidance/")
    ? `${path}?termId=${encodeURIComponent(termId)}`
    : path;
}

/**
 * Thanh "Bạn đang ở bước nào": 4–5 bước của quy trình, bước hiện tại tô xanh,
 * kèm gợi ý "việc tiếp theo". Không hiện ở trang chủ, thông báo, hồ sơ cá nhân và trang quản trị hệ thống.
 */
export function ProcessFlow({
  group,
  path,
  roles,
  termId,
}: {
  group?: string;
  path?: string;
  roles: readonly Role[];
  termId?: string;
}) {
  const { pathname } = useLocation();
  const flow = flowForRoles(roles);
  if (!flow || !group) return null;
  const current = flow.findIndex((step) => step.group === group);
  if (current < 0) return null;
  const table = flow === STAFF_FLOW ? NEXT_FOR_STAFF : NEXT_FOR_LECTURER;
  const entry = path ? table[path] : undefined;
  const match = path ? matchPath({ path, end: true }, pathname) : null;
  const params: Record<string, string | undefined> = match?.params ?? {};
  // Đường dẫn mẫu như /terms/:id/roster được điền bằng mã đợt đang xem; thiếu mã thì không gợi ý.
  let missing = false;
  const target = entry
    ? entry.to.replace(/:([A-Za-z]+)/g, (_match, name: string) => {
        const value = params[name];
        if (!value) missing = true;
        return value ?? "";
      })
    : undefined;
  const next = entry && target && !missing ? { to: target, label: entry.label } : undefined;
  return (
    <nav className="ux-flow" aria-label="Quy trình của đợt đồ án">
      <ol className="ux-flow-steps">
        {flow.map((step, index) => (
          <li
            key={step.key}
            className={`ux-flow-step ${index === current ? "is-current" : ""}`}
          >
            <Link
              to={withTerm(step.to, termId)}
              aria-current={index === current ? "step" : undefined}
              aria-label={`Bước ${index + 1}: ${step.title}`}
            >
              <span className="ux-flow-num" aria-hidden="true">
                {index + 1}
              </span>
              <span className="ux-flow-name">{step.title}</span>
            </Link>
          </li>
        ))}
      </ol>
      {next && (
        <p className="ux-flow-next">
          <span>Việc tiếp theo:</span>
          <Link to={withTerm(next.to, termId)}>
            {next.label}
            <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </p>
      )}
    </nav>
  );
}
