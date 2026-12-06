import { useEffect, useRef, type ReactNode } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Award,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  FileSearch,
  ClipboardPenLine,
  Info,
  Lightbulb,
  UserCheck,
  Users,
} from "lucide-react";
import { navigationRoutes, routeTitle } from "../../app/router/route-manifest";
import { AUTH_API } from "../../shared/api/api-session";
import { Button } from "../../shared/components/kit";
import {
  StageStepper,
  type Stage,
} from "../../shared/components/stage-stepper";
import type { Account } from "../../shared/data/types";
import { useApiSession } from "../../shared/hooks/use-api-session";
import {
  Callout,
  FormField,
  Pager,
  Pill,
  Section,
  Toolbar,
  ToolbarField,
  type Tone,
} from "../review-groups/guidance-ui";
import { PanelHead } from "../review-groups/guidance-views";
import { WorkflowEmpty } from "../review-groups/workflow-ui";
import "../review-groups/workspace.css";

/*
 * Khối giao diện dùng chung cho nhóm "Bảo vệ & chấm điểm":
 * Xét điều kiện bảo vệ, Hội đồng, Phân công phản biện, Lịch bảo vệ, Chấm điểm phản biện,
 * Chấm điểm hội đồng, Kết quả bảo vệ.
 * Chỉ là phần trình bày: không gọi API, không đổi dữ liệu hay phân quyền.
 * Các khối Card / Field / Notice / Empty giữ nguyên cách gọi của bộ khối cũ để các trang chỉ phải đổi dòng nhập.
 */

export { Button };

/* ───────── Các bước của nhóm ───────── */

export type DefenseStep =
  | "eligibility"
  | "committees"
  | "reviewers"
  | "schedule"
  | "reviewer-grading"
  | "committee-grading"
  | "results";

type Role = "FACULTY" | "LECTURER" | "STUDENT";

const STEPS: Array<{
  key: DefenseStep;
  path: string;
  icon: ReactNode;
  caption: Partial<Record<Role, string>>;
}> = [
  {
    key: "eligibility",
    path: "/defense/eligibility",
    icon: <ClipboardCheck size={22} />,
    caption: {
      FACULTY: "Duyệt ai được bảo vệ",
      LECTURER: "Xem sinh viên đủ điều kiện",
      STUDENT: "Xem bạn đã đủ điều kiện chưa",
    },
  },
  {
    key: "committees",
    path: "/defense/committees",
    icon: <Users size={22} />,
    caption: { FACULTY: "Lập hội đồng, phân sinh viên" },
  },
  {
    key: "reviewers",
    path: "/defense/reviewers",
    icon: <UserCheck size={22} />,
    caption: { FACULTY: "Chọn giảng viên phản biện" },
  },
  {
    key: "schedule",
    path: "/defense/schedule",
    icon: <CalendarDays size={22} />,
    caption: {
      FACULTY: "Xếp lịch, công bố",
      LECTURER: "Xem lịch bảo vệ",
      STUDENT: "Xem lịch bảo vệ của bạn",
    },
  },
  {
    key: "reviewer-grading",
    path: "/defense/reviewer-grading",
    icon: <FileSearch size={22} />,
    caption: {
      FACULTY: "Theo dõi phiếu phản biện",
      LECTURER: "Nhận xét, chấm phản biện",
    },
  },
  {
    key: "committee-grading",
    path: "/defense/committee-grading",
    icon: <ClipboardPenLine size={22} />,
    caption: {
      FACULTY: "Theo dõi số phiếu hội đồng",
      LECTURER: "Chấm điểm trong hội đồng",
    },
  },
  {
    key: "results",
    path: "/defense/results",
    icon: <Award size={22} />,
    caption: {
      FACULTY: "Chốt và công bố điểm",
      LECTURER: "Xem, xác nhận kết quả",
      STUDENT: "Xem kết quả bảo vệ",
    },
  },
];

const ROLE_ORDER: Role[] = ["FACULTY", "LECTURER", "STUDENT"];

