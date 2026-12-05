import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  CalendarClock,
  Check,
  ClipboardCheck,
  FilePenLine,
  FolderCheck,
  Inbox,
  SearchX,
  Users,
} from "lucide-react";
import type { ProposalReviewSummary } from "@doan/shared";
import {
  canAccessRoute,
  routeManifest,
  routeTitle,
} from "../../app/router/route-manifest";
import { AUTH_API } from "../../shared/api/api-session";
import { Badge, Notice } from "../../shared/components/kit";
import {
  StageStepper,
  type Stage,
} from "../../shared/components/stage-stepper";
import type { Role } from "../../shared/data/types";
import { useWorkspace } from "../../shared/hooks/use-workspace";
import { reviewStatusLabel } from "../proposal-reviews/components";

/*
 * Các khối dùng chung cho nhóm "Đề cương & xét duyệt" (Nhóm duyệt, Xét duyệt, Tra cứu đề cương, Chốt hồ sơ).
 * Chỉ là phần trình bày: không gọi API, không đổi dữ liệu hay phân quyền.
 */

/** Chọn nội dung theo vai trò đầu tiên của người dùng có trong bảng (cùng cách chọn như tiêu đề trang). */
function byRole<T>(
  roles: readonly Role[],
  table: Partial<Record<Role, T>>,
): T | undefined {
  const role = roles.find((item) => table[item] !== undefined);
  return role ? table[role] : undefined;
}

const withTerm = (path: string, termId?: string) =>
  termId ? `${path}?termId=${encodeURIComponent(termId)}` : path;

function canOpen(
  path: string,
  user: { roles: Role[]; permissions?: string[] },
): boolean {
  const route = routeManifest.find((item) => item.path === path);
  return !!route && canAccessRoute(route, user, AUTH_API);
}

/* ───────── Thanh quy trình ───────── */

export type FlowStep = "groups" | "proposal" | "reviews" | "dossier";

const FLOW: Array<{
  key: FlowStep;
  path: string;
  icon: ReactNode;
  caption: Partial<Record<Role, string>>;
  hint: Partial<Record<Role, string>>;
}> = [
  {
    key: "groups",
    path: "/topic/review-groups",
    icon: <Users size={22} />,
    caption: {
      FACULTY: "Lập nhóm giảng viên duyệt",
      LECTURER: "Nhóm bạn tham gia duyệt",
    },
    hint: {
      FACULTY: "Tổ chức nhóm giảng viên duyệt đề cương theo đợt và bộ môn.",
      LECTURER: "Xem nhóm duyệt bạn tham gia và các thành viên.",
    },
  },
  {
    key: "proposal",
    path: "/topic/proposal",
    icon: <FilePenLine size={22} />,
    caption: {
      FACULTY: "Sinh viên soạn và nộp",
      LECTURER: "Đề cương của sinh viên",
      STUDENT: "Soạn và nộp đề cương",
    },
    hint: {
      FACULTY: "Sinh viên soạn và nộp đề cương; bạn tra cứu nội dung và lịch sử phiên bản.",
      LECTURER: "Xem đề cương của sinh viên trong phạm vi hướng dẫn hoặc xét duyệt.",
      STUDENT: "Soạn đề cương, lưu phiên bản và gửi duyệt.",
    },
  },
  {
    key: "reviews",
    path: "/topic/reviews",
    icon: <ClipboardCheck size={22} />,
    caption: {
      FACULTY: "Phân công, theo dõi kết quả",
      LECTURER: "Nhận xét và kết luận",
      STUDENT: "Xem kết quả và nhận xét",
    },
    hint: {
      FACULTY: "Giao hồ sơ cho nhóm duyệt và theo dõi nhận xét, kết luận.",
      LECTURER: "Đọc đề cương, ghi nhận xét và kết luận trong vòng được giao.",
      STUDENT: "Xem kết quả xét duyệt và sửa lại đề cương nếu được yêu cầu.",
    },
  },
  {
    key: "dossier",
    path: "/topic/dossier",
    icon: <FolderCheck size={22} />,
    caption: {
      FACULTY: "Chốt hồ sơ, nhận bản giấy",
      LECTURER: "Tra cứu hồ sơ đã chốt",
      STUDENT: "Tải PDF, in, ký, nộp Khoa",
    },
    hint: {
      FACULTY: "Chốt bản đã duyệt, tạo PDF và xác nhận đã nhận bản giấy.",
      LECTURER: "Tra cứu hồ sơ chính thức của sinh viên trong phạm vi phụ trách.",
      STUDENT: "Tải bản PDF chính thức để in, ký và nộp cho Khoa.",
    },
  },
];

