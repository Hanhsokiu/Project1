import { Children, type ReactNode } from "react";
import {
  Activity,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  FileUp,
  GraduationCap,
  ListChecks,
} from "lucide-react";
import { navigationRoutes, routeTitle } from "../../app/router/route-manifest";
import { AUTH_API } from "../../shared/api/api-session";
import {
  StageStepper,
  type Stage,
} from "../../shared/components/stage-stepper";
import { termLabel, type TermIdentity } from "../../shared/data/term-selection";
import type { Account, Role } from "../../shared/data/types";
import { useWorkspace } from "../../shared/hooks/use-workspace";

/*
 * Khối giao diện dùng chung cho nhóm "Hướng dẫn & báo cáo tuần":
 * Kế hoạch hướng dẫn, Nhiệm vụ & tiến độ, Kế hoạch và báo cáo tuần, Nhận xét báo cáo,
 * Theo dõi tiến độ, Nhật ký hướng dẫn, Thông báo, Xác nhận bảo vệ / Báo cáo cuối kỳ.
 * Chỉ là phần trình bày: không gọi API, không đổi dữ liệu hay phân quyền.
 * Tệp này cố ý không nhập từ workflow-ui / workflow-detail để các tệp components.tsx dùng được mà không vòng nhập.
 */

/* ───────── Ngày giờ theo giờ Việt Nam ───────── */

