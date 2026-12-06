/**
 * Tải trước mã của trang khi người dùng rê chuột / chạm / dùng phím Tab vào một
 * mục trên menu, để lúc bấm thì trang mở gần như ngay lập tức. Chỉ tải phần mã
 * giao diện (cùng các tệp mà routes.tsx tải lười), không gọi API, không đổi dữ
 * liệu. Trang chưa từng được trỏ tới vẫn không bị tải (giữ đúng kiểm thử hiệu năng).
 */
type Loader = () => Promise<unknown>;

const workspace: Loader = () =>
  import("../../features/review-groups/workspace");
const page =
  (...loaders: Loader[]): Loader =>
  () =>
    Promise.all(loaders.map((load) => load()));

// Khóa là tiền tố đường dẫn trên menu; mục dài hơn được ưu tiên khi so khớp.
const LOADERS: Array<[string, Loader]> = [
  [
    "/guidance/weeks",
    page(workspace, () => import("../../features/weekly-plans/pages")),
  ],
  [
    "/guidance/review",
    page(workspace, () => import("../../features/guidance-reviews/pages")),
  ],
  [
    "/guidance/progress",
    page(workspace, () => import("../../features/guidance-reviews/pages")),
  ],
  [
    "/guidance/meetings",
    page(workspace, () => import("../../features/guidance-reviews/pages")),
  ],
  [
    "/guidance/notifications",
    page(workspace, () => import("../../features/guidance-reviews/pages")),
  ],
  [
    "/guidance/plan",
    page(workspace, () => import("../../features/guidance-tasks/pages")),
  ],
  [
    "/guidance/tasks",
    page(workspace, () => import("../../features/guidance-tasks/pages")),
  ],
  [
    "/guidance/defense-confirm",
    () => import("../../features/guidance/final-defense/page"),
  ],
  [
    "/guidance/final-report",
    () => import("../../features/guidance/final-defense/page"),
  ],
  [
    "/topic/dossier",
    page(workspace, () => import("../../features/proposal-dossiers/pages")),
  ],
  [
    "/topic/proposal",
    page(workspace, () => import("../../features/proposal-versions/pages")),
  ],
  [
    "/topic/reviews",
    page(workspace, () => import("../../features/proposal-reviews/pages")),
  ],
  [
    "/topic/review-assignments",
    page(workspace, () => import("../../features/proposal-reviews/pages")),
  ],
  [
    "/topic/review-groups",
    page(workspace, () => import("../../features/review-groups/pages")),
  ],
  ["/topic/my", () => import("../../features/topic/pages/MyTopicPage")],
  [
    "/topic/draft",
    () => import("../../features/topic/pages/ProposalEditorPage"),
  ],
  ["/topic/overview", () => import("../../features/topic/pages/DossierPage")],
  [
    "/defense/eligibility",
    () => import("../../features/defense/eligibility/page"),
  ],
  [
    "/defense/committees",
    () => import("../../features/defense/committees/page"),
  ],
  ["/defense/reviewers", () => import("../../features/defense/reviewers/page")],
  ["/defense/schedule", () => import("../../features/defense/scheduling/page")],
  [
    "/defense/reviewer-grading",
    () => import("../../features/defense/reviewer-grading/page"),
  ],
  [
    "/defense/committee-grading",
    () => import("../../features/defense/committee-grading/page"),
  ],
  [
    "/defense/results",
    () => import("../../features/defense/final-results/page"),
  ],
  [
    "/defense/reports",
    () => import("../../features/report/defense-reporting/page"),
  ],
  ["/admin/accounts", () => import("../../features/auth/pages/AccountsPage")],
  [
    "/admin/roles",
    () => import("../../features/auth/pages/RolesPermissionsPage"),
  ],
  ["/admin/audit-logs", () => import("../../features/auth/pages/AuditLogPage")],
  [
    "/catalog/students",
    () => import("../../features/catalog/pages/StudentListPage"),
  ],
  [
    "/catalog/lecturers",
    () => import("../../features/catalog/pages/LecturerListPage"),
  ],
  ["/catalog/import", () => import("../../features/catalog/pages/ImportPage")],
  [
    "/catalog/reference",
    () => import("../../features/catalog/pages/ReferenceCatalogPage"),
  ],
  ["/terms", () => import("../../features/term/pages/TermListPage")],
  [
    "/registration/list",
    () => import("../../features/registration/pages/RegistrationListPage"),
  ],
  [
    "/registration/assignment",
    () => import("../../features/registration/pages/AssignmentPlanPage"),
  ],
  [
    "/registration/result",
    () => import("../../features/registration/pages/AssignmentResultPage"),
  ],
  [
    "/registration/manual",
    () => import("../../features/registration/pages/ManualAdjustPage"),
  ],
  [
    "/registration",
    () => import("../../features/registration/pages/StudentRegistrationPage"),
  ],
  [
    "/report/export",
    () => import("../../features/report/pages/ExportCenterPage"),
  ],
  ["/profile", () => import("../../features/auth/pages/ProfilePage")],
  [
    "/notifications",
    () => import("../../features/auth/pages/NotificationsPage"),
  ],
];
LOADERS.sort((a, b) => b[0].length - a[0].length);

const started = new Set<string>();

/** Bắt đầu tải mã của trang ứng với `path` (chỉ một lần cho mỗi trang). */
export function prefetchRoute(path: string) {
  const pathname = path.split(/[?#]/)[0];
  if (pathname === "/") {
    if (!started.has("/")) {
      started.add("/");
      void import("../../features/report/pages/DashboardPage").catch(() =>
        started.delete("/"),
      );
    }
    return;
  }
  const match = LOADERS.find(
    ([prefix]) => pathname === prefix || pathname.startsWith(prefix + "/"),
  );
  if (!match || started.has(match[0])) return;
  started.add(match[0]);
  // Lỗi mạng khi tải trước không ảnh hưởng gì: lúc bấm, trang sẽ tự tải lại.
  void match[1]().catch(() => started.delete(match[0]));
}