/** Các bước của nhóm chức năng theo thứ tự thực hiện; chỉ hiện bước mà vai trò hiện tại được mở. */
export function flowStages(
  current: FlowStep,
  user: { roles: Role[]; permissions?: string[] },
  termId?: string,
): Stage[] {
  const stages: Stage[] = [];
  for (const step of FLOW) {
    const route = routeManifest.find((item) => item.path === step.path);
    if (!route || !canAccessRoute(route, user, AUTH_API)) continue;
    const isCurrent = step.key === current;
    stages.push({
      key: step.key,
      title: routeTitle(route, user),
      icon: step.icon,
      state: isCurrent ? "current" : "upcoming",
      stateLabel: isCurrent ? "Bạn đang ở đây" : byRole(user.roles, step.caption),
      hint: byRole(user.roles, step.hint),
      to: isCurrent ? undefined : withTerm(step.path, termId),
    });
  }
  return stages;
}

export function WorkflowSteps({
  current,
  termId,
}: {
  current: FlowStep;
  termId?: string;
}) {
  const { user } = useWorkspace();
  const stages = flowStages(current, user, termId);
  if (stages.length < 2) return null;
  return (
    <StageStepper stages={stages} label="Quy trình đề cương và xét duyệt" />
  );
}

/* ───────── Nhãn trạng thái, thẻ hồ sơ ───────── */

const STATUS_TONE: Record<string, string> = {
  SUBMITTED: "SUBMITTED",
  UNDER_REVIEW: "PENDING",
  REVISION_REQUESTED: "REVISION",
  REVISION_REQUIRED: "REVISION",
  APPROVED: "APPROVED",
  DRAFT: "DRAFT",
  REJECTED: "REJECTED",
};

export function ProposalStatusBadge({ status }: { status: string }) {
  return (
    <Badge value={STATUS_TONE[status] ?? "neutral"}>
      {reviewStatusLabel(status)}
    </Badge>
  );
}

/** Hai chữ cái cuối của họ tên (Nguyễn Văn An → VA), dùng làm ảnh đại diện nhỏ. */
export function initials(name: string) {
  return (
    name
      .split(" ")
      .filter(Boolean)
      .slice(-2)
      .map((part) => part[0])
      .join("")
      .toUpperCase() || "?"
  );
}