/** Vai trò đang xem trang (Giáo vụ > Giảng viên > Sinh viên), dùng để chọn lời hướng dẫn phù hợp. */
export function useDefenseRole() {
  const user = useApiSession();
  const roles = user?.roles ?? [];
  const role = ROLE_ORDER.find((item) => roles.includes(item));
  return {
    user,
    isFaculty: role === "FACULTY",
    isLecturer: role === "LECTURER",
    isStudent: role === "STUDENT",
  };
}

/** Tên nhóm như trên thanh menu: sinh viên thấy "Xét điều kiện & bảo vệ", cán bộ thấy "Bảo vệ & chấm điểm". */
export const defenseGroupLabel = (roles: readonly string[]) =>
  roles.length > 0 && roles.every((role) => role === "STUDENT")
    ? "Xét điều kiện & bảo vệ"
    : "Bảo vệ & chấm điểm";

const withTerm = (path: string, termId?: string) =>
  termId ? `${path}?termId=${encodeURIComponent(termId)}` : path;

/** Các bước theo đúng thứ tự trên menu của vai trò hiện tại; rỗng nếu trang hiện tại không thuộc menu của họ. */
export function defenseStages(
  current: DefenseStep,
  user: Pick<Account, "roles" | "permissions"> | null | undefined,
  termId?: string,
): Stage[] {
  if (!user?.roles) return [];
  const visible = navigationRoutes(user, AUTH_API).filter((route) =>
    route.path.startsWith("/defense/"),
  );
  const role = ROLE_ORDER.find((item) => user.roles.includes(item));
  const stages: Stage[] = [];
  for (const step of STEPS) {
    const route = visible.find((item) => item.path === step.path);
    if (!route) continue;
    const isCurrent = step.key === current;
    const caption = role ? step.caption[role] : undefined;
    stages.push({
      key: step.key,
      title: routeTitle(route, user),
      icon: step.icon,
      state: isCurrent ? "current" : "upcoming",
      stateLabel: isCurrent ? "Bạn đang ở đây" : caption,
      hint: caption,
      to: isCurrent ? undefined : withTerm(step.path, termId),
    });
  }
  return stages.some((stage) => stage.state === "current") ? stages : [];
}

export function DefenseSteps({
  current,
  termId,
}: {
  current: DefenseStep;
  termId?: string;
}) {
  const user = useApiSession();
  const stages = defenseStages(current, user, termId);
  if (stages.length < 2) return null;
  return <StageStepper stages={stages} label="Quy trình bảo vệ và chấm điểm" />;
}

/* ───────── Khung trang ───────── */

/**
 * Khung chung của mọi trang trong nhóm: tên nhóm, tiêu đề (luôn có đúng một h1 kể cả khi đang tải / lỗi),
 * một câu mô tả và thanh các bước. Trang nằm ngoài khung nhóm nên tự bọc .workflow-content.
 */
export function DefensePage({
  step,
  title,
  description,
  termId,
  children,
}: {
  step: DefenseStep;
  title: string;
  description?: ReactNode;
  termId?: string;
  children: ReactNode;
}) {
  const user = useApiSession();
  return (
    <div className="workflow-content">
      <div className="wf-page">
        <header className="workflow-page-heading">
          <span className="workflow-eyebrow">
            {defenseGroupLabel(user?.roles ?? [])}
          </span>
          <h1>{title}</h1>
          {description && <p>{description}</p>}
        </header>
        <DefenseSteps current={step} termId={termId} />
        <div className="wd-page dfn-page">{children}</div>
      </div>
    </div>
  );
}

/** Hướng dẫn nhanh cho người mới: mở sẵn, bấm vào tiêu đề để thu gọn. */
export function Guide({
  title = "Hướng dẫn nhanh",
  children,
}: {
  title?: string;
  children: ReactNode;
}) {
  return (
    <details className="dfn-guide" open>
      <summary>
        <Lightbulb size={16} aria-hidden="true" />
        {title}
      </summary>
      <div className="dfn-guide-body">{children}</div>
    </details>
  );
}

/* ───────── Thẻ, ô nhập, thông báo ───────── */