const TIME_ZONE = "Asia/Ho_Chi_Minh";
const dateTimeFormat = new Intl.DateTimeFormat("vi-VN", {
  timeZone: TIME_ZONE,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const dateFormat = new Intl.DateTimeFormat("vi-VN", {
  timeZone: TIME_ZONE,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});
const dayMonthFormat = new Intl.DateTimeFormat("vi-VN", {
  timeZone: TIME_ZONE,
  day: "2-digit",
  month: "2-digit",
});

const validDate = (value?: string | null): value is string =>
  !!value && !Number.isNaN(Date.parse(value));

/** "hh:mm dd/mm/yyyy" theo giờ Việt Nam; giá trị trống hoặc sai định dạng trả về `fallback`. */
export function formatDateTime(
  value?: string | null,
  fallback = "Chưa có dữ liệu",
): string {
  return validDate(value) ? dateTimeFormat.format(new Date(value)) : fallback;
}

/** "dd/mm/yyyy" theo giờ Việt Nam. */
export function formatDate(
  value?: string | null,
  fallback = "Chưa có dữ liệu",
): string {
  return validDate(value) ? dateFormat.format(new Date(value)) : fallback;
}

/**
 * "dd/mm" ngắn gọn, dùng khi cần ghi khoảng ngày trên thẻ nhỏ.
 * Ghép từ từng phần ngày/tháng vì mẫu ngắn của vi-VN dùng dấu gạch ("02-12"), lệch với "02/12/2026" ở chỗ khác.
 */
export function formatDayMonth(value?: string | null, fallback = "—"): string {
  if (!validDate(value)) return fallback;
  const parts = dayMonthFormat.formatToParts(new Date(value));
  const pick = (type: string) => parts.find((p) => p.type === type)?.value;
  return `${pick("day")}/${pick("month")}`;
}

export type Tone = "neutral" | "info" | "success" | "warn" | "danger";

export type DueHint = { tone: Tone; label: string };

/** Lời nhắc hạn bằng chữ dễ hiểu: "Còn 3 ngày", "Còn 5 giờ", "Quá hạn 2 ngày". */
export function dueHint(
  due?: string | null,
  now: number = Date.now(),
): DueHint | null {
  if (!validDate(due)) return null;
  const diff = Date.parse(due) - now;
  const abs = Math.abs(diff);
  const hours = Math.floor(abs / 3_600_000);
  const days = Math.floor(abs / 86_400_000);
  if (diff < 0)
    return {
      tone: "danger",
      label:
        days >= 1
          ? `Quá hạn ${days} ngày`
          : `Quá hạn ${Math.max(1, hours)} giờ`,
    };
  if (diff < 86_400_000)
    return {
      tone: "warn",
      label: hours < 1 ? "Còn dưới 1 giờ" : `Còn ${hours} giờ`,
    };
  return { tone: days <= 3 ? "warn" : "info", label: `Còn ${days} ngày` };
}

/* ───────── Nhãn trạng thái ───────── */

/** Màu nhãn theo trạng thái nhiệm vụ / kế hoạch hướng dẫn. */
export const statusTone: Record<string, Tone> = {
  TODO: "neutral",
  IN_PROGRESS: "info",
  SUBMITTED: "info",
  REVISION_REQUESTED: "warn",
  COMPLETED: "success",
  CANCELLED: "neutral",
  ACTIVE: "success",
  PAUSED: "warn",
  ARCHIVED: "neutral",
};

/** Màu nhãn theo kết quả đánh giá báo cáo. */
export const decisionTone: Record<string, Tone> = {
  PASS: "success",
  FAIL: "danger",
  REVISION_REQUIRED: "warn",
};

/** Nhãn viên thuốc nhỏ (trạng thái, số liệu phụ). */
export function Pill({
  tone = "neutral",
  title,
  children,
}: {
  tone?: Tone;
  title?: string;
  children: ReactNode;
}) {
  return (
    <span className={`wd-chip wd-chip-${tone}`} title={title}>
      {children}
    </span>
  );
}

/** Nhãn hạn dạng "Còn 3 ngày" / "Quá hạn 2 ngày"; trả về null nếu không có hạn hợp lệ. */
export function DuePill({
  due,
  hidden,
}: {
  due?: string | null;
  /** Ẩn khi việc đã xong (đã hoàn thành, đã hủy) để khỏi nhắc hạn vô nghĩa. */
  hidden?: boolean;
}) {
  const hint = hidden ? null : dueHint(due);
  return hint ? <Pill tone={hint.tone}>{hint.label}</Pill> : null;
}

/* ───────── Thanh các bước của nhóm ───────── */

export type GuidanceStep =
  | "plan"
  | "tasks"
  | "weeks"
  | "review"
  | "progress"
  | "defense-confirm"
  | "final-report";

const STEPS: Array<{
  key: GuidanceStep;
  path: string;
  icon: ReactNode;
  caption: Partial<Record<Role, string>>;
  hint: Partial<Record<Role, string>>;
}> = [
  {
    key: "plan",
    path: "/guidance/plan",
    icon: <ClipboardList size={22} />,
    caption: {
      LECTURER: "Lập kế hoạch cho sinh viên",
      STUDENT: "Xem kế hoạch của bạn",
    },
    hint: {
      LECTURER:
        "Lập kế hoạch, giao nhiệm vụ và ghi nhật ký cho sinh viên bạn hướng dẫn.",
      STUDENT: "Xem kế hoạch và nhật ký các buổi gặp GVHD.",
    },
  },
  {
    key: "tasks",
    path: "/guidance/tasks",
    icon: <ListChecks size={22} />,
    caption: {
      LECTURER: "Giao việc, theo dõi nộp bài",
      STUDENT: "Làm việc và nộp báo cáo",
    },
    hint: {
      LECTURER: "Xem nhiệm vụ đã giao, tiến độ và các bài sinh viên đã nộp.",
      STUDENT: "Xem việc GVHD giao, ghi tiến độ và nộp báo cáo.",
    },
  },
  {
    key: "weeks",
    path: "/guidance/weeks",
    icon: <CalendarDays size={22} />,
    caption: {
      FACULTY: "Lập lịch tuần, theo dõi nộp",
      LECTURER: "Lịch tuần và báo cáo",
      STUDENT: "Lịch tuần và trạng thái nộp",
    },
    hint: {
      FACULTY: "Lập các tuần báo cáo của đợt và xem ai đã nộp, ai chưa.",
      LECTURER: "Xem lịch các tuần và tình hình nộp báo cáo của sinh viên.",
      STUDENT: "Xem các tuần cần nộp báo cáo và trạng thái báo cáo của bạn.",
    },
  },
  {
    key: "review",
    path: "/guidance/review",
    icon: <ClipboardCheck size={22} />,
    caption: { LECTURER: "Nhận xét, đánh giá báo cáo" },
    hint: {
      LECTURER: "Đọc báo cáo sinh viên đã nộp, nhận xét và chọn kết quả.",
    },
  },
  {
    key: "progress",
    path: "/guidance/progress",
    icon: <Activity size={22} />,
    caption: { FACULTY: "Theo dõi cả đợt" },
    hint: {
      FACULTY: "Xem tiến độ toàn đợt, nhiệm vụ quá hạn và bài chờ nhận xét.",
    },
  },
  {
    key: "defense-confirm",
    path: "/guidance/defense-confirm",
    icon: <GraduationCap size={22} />,
    caption: {
      FACULTY: "Theo dõi GVHD xác nhận",
      LECTURER: "Nhận xét tổng kết, xác nhận",
    },
    hint: {
      FACULTY: "Xem GVHD đã xác nhận cho sinh viên bảo vệ hay chưa.",
      LECTURER:
        "Nhận xét, cho điểm hướng dẫn và quyết định cho sinh viên bảo vệ.",
    },
  },
  {
    key: "final-report",
    path: "/guidance/final-report",
    icon: <FileUp size={22} />,
    caption: { STUDENT: "Nộp PDF đồ án cuối kỳ" },
    hint: { STUDENT: "Nộp quyển báo cáo đồ án hoàn chỉnh (PDF) cho GVHD." },
  },
];

const withTerm = (path: string, termId?: string) =>
  termId ? `${path}?termId=${encodeURIComponent(termId)}` : path;

function byRole<T>(
  roles: readonly Role[],
  table: Partial<Record<Role, T>>,
): T | undefined {
  const role = roles.find((item) => table[item] !== undefined);
  return role ? table[role] : undefined;
}

/** Vai trò đang xem trang, dùng để chọn lời hướng dẫn phù hợp (Giáo vụ > Giảng viên > Sinh viên). */
export function useGuidanceRole() {
  const { user } = useWorkspace();
  const isFaculty = user.roles.includes("FACULTY");
  const isLecturer = !isFaculty && user.roles.includes("LECTURER");
  const isStudent = !isFaculty && !isLecturer && user.roles.includes("STUDENT");
  return { user, isFaculty, isLecturer, isStudent };
}

/** Tên nhóm menu như trên thanh bên: sinh viên thấy "Hướng dẫn đồ án", cán bộ thấy "Hướng dẫn & báo cáo tuần". */
export function guidanceGroupLabel(user: Pick<Account, "roles">): string {
  return user.roles.every((role) => role === "STUDENT")
    ? "Hướng dẫn đồ án"
    : "Hướng dẫn & báo cáo tuần";
}

/**
 * Các bước của nhóm theo đúng thứ tự trên thanh menu của vai trò hiện tại.
 * Trả về rỗng khi trang hiện tại không nằm trong menu của vai trò đó (ví dụ Giáo vụ xem kế hoạch của sinh viên).
 */
export function guidanceStages(
  current: GuidanceStep,
  user: Pick<Account, "roles" | "permissions">,
  termId?: string,
): Stage[] {
  const visible = navigationRoutes(user, AUTH_API).filter((route) =>
    route.path.startsWith("/guidance/"),
  );
  const stages: Stage[] = [];
  for (const step of STEPS) {
    const route = visible.find((item) => item.path === step.path);
    if (!route) continue;
    const isCurrent = step.key === current;
    stages.push({
      key: step.key,
      title: routeTitle(route, user),
      icon: step.icon,
      state: isCurrent ? "current" : "upcoming",
      stateLabel: isCurrent
        ? "Bạn đang ở đây"
        : byRole(user.roles, step.caption),
      hint: byRole(user.roles, step.hint),
      to: isCurrent ? undefined : withTerm(step.path, termId),
    });
  }
  return stages.some((stage) => stage.state === "current") ? stages : [];
}

export function GuidanceSteps({
  current,
  termId,
}: {
  current: GuidanceStep;
  termId?: string;
}) {
  const { user } = useWorkspace();
  const stages = guidanceStages(current, user, termId);
  if (stages.length < 2) return null;
  return <StageStepper stages={stages} label="Quy trình hướng dẫn đồ án" />;
}

/* ───────── Thanh công cụ: chọn đợt, lọc ───────── */

/** Ô chọn kèm nhãn hiện sẵn phía trên, dùng trong thanh công cụ. */
export function ToolbarField({
  label,
  grow,
  children,
}: {
  label: string;
  grow?: boolean;
  children: ReactNode;
}) {
  return (
    <label className={`wg-field${grow ? " is-grow" : ""}`}>
      <span className="wg-field-label">{label}</span>
      {children}
    </label>
  );
}

export function Toolbar({ children }: { children: ReactNode }) {
  return <div className="wg-toolbar">{children}</div>;
}

/** Ô "Đợt đồ án": luôn hiện rõ ở đầu trang để người mới biết đang xem đợt nào. */
export function TermPicker({
  value,
  terms,
  onChange,
  ariaLabel = "Đợt đồ án",
  label = "Đợt đồ án",
  disabled,
}: {
  value: string;
  terms?: readonly TermIdentity[];
  onChange: (termId: string) => void;
  /** Tên truy cập của ô chọn (giữ nguyên theo từng trang để không đổi cách tìm ô này). */
  ariaLabel?: string;
  label?: string;
  disabled?: boolean;
}) {
  return (
    <ToolbarField label={label} grow>
      <select
        aria-label={ariaLabel}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">Chọn đợt</option>
        {terms?.map((term) => (
          <option key={term.id} value={term.id}>
            {termLabel(term)}
          </option>
        ))}
      </select>
    </ToolbarField>
  );
}

/* ───────── Thẻ nội dung, ô nhập, danh sách việc ───────── */

/** Thẻ nội dung có tiêu đề (cùng dáng với DetailSection của các trang chi tiết). */
export function Section({
  title,
  description,
  icon,
  aside,
  tone = "default",
  children,
  className = "",
  label,
}: {
  title: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  aside?: ReactNode;
  tone?: "default" | "warn" | "success";
  children: ReactNode;
  className?: string;
  label?: string;
}) {
  return (
    <section
      className={`wd-card wd-card-${tone} ${className}`}
      aria-label={label}
    >
      <header className="wd-card-head">
        {icon && (
          <span className="wd-card-icon" aria-hidden="true">
            {icon}
          </span>
        )}
        <div className="wd-card-title">
          <h2>{title}</h2>
          {description && <p>{description}</p>}
        </div>
        {aside && <div className="wd-card-aside">{aside}</div>}
      </header>
      <div className="wd-card-body">{children}</div>
    </section>
  );
}

/** Ô nhập có nhãn đậm, gợi ý ngắn và dấu * khi bắt buộc. */
export function FormField({
  label,
  hint,
  required,
  wide,
  children,
}: {
  label: ReactNode;
  hint?: ReactNode;
  required?: boolean;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <label className={`wd-field${wide ? " is-wide" : ""}`}>
      <span className="wd-field-label">
        {label}
        {required && (
          <b className="wg-req" aria-hidden="true">
            {" "}
            *
          </b>
        )}
      </span>
      {hint && <span className="wd-field-hint">{hint}</span>}
      {children}
    </label>
  );
}

/** Hai cột trên màn hình rộng, một cột trên điện thoại. */
export function FieldRow({ children }: { children: ReactNode }) {
  return <div className="wg-row">{children}</div>;
}

export type CheckItem = {
  state: "ok" | "todo" | "info";
  title: ReactNode;
  detail?: ReactNode;
};

/** Danh sách "việc cần làm trước khi gửi": mục đã xong có dấu ✓, mục chưa xong đánh số. */
export function Checklist({
  items,
  label,
}: {
  items: CheckItem[];
  label: string;
}) {
  return (
    <ol className="wf-checks wg-checklist" aria-label={label}>
      {items.map((item, index) => (
        <li className={`wf-check wf-check-${item.state}`} key={index}>
          <span className="wf-check-mark" aria-hidden="true">
            {item.state === "ok" ? <Check size={15} /> : index + 1}
          </span>
          <span className="wf-check-body">
            <strong>{item.title}</strong>
            {item.detail && <small>{item.detail}</small>}
          </span>
        </li>
      ))}
    </ol>
  );
}

/** Khung nhắc việc / cảnh báo gọn, dùng trong thẻ và biểu mẫu. */
export function Callout({
  tone = "info",
  icon,
  title,
  children,
  role,
}: {
  tone?: "info" | "success" | "warn" | "danger";
  icon?: ReactNode;
  title?: ReactNode;
  children?: ReactNode;
  role?: "status" | "alert";
}) {
  return (
    <div
      className={`wg-callout wg-callout-${tone}`}
      role={role ?? (tone === "danger" ? "alert" : "status")}
    >
      {icon && (
        <span className="wg-callout-icon" aria-hidden="true">
          {icon}
        </span>
      )}
      <div className="wg-callout-body">
        {title && <strong>{title}</strong>}
        {children && <div className="wg-callout-text">{children}</div>}
      </div>
    </div>
  );
}

/* ───────── Số liệu ───────── */

export function Metrics({
  label,
  children,
  dense,
}: {
  label: string;
  children: ReactNode;
  /** Ô hẹp hơn để 5 ô vừa một hàng trong cột nội dung (dùng khi số liệu ngắn). */
  dense?: boolean;
}) {
  // 7–8 ô chia 4 cột (4 + 3 hoặc 4 + 4) cho cân đối thay vì để lẻ một hai ô ở hàng dưới.
  const count = Children.toArray(children).length;
  const className = [
    "wg-metrics",
    dense ? "wg-metrics-dense" : "",
    count >= 7 ? "wg-metrics-wide" : "",
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <div className={className} role="group" aria-label={label}>
      {children}
    </div>
  );
}

export function Metric({
  label,
  value,
  tone = "neutral",
  hint,
  metric,
}: {
  label: string;
  value: ReactNode;
  tone?: Tone;
  hint?: ReactNode;
  /** Gắn vào thuộc tính data-metric của con số để kiểm thử tự động tìm đúng ô. */
  metric?: string;
}) {
  return (
    <div className={`wg-metric wg-metric-${tone}`}>
      <span className="wg-metric-label">{label}</span>
      <strong className="wg-metric-value" data-metric={metric}>
        {value}
      </strong>
      {hint && <small className="wg-metric-hint">{hint}</small>}
    </div>
  );
}

export function ProgressBar({
  value,
  max,
  label,
}: {
  value: number;
  max: number;
  label: string;
}) {
  const percent = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div
      className="wg-bar"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={Math.min(value, max)}
    >
      <span style={{ width: `${percent}%` }} />
    </div>
  );
}

/* ───────── Phân trang ───────── */

export function Pager({
  page,
  totalPages,
  total,
  noun = "mục",
  onChange,
  prevLabel = "Trang trước",
  nextLabel = "Trang sau",
}: {
  page: number;
  totalPages: number;
  total?: number;
  noun?: string;
  onChange: (page: number) => void;
  prevLabel?: string;
  nextLabel?: string;
}) {
  if (totalPages <= 1) return null;
  return (
    <nav className="wd-pager" aria-label="Phân trang">
      <span>
        Trang {page} / {totalPages}
        {total !== undefined ? ` · ${total} ${noun}` : ""}
      </span>
      <div>
        <button
          type="button"
          className="btn btn-secondary action-with-icon"
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
        >
          <ChevronLeft size={16} aria-hidden="true" />
          {prevLabel}
        </button>
        <button
          type="button"
          className="btn btn-secondary action-with-icon"
          disabled={page >= totalPages}
          onClick={() => onChange(page + 1)}
        >
          {nextLabel}
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
}

/* ───────── Lý do chưa thao tác được (dịch mã kỹ thuật ra lời) ───────── */

export const READINESS_TEXT: Record<string, string> = {
  TERM_003: "Giai đoạn hướng dẫn chưa mở, đã khóa hoặc đã hết hạn.",
  INPUT_NOT_READY: "Dữ liệu từ bước trước chưa được xác nhận.",
  DOSSIER_NOT_FINALIZED: "Đề cương chưa có hồ sơ chính thức do Khoa chốt.",
  STATE_TRANSITION_INVALID:
    "Trạng thái hiện tại của hồ sơ chưa cho phép thao tác này.",
  PLAN_PAUSED: "Kế hoạch đang tạm dừng hoặc đã lưu trữ.",
  REBASE_REQUIRED:
    "GVHD hoặc bản chốt hồ sơ đã thay đổi. Cần xác nhận lại kế hoạch trước khi tiếp tục.",
  TOPIC_NOT_AGREED: "GVHD hiện tại cần xác nhận lại đề tài.",
  REPORTING_SCOPE_NOT_CONFIGURED:
    "Khoa chưa cấu hình đủ lịch tuần, danh sách sinh viên hoặc nghĩa vụ báo cáo.",
  MISSING_OBLIGATION_RECORD:
    "Thiếu bản ghi nghĩa vụ báo cáo tuần của sinh viên.",
  MISSING_PLAN: "Chưa có kế hoạch hướng dẫn.",
  MISSING_TASK: "Chưa có nhiệm vụ cho tuần này.",
  FILE_POLICY_NOT_CONFIGURED: "Chức năng nộp tệp đang tạm khóa theo cấu hình.",
  WEEK_CLOSED: "Tuần này chưa được công bố hoặc đã khóa.",
  WEEK_NOT_STARTED: "Chưa đến ngày bắt đầu của tuần này.",
  REVIEW_PENDING: "Bản nộp hiện tại đang chờ GVHD đánh giá.",
  REPORT_FAILED:
    "Báo cáo bị đánh giá Không đạt. GVHD cần mở lại thì bạn mới nộp được bản mới.",
  REPORT_PASSED: "Báo cáo đã đạt và đã được chốt.",
  DEADLINE_PASSED: "Đã hết hạn nộp hoặc hạn sửa báo cáo.",
  REVISION_DEADLINE_REQUIRED: "GVHD cần đặt hạn sửa thì bạn mới nộp lại được.",
};

export const readinessText = (
  code: string,
  fallback = "Cần kiểm tra lại dữ liệu đầu vào trước khi ghi.",
) => READINESS_TEXT[code] ?? fallback;