export function ProposalList({
  items,
  to,
  actionLabel,
}: {
  items: ProposalReviewSummary[];
  to: (id: string) => string;
  actionLabel: string;
}) {
  return (
    <ul className="wf-list">
      {items.map((p) => (
        <li className="wf-item" key={p.id}>
          <span className="wf-item-avatar" aria-hidden="true">
            {initials(p.studentName)}
          </span>
          <div className="wf-item-main">
            <h2 className="wf-item-title">{p.title}</h2>
            <p className="wf-item-meta">
              {p.studentName} · {p.studentCode}
            </p>
            <p className="wf-item-meta">
              {p.departmentName ?? "Chưa xác định bộ môn"}
              {p.groupName ? ` · ${p.groupName}` : ""}
            </p>
          </div>
          <div className="wf-item-side">
            <ProposalStatusBadge status={p.status} />
            {p.versionNumber ? (
              <span className="wf-version" title="Phiên bản đang xét">
                v{p.versionNumber}
              </span>
            ) : null}
          </div>
          <Link className="btn btn-secondary wf-item-action" to={to(p.id)}>
            {actionLabel}
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

/* ───────── Lọc nhanh ───────── */

/** Các nút lọc nhanh theo trạng thái đề cương (khớp với tham số `status` của danh sách đề cương). */
export const PROPOSAL_STATUS_CHIPS = [
  { value: "", label: "Tất cả" },
  { value: "SUBMITTED", label: "Chờ duyệt" },
  { value: "UNDER_REVIEW", label: "Đang duyệt" },
  { value: "REVISION_REQUESTED", label: "Yêu cầu sửa" },
  { value: "APPROVED", label: "Đã duyệt" },
];

export function FilterChips({
  label,
  options,
  value,
  onChange,
  toggle,
}: {
  label: string;
  options: Array<{ value: string; label: string }>;
  value: string;
  onChange: (value: string) => void;
  /** Công tắc phụ (bật/tắt), hiện sau một vạch ngăn, ví dụ "Chỉ hồ sơ chưa có vòng đang hoạt động". */
  toggle?: {
    label: string;
    pressed: boolean;
    onChange: (pressed: boolean) => void;
  };
}) {
  return (
    <div className="wf-chips" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          type="button"
          key={option.value || "all"}
          className={`wf-chip ${option.value === value ? "is-active" : ""}`}
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
      {toggle && (
        <button
          type="button"
          className={`wf-chip wf-chip-toggle ${toggle.pressed ? "is-active" : ""}`}
          aria-pressed={toggle.pressed}
          onClick={() => toggle.onChange(!toggle.pressed)}
        >
          {toggle.pressed && <Check size={14} aria-hidden="true" />}
          {toggle.label}
        </button>
      )}
    </div>
  );
}

/* ───────── Giai đoạn xét duyệt ───────── */

export type ReviewPhase = {
  startsAt: string;
  endsAt: string;
  isLocked: boolean;
};

export function reviewPhaseState(
  phase: ReviewPhase,
  now = Date.now(),
): { tone: "success" | "warning" | "danger"; label: string } {
  if (phase.isLocked) return { tone: "danger", label: "Đã khóa" };
  if (now < Date.parse(phase.startsAt))
    return { tone: "warning", label: "Chưa đến ngày mở" };
  if (now > Date.parse(phase.endsAt))
    return { tone: "warning", label: "Đã hết hạn" };
  return { tone: "success", label: "Đang mở" };
}

export const formatVietnamTime = (value: string) =>
  new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(value));

const PHASE_BADGE = {
  success: "APPROVED",
  warning: "PENDING",
  danger: "REJECTED",
} as const;

export function ReviewPhaseCard({
  phase,
  termId,
}: {
  phase: ReviewPhase | null;
  termId?: string;
}) {
  const { user } = useWorkspace();
  if (!phase) {
    const setup = !!termId && canOpen("/terms/:id/phases", user);
    return (
      <div className="wf-block">
        <Notice tone="warning">
          <strong>Chưa mở giai đoạn Xét duyệt đề cương cho đợt này.</strong>{" "}
          Hệ thống chưa cho ghi phân công hoặc kết luận khi giai đoạn chưa được
          thiết lập.{" "}
          {setup ? (
            <Link className="wf-inline-link" to={`/terms/${termId}/phases`}>
              Thiết lập giai đoạn
            </Link>
          ) : (
            "Hãy liên hệ Giáo vụ Khoa."
          )}
        </Notice>
      </div>
    );
  }
  const state = reviewPhaseState(phase);
  return (
    <section className="wf-phase wf-block" aria-label="Giai đoạn xét duyệt">
      <span className="wf-phase-icon" aria-hidden="true">
        <CalendarClock size={22} />
      </span>
      <div className="wf-phase-body">
        <strong>Giai đoạn xét duyệt đề cương</strong>
        <small>
          Từ {formatVietnamTime(phase.startsAt)} đến{" "}
          {formatVietnamTime(phase.endsAt)} (giờ Việt Nam)
        </small>
      </div>
      <Badge value={PHASE_BADGE[state.tone]}>{state.label}</Badge>
    </section>
  );
}

/* ───────── Khung trống có hướng dẫn ───────── */

export type CheckItem = {
  state: "ok" | "todo" | "info";
  title: string;
  detail?: ReactNode;
  to?: string;
  linkLabel?: string;
};

export function WorkflowEmpty({
  icon,
  title,
  description,
  checks,
  actions,
}: {
  icon?: ReactNode;
  title: string;
  description?: ReactNode;
  checks?: CheckItem[];
  actions?: ReactNode;
}) {
  return (
    <section className="wf-empty">
      <span className="wf-empty-icon" aria-hidden="true">
        {icon ?? <Inbox size={30} />}
      </span>
      <h2>{title}</h2>
      {description && <p className="wf-empty-text">{description}</p>}
      {checks && checks.length > 0 && (
        <ol className="wf-checks" aria-label="Việc cần chuẩn bị">
          {checks.map((item, index) => (
            <li className={`wf-check wf-check-${item.state}`} key={item.title}>
              <span className="wf-check-mark" aria-hidden="true">
                {item.state === "ok" ? <Check size={15} /> : index + 1}
              </span>
              <span className="wf-check-body">
                <strong>{item.title}</strong>
                {item.detail && <small>{item.detail}</small>}
              </span>
              {item.to && (
                <Link className="wf-check-link" to={item.to}>
                  {item.linkLabel ?? "Mở"}
                  <ArrowRight size={14} aria-hidden="true" />
                </Link>
              )}
            </li>
          ))}
        </ol>
      )}
      {actions && <div className="wf-empty-actions">{actions}</div>}
    </section>
  );
}

export type EmptyPage = "groups" | "reviews" | "proposal" | "dossier";
export type EmptyReason = "no-term" | "no-data" | "filtered";

/** Cho biết vì sao danh sách trống: chưa có đợt, bộ lọc quá chặt, hay đơn giản là chưa có dữ liệu. */
export function emptyReason(
  termId: string,
  filtersActive: boolean,
): EmptyReason {
  if (!termId) return "no-term";
  return filtersActive ? "filtered" : "no-data";
}

const linkBtn = (to: string, label: string, primary = false) => (
  <Link
    key={to + label}
    className={`btn ${primary ? "btn-primary" : "btn-secondary"}`}
    to={to}
  >
    {label}
    <ArrowRight size={16} aria-hidden="true" />
  </Link>
);

/**
 * Nội dung hiện ở chỗ danh sách trống, theo trang, vai trò và lý do trống.
 * Luôn nói rõ "vì sao chưa có gì" và "làm gì tiếp theo", thay cho một dòng "không có dữ liệu".
 */
export function WorkflowEmptyView({
  page,
  reason,
  termId = "",
  onClearFilters,
  createGroup,
}: {
  page: EmptyPage;
  reason: EmptyReason;
  termId?: string;
  onClearFilters?: () => void;
  /** Chỉ trang Nhóm duyệt: đợt có đang cho tạo nhóm hay không (kèm tên trạng thái hiện tại). */
  createGroup?: { allowed: boolean; statusLabel?: string };
}) {
  const { user } = useWorkspace();
  const roles = user.roles;
  const isFaculty = roles.includes("FACULTY");
  const isLecturer = !isFaculty && roles.includes("LECTURER");
  const noun = page === "groups" ? "nhóm" : "hồ sơ";

  if (reason === "no-term")
    return (
      <WorkflowEmpty
        icon={<CalendarClock size={30} />}
        title="Chưa chọn được đợt đồ án"
        description={
          <>
            Chưa có đợt nào trong phạm vi tài khoản của bạn nên chưa có {noun}{" "}
            để hiển thị. Khi có đợt, danh sách sẽ tự hiện ở đây.
          </>
        }
        actions={
          isFaculty && canOpen("/terms", user)
            ? linkBtn("/terms", "Xem kỳ học & đợt đồ án")
            : undefined
        }
      />
    );

  if (reason === "filtered")
    return (
      <WorkflowEmpty
        icon={<SearchX size={30} />}
        title={`Không có ${noun} nào khớp bộ lọc`}
        description="Thử bỏ bớt điều kiện lọc hoặc tìm bằng từ khóa khác."
        actions={
          onClearFilters ? (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClearFilters}
            >
              Xóa bộ lọc
            </button>
          ) : undefined
        }
      />
    );

  if (page === "groups") {
    if (!isFaculty)
      return (
        <WorkflowEmpty
          icon={<Users size={30} />}
          title="Bạn chưa thuộc nhóm duyệt nào"
          description="Giáo vụ sẽ thêm bạn vào nhóm duyệt của bộ môn. Khi đó các đề cương được giao cho nhóm sẽ hiện ở mục xét duyệt để bạn đọc, nhận xét và kết luận."
          actions={linkBtn(withTerm("/topic/reviews", termId), "Xem đề cương cần xét duyệt")}
        />
      );
    return (
      <WorkflowEmpty
        icon={<Users size={30} />}
        title="Chưa có nhóm duyệt nào trong đợt này"
        description="Nhóm duyệt gồm các giảng viên cùng bộ môn, cùng đọc và kết luận đề cương của sinh viên. Cần có ít nhất một nhóm thì mới giao được hồ sơ."
        checks={[
          { state: "info", title: "Tạo nhóm cho từng bộ môn", detail: "Đặt tên nhóm và chọn bộ môn phụ trách." },
          { state: "info", title: "Thêm giảng viên vào nhóm", detail: "Mỗi nhóm nên có từ hai giảng viên trở lên." },
          {
            state: "info",
            title: "Giao hồ sơ cho nhóm",
            detail: "Làm ở bước Phân công & xét duyệt, khi sinh viên đã nộp đề cương.",
            to: withTerm("/topic/reviews", termId),
            linkLabel: "Mở bước này",
          },
        ]}
        actions={
          createGroup?.allowed ? (
            linkBtn(withTerm("/topic/review-groups/new", termId), "Tạo nhóm duyệt đầu tiên", true)
          ) : createGroup ? (
            <small className="wf-empty-note">
              Chỉ tạo được nhóm khi đợt ở trạng thái Bản nháp, Đóng đăng ký hoặc
              Đang thực hiện
              {createGroup.statusLabel ? ` (hiện tại: ${createGroup.statusLabel})` : ""}.
            </small>
          ) : undefined
        }
      />
    );
  }

  if (page === "reviews") {
    if (isFaculty)
      return (
        <WorkflowEmpty
          icon={<ClipboardCheck size={30} />}
          title="Chưa có hồ sơ đề cương nào để xét duyệt"
          description="Hồ sơ xuất hiện ở đây ngay khi sinh viên nộp đề cương. Trong lúc chờ, bạn có thể chuẩn bị trước các việc sau."
          checks={[
            {
              state: "info",
              title: "Lập nhóm duyệt cho từng bộ môn",
              detail: "Mỗi hồ sơ cần được giao cho một nhóm giảng viên.",
              to: withTerm("/topic/review-groups", termId),
              linkLabel: "Mở nhóm duyệt",
            },
            {
              state: "info",
              title: "Sinh viên đã có GVHD và thống nhất đề tài",
              detail: "Sinh viên chỉ nộp được đề cương sau khi GVHD xác nhận đề tài.",
              ...(canOpen("/registration/assignment", user)
                ? { to: "/registration/assignment", linkLabel: "Xem phân công GVHD" }
                : {}),
            },
            {
              state: "info",
              title: "Sinh viên soạn và nộp đề cương",
              detail: "Bạn có thể tra cứu đề cương đã nộp theo từng sinh viên.",
              to: withTerm("/topic/proposal", termId),
              linkLabel: "Tra cứu đề cương",
            },
          ]}
        />
      );
    if (isLecturer)
      return (
        <WorkflowEmpty
          icon={<ClipboardCheck size={30} />}
          title="Chưa có đề cương nào được giao cho bạn"
          description="Khi Giáo vụ giao đề cương cho nhóm duyệt có bạn, hồ sơ sẽ hiện ở đây để bạn đọc, nhận xét và đưa ra kết luận."
          actions={linkBtn(withTerm("/topic/review-groups", termId), "Xem nhóm duyệt của tôi")}
        />
      );
    return (
      <WorkflowEmpty
        icon={<ClipboardCheck size={30} />}
        title="Bạn chưa có đề cương nào đang chờ xét duyệt"
        description="Sau khi bạn nộp đề cương, kết quả và nhận xét của nhóm duyệt sẽ hiện ở đây."
        checks={[
          {
            state: "info",
            title: "GVHD xác nhận đề tài",
            detail: "Cần có trước khi nộp đề cương.",
            to: "/topic/my",
            linkLabel: "Thống nhất đề tài",
          },
          {
            state: "info",
            title: "Soạn và nộp đề cương",
            detail: "Lưu bản nháp thường xuyên, nộp khi đã đầy đủ.",
            to: withTerm("/topic/proposal", termId),
            linkLabel: "Đề cương của tôi",
          },
          {
            state: "info",
            title: "Chờ nhóm duyệt kết luận",
            detail: "Nếu được yêu cầu sửa, bạn chỉnh theo nhận xét rồi nộp lại.",
          },
        ]}
      />
    );
  }

  if (page === "proposal") {
    if (isFaculty)
      return (
        <WorkflowEmpty
          icon={<FilePenLine size={30} />}
          title="Chưa có đề cương nào trong đợt này"
          description="Sinh viên chỉ soạn và nộp được đề cương sau khi đã có GVHD và GVHD xác nhận đề tài."
          actions={
            canOpen("/registration/assignment", user)
              ? linkBtn("/registration/assignment", "Xem phân công GVHD")
              : undefined
          }
        />
      );
    if (isLecturer)
      return (
        <WorkflowEmpty
          icon={<FilePenLine size={30} />}
          title="Chưa có đề cương của sinh viên bạn phụ trách"
          description="Đề cương hiện ở đây khi sinh viên bạn hướng dẫn hoặc được giao duyệt đã soạn và nộp."
          actions={linkBtn("/topic/my", "Thống nhất đề tài với sinh viên")}
        />
      );
    return (
      <WorkflowEmpty
        icon={<FilePenLine size={30} />}
        title="Bạn chưa có đề cương"
        description="Đề cương chỉ mở để soạn sau khi GVHD đã xác nhận đề tài của bạn."
        actions={linkBtn("/topic/my", "Đi tới Thống nhất đề tài", true)}
      />
    );
  }

  if (isFaculty)
    return (
      <WorkflowEmpty
        icon={<FolderCheck size={30} />}
        title="Chưa có hồ sơ nào để chốt"
        description="Hồ sơ chốt được sau khi đề cương đã được nhóm duyệt kết luận “Đã duyệt”. Sau đó bạn tạo PDF và xác nhận khi nhận bản giấy từ sinh viên."
        actions={linkBtn(withTerm("/topic/reviews", termId), "Mở Phân công & xét duyệt")}
      />
    );
  if (isLecturer)
    return (
      <WorkflowEmpty
        icon={<FolderCheck size={30} />}
        title="Chưa có hồ sơ nào để tra cứu"
        description="Hồ sơ chính thức của sinh viên trong phạm vi phụ trách sẽ hiện ở đây sau khi Khoa chốt."
        actions={linkBtn(withTerm("/topic/proposal", termId), "Xem đề cương sinh viên")}
      />
    );
  return (
    <WorkflowEmpty
      icon={<FolderCheck size={30} />}
      title="Bạn chưa có hồ sơ chính thức"
      description="Hồ sơ được tạo sau khi đề cương của bạn được duyệt và Khoa chốt. Khi đó bạn tải PDF, in, ký và nộp bản giấy cho Khoa."
      actions={linkBtn(withTerm("/topic/reviews", termId), "Xem kết quả xét duyệt")}
    />
  );
}