/** Thẻ nội dung; có `title` thì có đầu thẻ, không thì chỉ là khung chứa. */
export function Card({
  title,
  description,
  action,
  tone,
  className = "",
  children,
}: {
  title?: string;
  description?: ReactNode;
  action?: ReactNode;
  tone?: "default" | "warn" | "success";
  className?: string;
  children: ReactNode;
}) {
  if (title)
    return (
      <Section
        title={title}
        description={description}
        aside={action}
        tone={tone}
        className={`dfn-card ${className}`}
      >
        {children}
      </Section>
    );
  return (
    <section className={`wd-card dfn-card ${className}`}>
      <div className="wd-card-body">{children}</div>
    </section>
  );
}

export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: ReactNode;
  error?: string;
  children: ReactNode;
}) {
  return (
    <FormField label={label} hint={hint}>
      {children}
      {error && <small className="wg-field-error">{error}</small>}
    </FormField>
  );
}

const NOTICE_ICON = {
  info: <Info size={18} />,
  success: <CheckCircle2 size={18} />,
  warning: <AlertTriangle size={18} />,
  danger: <AlertCircle size={18} />,
};

export function Notice({
  children,
  tone = "info",
  title,
}: {
  children: ReactNode;
  tone?: "info" | "warning" | "success" | "danger";
  title?: ReactNode;
}) {
  return (
    <Callout
      tone={tone === "warning" ? "warn" : tone}
      icon={NOTICE_ICON[tone]}
      title={title}
    >
      {children}
    </Callout>
  );
}

/** Danh sách lý do chưa thao tác được; mã kỹ thuật được dịch bằng `translate`. Không hiện gì nếu không có lý do. */
export function Reasons({
  values,
  translate,
  title = "Cần lưu ý",
  tone = "warn",
}: {
  values: readonly string[];
  translate: (code: string) => string;
  title?: string;
  tone?: "info" | "warn";
}) {
  const unique = [...new Set(values.map(translate))];
  if (!unique.length) return null;
  return (
    <Callout tone={tone} icon={<AlertTriangle size={18} />} title={title}>
      {unique.length === 1 ? (
        unique[0]
      ) : (
        <ul>
          {unique.map((text) => (
            <li key={text}>{text}</li>
          ))}
        </ul>
      )}
    </Callout>
  );
}

export function Empty({
  title = "Chưa có dữ liệu",
  description = "Dữ liệu sẽ xuất hiện khi có hồ sơ phù hợp với bộ lọc.",
  action,
}: {
  title?: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <WorkflowEmpty title={title} description={description} actions={action} />
  );
}

/** Đang tải: dòng chữ rõ ràng và khung chờ, thay cho thông báo trống trơn. */
export function Loading({ text }: { text: string }) {
  return (
    <div role="status" aria-busy="true" className="wf-loading">
      <p>{text}</p>
      <div className="wf-skeleton" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
    </div>
  );
}

/* ───────── Bộ lọc, danh sách, bảng ───────── */

/** Khung bộ lọc có tiêu đề: chọn đợt, tìm kiếm, lọc theo trạng thái. */
export function FilterPanel({
  title = "Chọn đợt và bộ lọc",
  description,
  badge,
  children,
}: {
  title?: string;
  description?: ReactNode;
  badge?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="rg-panel" aria-label={title}>
      <PanelHead title={title} description={description} badge={badge} />
      <Toolbar>{children}</Toolbar>
    </section>
  );
}

export { ToolbarField };

type TermOption = { id: string; code?: string; name: string };

/** Ô "Đợt đồ án" luôn nằm đầu bộ lọc. Giữ nhãn "mã — tên" như trước. */
export function TermSelect({
  value,
  terms,
  onChange,
  disabled,
}: {
  value: string;
  terms?: readonly TermOption[];
  onChange: (termId: string) => void;
  disabled?: boolean;
}) {
  return (
    <ToolbarField label="Đợt đồ án" grow>
      <select
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">Chọn đợt</option>
        {terms?.map((t) => (
          <option key={t.id} value={t.id}>
            {t.code ? `${t.code} — ${t.name}` : t.name}
          </option>
        ))}
      </select>
    </ToolbarField>
  );
}

/** Khung danh sách: tiêu đề, mô tả ngắn, số lượng và phần thân có khoảng cách đều. */
export function ListPanel({
  title,
  description,
  badge,
  children,
}: {
  title: string;
  description?: ReactNode;
  badge?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="rg-panel" aria-label={title}>
      <PanelHead title={title} description={description} badge={badge} />
      <div className="wg-panel-body">{children}</div>
    </section>
  );
}

/** Phân trang theo số bản ghi: chỉ hiện khi có hơn một trang. */
export function ListPager({
  page,
  limit,
  total,
  noun,
  onChange,
}: {
  page: number;
  limit: number;
  total: number;
  noun: string;
  onChange: (page: number) => void;
}) {
  return (
    <Pager
      page={page}
      totalPages={Math.max(1, Math.ceil(total / limit))}
      total={total}
      noun={noun}
      onChange={onChange}
    />
  );
}

/** Bảng dữ liệu; trên điện thoại tự chuyển thành các thẻ (mỗi ô cần thuộc tính data-label). */
export function Table({
  children,
  label,
}: {
  children: ReactNode;
  label?: string;
}) {
  return (
    <div className="wg-table-wrap">
      <table className="wg-table responsive-table" aria-label={label}>
        {children}
      </table>
    </div>
  );
}

/** Hàng nút thao tác. */
export function Actions({ children }: { children: ReactNode }) {
  return <div className="dfn-actions">{children}</div>;
}

/* ───────── Nhãn trạng thái ───────── */

const TONES: Record<string, Tone> = {
  FINALIZED: "success",
  PUBLISHED: "success",
  CONFIRMED: "success",
  QUALIFIED: "success",
  ELIGIBLE: "success",
  FEASIBLE: "success",
  VERIFIED: "success",
  PASS: "success",
  DRAFT: "info",
  REVIEWED: "info",
  DECIDED: "info",
  READY: "info",
  AWAITING_CONFIRMATION: "info",
  ELIGIBILITY_REVIEWED: "info",
  ELIGIBILITY_DECIDED: "info",
  STALE: "warn",
  LEGACY_UNVERIFIED: "warn",
  PENDING: "warn",
  MISSING: "warn",
  UNVERIFIED: "warn",
  DEFERRED: "warn",
  INCOMPLETE: "warn",
  SEARCH_LIMIT: "warn",
  NEGATIVE: "danger",
  INELIGIBLE: "danger",
  REJECTED: "danger",
  FAIL: "danger",
  UNSAT: "danger",
  BLOCKED: "danger",
};

export const stateTone = (state?: string | null): Tone =>
  (state && TONES[state]) || "neutral";

/** Nhãn trạng thái có màu; chữ hiển thị do trang truyền vào để giữ nguyên cách gọi tiếng Việt. */
export function StatePill({
  state,
  children,
}: {
  state?: string | null;
  children: ReactNode;
}) {
  return <Pill tone={stateTone(state)}>{children}</Pill>;
}

/* ───────── Ô chọn dạng thẻ ───────── */

/** Ô tích chọn dạng thẻ: dễ bấm trên điện thoại, thẻ được chọn có viền màu. */
export function CheckOption({
  checked,
  disabled,
  onChange,
  ariaLabel,
  children,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
  ariaLabel?: string;
  children: ReactNode;
}) {
  return (
    <label className={`dfn-check${disabled ? " is-disabled" : ""}`}>
      <input
        type="checkbox"
        aria-label={ariaLabel}
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="dfn-check-body">{children}</span>
    </label>
  );
}

/* ───────── Cuộn tới phần chi tiết vừa mở ───────── */

/**
 * Bọc phần chi tiết của dòng vừa chọn: khi xuất hiện thì cuộn tới, để người dùng không phải tự tìm
 * xem "Xem hồ sơ" đã mở ra ở đâu. Đặt `key` theo mã dòng để cuộn lại khi chọn dòng khác.
 */
export function Anchored({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  }, []);
  return (
    <div className="dfn-anchor" ref={ref}>
      {children}
    </div>
  );
}
