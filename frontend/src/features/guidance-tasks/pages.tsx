import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  CheckCheck,
  CheckCircle2,
  ClipboardList,
  History,
  Info,
  ListChecks,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Save,
  Target,
} from "lucide-react";
import { WorkflowHeading } from "../review-groups/workflow-heading";
import { FilterBar } from "../../shared/components/filter-bar";
import { useRecordTerm } from "../../shared/hooks/use-record-term";
import React, { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  GuidancePlanCreateSchema,
  GuidancePlanUpdateSchema,
  GuidancePlanResumeSchema,
  GuidanceTaskProgressSchema,
  GuidanceTaskCancelSchema,
} from "@doan/shared";
import type {
  GuidanceContext,
  GuidanceTaskView,
  GuidanceTaskCreate,
  GuidanceTaskUpdate,
  GuidancePlanView,
  GuidanceTaskQuery,
} from "@doan/shared";
import { guidanceApi as api } from "./api";
import { proposalReviewApi } from "../proposal-reviews/api";
import { GuidanceState as ReviewState } from "./components";
import {
  GuidanceTaskForm,
  TaskStatus,
  guidanceStatusLabel,
} from "./components";
import { getErrorMessage } from "../../shared/api/error-message";
import {
  preferredWorkflowTerm,
  useWorkflowTerms,
} from "../../shared/hooks/use-workflow-terms";
import {
  Callout,
  Checklist,
  type CheckItem,
  FormField,
  GuidanceSteps,
  Pager,
  Pill,
  Section,
  TermPicker,
  Toolbar,
  ToolbarField,
  dueHint,
  formatDate,
  formatDateTime,
  readinessText,
  statusTone,
  useGuidanceRole,
  type Tone,
} from "../review-groups/guidance-ui";
import {
  FilteredEmpty,
  LinkButton,
  NoTermEmpty,
  PanelHead,
  PendingHero,
  ReadinessCallout,
} from "../review-groups/guidance-views";
import {
  DetailBack,
  DetailHero,
  EmptyNote,
  NextStep,
  TechDetails,
  Timeline,
} from "../review-groups/workflow-detail";
import { WorkflowEmpty, initials } from "../review-groups/workflow-ui";

const issue = (e: unknown) =>
  e ? getErrorMessage(e, "Không thể xử lý kế hoạch/nhiệm vụ.") : undefined;

/** Nhiệm vụ còn việc phải làm: lúc này hạn nộp còn ý nghĩa. */
const OPEN_STATES = new Set(["TODO", "IN_PROGRESS", "REVISION_REQUESTED"]);

const reviewResultLabel: Record<string, { label: string; tone: Tone }> = {
  PASS: { label: "Đạt", tone: "success" },
  FAIL: { label: "Không đạt", tone: "danger" },
  REVISION_REQUIRED: { label: "Cần sửa", tone: "warn" },
};

const priorityLabel = (priority?: number) =>
  priority === 1 ? "Cao" : priority === 3 ? "Thấp" : "Bình thường";

const withTerm = (path: string, termId: string) =>
  termId ? `${path}?termId=${encodeURIComponent(termId)}` : path;

function useKey() {
  const saved = useRef(new Map<string, string>());
  return (action: string, input: unknown) => {
    const v = action + JSON.stringify(input);
    if (!saved.current.has(v)) saved.current.set(v, crypto.randomUUID());
    return saved.current.get(v)!;
  };
}
function useRefresh() {
  const client = useQueryClient();
  return () =>
    Promise.all(
      [
        "guidance-context",
        "guidance-tasks",
        "guidance-plan-tasks",
        "weekly-coverage",
        "weekly-summary",
        "guidance-task",
      ].map((k) => client.invalidateQueries({ queryKey: [k] })),
    );
}
function useTerm() {
  const [params, setParams] = useSearchParams(),
    termId = params.get("termId") ?? "",
    terms = useWorkflowTerms("guidance");
  useEffect(() => {
    if (!termId && terms.data?.[0] && !terms.isFetching)
      setParams(
        (prev) => {
          const n = new URLSearchParams(prev);
          n.set("termId", preferredWorkflowTerm(terms.data)!.id);
          return n;
        },
        { replace: true },
      );
  }, [termId, terms.data, terms.isFetching, setParams]);
  return { termId, terms, setParams, search: params.get("search") ?? "" };
}

/** Một đoạn nội dung có số thứ tự (dùng cho yêu cầu của nhiệm vụ). */
function DocBlock({
  no,
  title,
  text,
  empty,
}: {
  no: number;
  title: string;
  text?: string | null;
  empty: string;
}) {
  const value = (text ?? "").trim();
  return (
    <section className="wd-doc-section">
      <h3>
        <span className="wd-doc-no" aria-hidden="true">
          {no}
        </span>
        {title}
      </h3>
      {value ? (
        <div className="wd-doc-text">{text}</div>
      ) : (
        <p className="wd-doc-empty">{empty}</p>
      )}
    </section>
  );
}

/* ═════════ Kế hoạch hướng dẫn: thao tác trên kế hoạch ═════════ */

function PlanActions({
  context: c,
  onSaved,
}: {
  context: GuidanceContext;
  onSaved: () => void;
}) {
  const [description, setDescription] = useState(c.plan?.description ?? ""),
    [reason, setReason] = useState(""),
    [ack, setAck] = useState(false),
    [success, setSuccess] = useState(""),
    key = useKey(),
    initialRevision = useRef(c.plan?.revision ?? 0);
  const mutation = useMutation({
    mutationFn: async (action: "create" | "update" | "resume") => {
      if (action === "create") {
        const input = GuidancePlanCreateSchema.parse({
          finalizationId: c.currentFinalizationId,
          expectedDossierRevision: c.dossierRevision,
          description,
        });
        return api.createPlan(c.proposalId, input, key(action, input));
      }
      if (!c.plan) throw Error("Chưa có kế hoạch.");
      if (action === "update") {
        const input = GuidancePlanUpdateSchema.parse({
          expectedRevision: initialRevision.current,
          description,
          reason,
        });
        return api.updatePlan(c.plan.id, input, key(action, input));
      }
      const input = GuidancePlanResumeSchema.parse({
        expectedRevision: initialRevision.current,
        finalizationId: c.currentFinalizationId,
        expectedDossierRevision: c.dossierRevision,
        acknowledgeRebase: ack,
      });
      return api.resume(c.plan.id, input, key(action, input));
    },
    onSuccess: (plan: GuidancePlanView) => {
      initialRevision.current = plan.revision;
      setSuccess("Đã lưu kế hoạch hướng dẫn.");
      onSaved();
    },
  });
  const canEdit = !!c.plan?.allowedActions.includes("update");
  const canResume = !!c.plan?.allowedActions.includes("resume");
  if (!c.canCreate && !canEdit && !canResume) return null;
  const busy = mutation.isPending;
  return (
    <>
      {canResume && (
        <Section
          tone="warn"
          icon={<RotateCcw size={20} />}
          title="Tiếp tục hướng dẫn"
          description="Kế hoạch đang tạm dừng vì GVHD hoặc bản chốt hồ sơ đã thay đổi. Hãy kiểm tra lại rồi xác nhận để tiếp tục."
        >
          <label className={`wd-confirm${ack ? " is-checked" : ""}`}>
            <input
              type="checkbox"
              checked={ack}
              onChange={(e) => setAck(e.target.checked)}
            />
            <span>
              Tôi xác nhận GVHD, bản chốt và kế hoạch hiện hành để tiếp tục
              hướng dẫn; giữ toàn bộ nhiệm vụ/bài cũ.
            </span>
          </label>
          <div className="wd-actions">
            <button
              disabled={busy || !ack}
              className="btn btn-primary action-with-icon"
              onClick={() => mutation.mutate("resume")}
            >
              <CheckCheck size={16} aria-hidden="true" />
              Xác nhận tiếp tục hướng dẫn
            </button>
          </div>
        </Section>
      )}
      {(c.canCreate || canEdit) && (
        <Section
          icon={<ClipboardList size={20} />}
          title={c.plan ? "Mô tả kế hoạch" : "Lập kế hoạch hướng dẫn"}
          description={
            c.plan
              ? "Sinh viên đọc phần này để biết cách làm việc với bạn. Sửa khi cần và ghi rõ lý do."
              : "Viết vài dòng về mục tiêu và cách làm việc với sinh viên. Sau khi tạo kế hoạch, bạn mới giao được nhiệm vụ."
          }
        >
          <FormField
            label="Mô tả kế hoạch"
            hint="Ví dụ: mục tiêu từng giai đoạn, lịch gặp, cách nộp bài. Không bắt buộc."
          >
            <textarea
              aria-label="Mô tả kế hoạch"
              rows={5}
              value={description}
              maxLength={20000}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded border p-2"
            />
          </FormField>
          {c.canCreate && (
            <div className="wd-actions">
              <button
                disabled={busy}
                className="btn btn-primary action-with-icon"
                onClick={() => mutation.mutate("create")}
              >
                <Plus size={16} aria-hidden="true" />
                Tạo kế hoạch hướng dẫn
              </button>
            </div>
          )}
          {canEdit && (
            <>
              <FormField
                label="Lý do sửa kế hoạch"
                required
                hint="Lý do được lưu vào lịch sử để sinh viên và Khoa đối chiếu."
              >
                <input
                  aria-label="Lý do sửa kế hoạch"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="w-full rounded border p-2"
                />
              </FormField>
              <div className="wd-actions">
                <button
                  disabled={busy || !reason.trim()}
                  className="btn btn-secondary action-with-icon"
                  onClick={() => mutation.mutate("update")}
                >
                  <Save size={16} aria-hidden="true" />
                  Lưu mô tả kế hoạch
                </button>
              </div>
            </>
          )}
        </Section>
      )}
      {mutation.error && (
        <Callout tone="danger" title="Chưa lưu được">
          {issue(mutation.error)}
        </Callout>
      )}
      {success && (
        <Callout
          tone="success"
          role="status"
          icon={<CheckCheck size={18} />}
          title={success}
        />
      )}
    </>
  );
}

/** Thẻ một nhiệm vụ: tên, mốc, hạn và trạng thái; viền trái đổi màu theo mức cần chú ý. */
function taskTone(t: GuidanceTaskView) {
  if (t.status === "COMPLETED") return "is-done";
  if (t.status === "CANCELLED") return "";
  if (t.isOverdue) return "is-overdue";
  if (t.status === "REVISION_REQUESTED") return "is-warn";
  if (t.status === "IN_PROGRESS" || t.status === "SUBMITTED")
    return "is-active";
  return "";
}
/** Lời nhắc hạn còn lại; không hiện khi đã quá hạn (nhãn "Quá hạn" do máy chủ quyết định, đã có ở trạng thái). */
function upcomingHint(t: Pick<GuidanceTaskView, "status" | "isOverdue" | "dueDate">) {
  if (!OPEN_STATES.has(t.status ?? "") || t.isOverdue) return null;
  const hint = dueHint(t.dueDate);
  return hint && hint.tone !== "danger" ? hint : null;
}
function TaskCard({
  task: t,
  showStudent = true,
}: {
  task: GuidanceTaskView;
  showStudent?: boolean;
}) {
  const hint = upcomingHint(t);
  return (
    <li className={`wg-task ${taskTone(t)}`}>
      <div className="wg-task-main">
        <h3 className="wg-task-title">{t.title}</h3>
        <p className="wg-task-meta">
          {showStudent ? `${t.studentName} · ${t.studentCode} · ` : ""}
          {t.periodLabel ?? "Chưa có mốc"}
        </p>
      </div>
      <div className="wg-task-side">
        <TaskStatus task={t} />
        <Link to={`/guidance/tasks/${t.id}`} className="btn btn-secondary">
          Xem nhiệm vụ
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
      <p className="wg-task-foot">
        <span>
          Hạn nộp: <b>{formatDateTime(t.dueDate)}</b> (giờ Việt Nam)
        </span>
        {hint && <Pill tone={hint.tone}>{hint.label}</Pill>}
        {t.kind === "WEEKLY_REPORT" && <Pill tone="info">Báo cáo tuần</Pill>}
      </p>
    </li>
  );
}

/* ═════════ Danh sách kế hoạch ═════════ */

function PlanListEmpty({ isStudent, termId }: { isStudent: boolean; termId: string }) {
  if (isStudent)
    return (
      <WorkflowEmpty
        icon={<ClipboardList size={30} />}
        title="Bạn chưa có kế hoạch hướng dẫn trong đợt này"
        description="Kế hoạch được GVHD lập sau khi đề cương của bạn được duyệt và Khoa chốt hồ sơ. Khi có kế hoạch, nó sẽ hiện ở đây cùng các nhiệm vụ cần làm."
        checks={[
          {
            state: "info",
            title: "Đề cương được duyệt",
            detail: "Nhóm duyệt kết luận Đạt cho đề cương của bạn.",
            to: withTerm("/topic/reviews", termId),
            linkLabel: "Xem kết quả xét duyệt",
          },
          {
            state: "info",
            title: "Khoa chốt hồ sơ chính thức",
            detail: "Hồ sơ được chốt và Khoa nhận bản giấy.",
            to: withTerm("/topic/dossier", termId),
            linkLabel: "Xem hồ sơ của tôi",
          },
          {
            state: "info",
            title: "GVHD lập kế hoạch hướng dẫn",
            detail: "Bạn không cần làm gì ở bước này.",
          },
        ]}
      />
    );
  return (
    <WorkflowEmpty
      icon={<ClipboardList size={30} />}
      title="Chưa có sinh viên nào cần lập kế hoạch trong đợt này"
      description="Kế hoạch hướng dẫn chỉ mở khi đề cương của sinh viên đã được duyệt, Khoa đã chốt hồ sơ và bạn là GVHD của sinh viên đó."
      checks={[
        {
          state: "info",
          title: "Đề cương của sinh viên được duyệt",
          detail: "Nhóm duyệt kết luận Đạt cho đề cương.",
          to: withTerm("/topic/reviews", termId),
          linkLabel: "Xem xét duyệt",
        },
        {
          state: "info",
          title: "Khoa chốt hồ sơ chính thức",
          detail: "Hồ sơ được chốt và nhận bản giấy.",
          to: withTerm("/topic/dossier", termId),
          linkLabel: "Xem hồ sơ",
        },
        {
          state: "info",
          title: "Bạn là GVHD của sinh viên",
          detail: "Giáo vụ phân công GVHD ở bước Đăng ký & phân công.",
        },
      ]}
    />
  );
}

export function GuidancePlanListPage() {
  const { termId, terms, setParams } = useTerm(),
    { isStudent } = useGuidanceRole(),
    [page, setPage] = useState(1);
  const list = useQuery({
    queryKey: ["guidance-proposals", termId, page],
    queryFn: () =>
      proposalReviewApi.list(termId, { page, limit: 20, status: "APPROVED" }),
    enabled: !!termId,
  });
  const waitingForTerm = !termId && (terms.isLoading || !!terms.data?.length);
  return (
    <div className="wf-page">
      <WorkflowHeading path="/guidance/plan" />
      <GuidanceSteps current="plan" termId={termId} />
      <section className="rg-panel mb-5">
        <PanelHead
          title={isStudent ? "Kế hoạch của bạn" : "Sinh viên bạn hướng dẫn"}
          description={
            isStudent
              ? "Chọn đợt rồi mở kế hoạch để xem GVHD giao việc gì và hạn nộp khi nào."
              : "Chọn đợt, rồi mở kế hoạch của từng sinh viên để lập kế hoạch và giao nhiệm vụ."
          }
          badge={
            list.data
              ? `${list.data.total} ${isStudent ? "kế hoạch" : "sinh viên"}`
              : undefined
          }
        />
        <Toolbar>
          <TermPicker
            ariaLabel="Đợt hướng dẫn"
            value={termId}
            terms={terms.data}
            onChange={(id) => {
              setParams({ termId: id });
              setPage(1);
            }}
          />
        </Toolbar>
      </section>
      <ReviewState
        loading={waitingForTerm || terms.isLoading || (!!termId && list.isLoading)}
        error={issue(terms.error || list.error)}
        empty={!termId || !list.data?.data.length}
        emptyView={
          termId ? (
            <PlanListEmpty isStudent={isStudent} termId={termId} />
          ) : (
            <NoTermEmpty noun="kế hoạch" />
          )
        }
      >
        <ul className="wf-list">
          {list.data?.data.map((p) => (
            <li className="wf-item" key={p.id}>
              <span className="wf-item-avatar" aria-hidden="true">
                {initials(p.studentName)}
              </span>
              <div className="wf-item-main">
                <h2 className="wf-item-title">{p.title}</h2>
                <p className="wf-item-meta">
                  {p.studentName} · {p.studentCode}
                </p>
                {p.departmentName && (
                  <p className="wf-item-meta">{p.departmentName}</p>
                )}
              </div>
              <div className="wf-item-side">
                <Pill tone="success">Đề cương đã duyệt</Pill>
              </div>
              <Link
                className="btn btn-secondary wf-item-action"
                to={`/guidance/plan/${p.id}`}
              >
                {isStudent ? "Xem kế hoạch của tôi" : "Mở kế hoạch hướng dẫn"}
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      </ReviewState>
      {list.data && (
        <Pager
          page={page}
          totalPages={list.data.totalPages}
          total={list.data.total}
          noun={isStudent ? "kế hoạch" : "sinh viên"}
          onChange={setPage}
          prevLabel="Trước"
          nextLabel="Sau"
        />
      )}
    </div>
  );
}

/* ═════════ Chi tiết kế hoạch ═════════ */

type Step = {
  tone: "info" | "success" | "warn";
  icon: ReactNode;
  title: string;
  text: string;
};

/** Một câu "việc cần làm tiếp theo" cho người mới, suy ra từ trạng thái kế hoạch. */
function planNextStep(
  c: GuidanceContext,
  isStudent: boolean,
  taskTotal?: number,
): Step | null {
  const plan = c.plan;
  const info = <Info size={20} />;
  const warn = <AlertTriangle size={20} />;
  if (plan?.allowedActions.includes("resume") || plan?.state === "PAUSED")
    return {
      tone: "warn",
      icon: warn,
      title: "Kế hoạch đang tạm dừng",
      text: isStudent
        ? "Bạn chưa cần làm gì. GVHD sẽ xác nhận để tiếp tục hướng dẫn."
        : "Kiểm tra lại GVHD và bản chốt hồ sơ, rồi bấm “Xác nhận tiếp tục hướng dẫn” ở bên dưới.",
    };
  if (!plan) {
    if (c.canCreate)
      return {
        tone: "info",
        icon: info,
        title: "Bước đầu tiên: lập kế hoạch hướng dẫn",
        text: "Viết vài dòng mô tả rồi bấm “Tạo kế hoạch hướng dẫn”. Sau đó bạn mới giao được nhiệm vụ cho sinh viên.",
      };
    return {
      tone: c.readiness.length ? "warn" : "info",
      icon: c.readiness.length ? warn : info,
      title: isStudent
        ? "GVHD chưa lập kế hoạch hướng dẫn"
        : "Chưa lập được kế hoạch hướng dẫn",
      text: isStudent
        ? "Khi GVHD lập kế hoạch và giao nhiệm vụ, bạn sẽ thấy chúng ở trang này."
        : "Xem lý do ở bên dưới. Khi đủ điều kiện, nút lập kế hoạch sẽ hiện ra.",
    };
  }
  if (plan.state === "ARCHIVED")
    return {
      tone: "info",
      icon: info,
      title: "Kế hoạch đã lưu trữ",
      text: "Bạn chỉ có thể xem lại nội dung và lịch sử của kế hoạch này.",
    };
  if (plan.allowedActions.includes("create-task") && taskTotal === 0)
    return {
      tone: "info",
      icon: info,
      title: "Bước tiếp theo: giao nhiệm vụ đầu tiên",
      text: "Bấm “Giao nhiệm vụ mới” để mô tả việc cần làm, sản phẩm cần nộp và hạn nộp cho sinh viên.",
    };
  if (taskTotal === 0)
    return {
      tone: "info",
      icon: info,
      title: isStudent ? "GVHD chưa giao nhiệm vụ nào" : "Chưa có nhiệm vụ nào",
      text: isStudent
        ? "Khi GVHD giao việc, nhiệm vụ và hạn nộp sẽ hiện ở bên dưới."
        : "Nhiệm vụ sẽ hiện ở bên dưới khi được giao.",
    };
  if (taskTotal)
    return {
      tone: "success",
      icon: <CheckCircle2 size={20} />,
      title: isStudent
        ? "Mở một nhiệm vụ để xem yêu cầu và nộp báo cáo"
        : "Kế hoạch đang hoạt động",
      text: isStudent
        ? "Bấm “Xem nhiệm vụ” ở nhiệm vụ bạn muốn làm."
        : "Theo dõi các nhiệm vụ bên dưới hoặc giao thêm nhiệm vụ mới khi cần.",
    };
  return null;
}

export function GuidancePlanDetailPage() {
  const { proposalId = "" } = useParams(),
    { isStudent } = useGuidanceRole(),
    [page, setPage] = useState(1),
    [formEpoch, setFormEpoch] = useState(0),
    refresh = useRefresh();
  const context = useQuery({
      queryKey: ["guidance-context", proposalId],
      queryFn: () => api.context(proposalId),
    }),
    c = context.data;
  useRecordTerm(c?.termId);
  const tasks = useQuery({
    queryKey: ["guidance-plan-tasks", c?.plan?.id, page],
    queryFn: () => api.planTasks(c!.plan!.id, { page, limit: 20 }),
    enabled: !!c?.plan,
  });
  const plan = c?.plan ?? null;
  const canManage =
    !!c &&
    (c.canCreate ||
      !!plan?.allowedActions.some((a) => a === "update" || a === "resume"));
  const next = c ? planNextStep(c, isStudent, tasks.data?.total) : null;
  return (
    <div className="wf-page wd-page">
      <DetailBack to="/guidance/plan">
        {isStudent ? "Kế hoạch của tôi" : "Danh sách kế hoạch"}
      </DetailBack>
      {!c && <PendingHero title="Kế hoạch hướng dẫn" />}
      <ReviewState loading={context.isLoading} error={issue(context.error)}>
        {c && (
          <>
            <DetailHero
              eyebrow="Kế hoạch hướng dẫn"
              title={c.title}
              person={{ name: c.studentName, code: c.studentCode }}
              badges={
                plan ? (
                  <Pill tone={statusTone[plan.state ?? ""] ?? "neutral"}>
                    {guidanceStatusLabel(plan.state)}
                  </Pill>
                ) : (
                  <Pill tone="warn">Chưa có kế hoạch</Pill>
                )
              }
              facts={[
                {
                  label: "Giai đoạn hướng dẫn",
                  value: c.phase
                    ? `${formatDate(c.phase.startsAt)} – ${formatDate(c.phase.endsAt)}`
                    : "Chưa cấu hình giai đoạn hướng dẫn",
                },
                {
                  label: "Tình trạng giai đoạn",
                  value: c.phase
                    ? c.phase.isLocked
                      ? "Đã khóa"
                      : "Đang mở theo lịch"
                    : "—",
                },
                {
                  label: "Nhiệm vụ đã giao",
                  value: plan ? (tasks.data ? tasks.data.total : "…") : "—",
                },
              ]}
            >
              <div className="wd-actions wg-hero-actions">
                {plan?.allowedActions.includes("create-task") && (
                  <Link
                    className="btn btn-primary action-with-icon"
                    to={`/guidance/plan/${proposalId}/tasks/new`}
                  >
                    <Plus size={16} aria-hidden="true" />
                    Giao nhiệm vụ mới
                  </Link>
                )}
                {plan && (
                  <Link
                    className="btn btn-secondary action-with-icon"
                    to={`/guidance/meetings?planId=${plan.id}`}
                  >
                    <CalendarDays size={16} aria-hidden="true" />
                    Nhật ký hướng dẫn
                  </Link>
                )}
                <button
                  type="button"
                  className="btn btn-secondary action-with-icon"
                  onClick={async () => {
                    await refresh();
                    setFormEpoch((v) => v + 1);
                  }}
                >
                  <RotateCcw size={16} aria-hidden="true" />
                  Tải lại kế hoạch
                </button>
              </div>
            </DetailHero>
            {next && (
              <NextStep tone={next.tone} icon={next.icon} title={next.title}>
                {next.text}
              </NextStep>
            )}
            <ReadinessCallout
              codes={[...c.readiness, ...(plan?.readiness ?? [])]}
            />
            <div className="wd-layout">
              <div className="wd-main">
                {canManage ? (
                  <PlanActions
                    key={formEpoch}
                    context={c}
                    onSaved={() => void refresh()}
                  />
                ) : (
                  plan && (
                    <Section
                      icon={<ClipboardList size={20} />}
                      title="Mô tả kế hoạch"
                      description="Nội dung do GVHD ghi để hai bên cùng làm theo."
                    >
                      {plan.description?.trim() ? (
                        <div className="wd-doc-text">{plan.description}</div>
                      ) : (
                        <EmptyNote>GVHD chưa ghi mô tả cho kế hoạch này.</EmptyNote>
                      )}
                    </Section>
                  )
                )}
                {plan && (
                  <Section
                    icon={<ListChecks size={20} />}
                    title="Nhiệm vụ đã giao"
                    description={
                      isStudent
                        ? "Các việc GVHD giao cho bạn. Mở từng nhiệm vụ để xem yêu cầu và nộp bài."
                        : "Mở một nhiệm vụ để xem tiến độ, bài nộp và nhận xét."
                    }
                    aside={
                      tasks.data ? (
                        <Pill tone="info">{tasks.data.total} nhiệm vụ</Pill>
                      ) : undefined
                    }
                  >
                    <ReviewState
                      loading={tasks.isLoading}
                      error={issue(tasks.error)}
                      empty={!tasks.data?.data.length}
                      emptyView={
                        <EmptyNote>
                          Chưa có nhiệm vụ nào trong kế hoạch này.
                          {plan.allowedActions.includes("create-task")
                            ? " Bấm “Giao nhiệm vụ mới” ở phía trên để bắt đầu."
                            : ""}
                        </EmptyNote>
                      }
                    >
                      <ul className="wg-tasks">
                        {tasks.data?.data.map((t) => (
                          <TaskCard key={t.id} task={t} showStudent={false} />
                        ))}
                      </ul>
                    </ReviewState>
                    {tasks.data && (
                      <Pager
                        page={page}
                        totalPages={tasks.data.totalPages}
                        total={tasks.data.total}
                        noun="nhiệm vụ"
                        onChange={setPage}
                        prevLabel="Trang nhiệm vụ trước"
                        nextLabel="Trang nhiệm vụ sau"
                      />
                    )}
                  </Section>
                )}
              </div>
              <aside className="wd-aside" aria-label="Các bước hướng dẫn">
                <Section
                  icon={<Target size={20} />}
                  title="Các bước hướng dẫn"
                  description={
                    isStudent
                      ? "Quy trình làm việc với GVHD của bạn."
                      : "Quy trình làm việc với sinh viên."
                  }
                >
                  <Checklist
                    label="Các bước hướng dẫn"
                    items={
                      isStudent
                        ? [
                            {
                              state: plan ? "ok" : "todo",
                              title: "GVHD lập kế hoạch",
                              detail: "Bạn chỉ cần chờ GVHD.",
                            },
                            {
                              state: tasks.data?.total ? "ok" : "todo",
                              title: "Nhận nhiệm vụ",
                              detail: "Đọc kỹ yêu cầu và hạn nộp.",
                            },
                            {
                              state: "info",
                              title: "Làm và nộp báo cáo",
                              detail: "Nộp ở trang chi tiết của từng nhiệm vụ.",
                            },
                          ]
                        : [
                            {
                              state: plan ? "ok" : "todo",
                              title: "Lập kế hoạch hướng dẫn",
                              detail: "Mô tả mục tiêu và cách làm việc.",
                            },
                            {
                              state: tasks.data?.total ? "ok" : "todo",
                              title: "Giao nhiệm vụ cho sinh viên",
                              detail: "Nêu rõ sản phẩm cần nộp và hạn nộp.",
                            },
                            {
                              state: "info",
                              title: "Nhận xét báo cáo sinh viên nộp",
                              detail: "Làm ở mục Nhận xét báo cáo trong menu.",
                            },
                          ]
                    }
                  />
                </Section>
                <TechDetails
                  items={[
                    { label: "Mã đợt đồ án", value: c.termId },
                    { label: "Mã đề cương", value: c.proposalId },
                    { label: "Mã kế hoạch", value: plan?.id ?? "Chưa có" },
                    {
                      label: "Phiên bản kế hoạch",
                      value: plan ? plan.revision : "—",
                    },
                  ]}
                />
              </aside>
            </div>
          </>
        )}
      </ReviewState>
    </div>
  );
}

/* ═════════ Báo cáo tuần theo từng sinh viên ═════════ */

function WeeklyCoverage({
  termId,
  periodId,
}: {
  termId: string;
  periodId: string;
}) {
  const [page, setPage] = useState(1),
    key = useKey(),
    refresh = useRefresh();
  const query = useQuery({
    queryKey: ["weekly-coverage", termId, periodId, page],
    queryFn: () =>
      api.coverage(termId, {
        page,
        limit: 20,
        periodId: periodId || undefined,
      }),
    enabled: !!termId,
  });
  const ensure = useMutation({
    mutationFn: async (row: NonNullable<typeof query.data>["data"][number]) => {
      const input = {
        expectedPlanRevision: row.planRevision,
        expectedObligationRevision: row.obligationRevision,
      };
      return api.ensure(
        row.obligationId!,
        input,
        key("weekly:" + row.obligationId, input),
      );
    },
    onSuccess: () => refresh(),
  });
  return (
    <section className="rg-panel mt-5" aria-label="Báo cáo tuần của sinh viên">
      <PanelHead
        title="Báo cáo tuần của sinh viên"
        description="Mỗi dòng là một tuần báo cáo của một sinh viên, kể cả khi chưa có nhiệm vụ. Tạo nhiệm vụ hay ghi tiến độ chưa được tính là đã nộp báo cáo."
        badge={query.data ? `${query.data.total} dòng` : undefined}
      />
      <div className="wg-panel-body">
        {query.data?.coverageState === "NOT_CONFIGURED" && (
          <Callout
            tone="warn"
            icon={<AlertTriangle size={18} />}
            title="Khoa chưa cấu hình đầy đủ lịch tuần"
          >
            Chưa thể kết luận ai thiếu báo cáo. Xem lịch tuần ở mục “Kế hoạch
            và báo cáo tuần”.
          </Callout>
        )}
        {ensure.error && (
          <Callout tone="danger" title="Chưa tạo được nhiệm vụ">
            {issue(ensure.error)}
          </Callout>
        )}
        <ReviewState
          loading={query.isLoading}
          error={issue(query.error)}
          empty={!query.data?.data.length}
          emptyView={
            <EmptyNote>
              Chưa có tuần báo cáo nào trong bộ lọc này. Khi Khoa lập lịch tuần
              và danh sách sinh viên, các dòng sẽ hiện ở đây.
            </EmptyNote>
          }
        >
          <div className="wg-table-wrap">
            <table className="wg-table responsive-table">
              <thead>
                <tr>
                  <th>Tuần / mốc</th>
                  <th>Sinh viên</th>
                  <th>Tình trạng báo cáo</th>
                  <th>Hạn nộp</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {query.data?.data.map((r) => {
                  const result = r.reviewResult
                    ? reviewResultLabel[r.reviewResult]
                    : undefined;
                  return (
                    <tr key={r.termStudentId + ":" + r.periodId}>
                      <td data-label="Tuần / mốc">
                        <div>
                          <strong>{r.periodLabel}</strong>
                          <small>Bắt đầu {formatDate(r.startsAt, "—")}</small>
                        </div>
                      </td>
                      <td data-label="Sinh viên">
                        <div>
                          <strong>{r.studentName}</strong>
                          <small>{r.studentCode}</small>
                        </div>
                      </td>
                      <td data-label="Tình trạng báo cáo">
                        <div>
                          <Pill
                            tone={
                              r.submissionState === "SUBMITTED"
                                ? "success"
                                : r.submissionState === "NOT_DUE"
                                  ? "neutral"
                                  : "warn"
                            }
                          >
                            {r.submissionState === "SUBMITTED"
                              ? "Đã có báo cáo"
                              : r.submissionState === "NOT_DUE"
                                ? "Chưa đến tuần"
                                : "Chưa có báo cáo"}
                          </Pill>
                          {r.isOverdue && (
                            <Pill tone="danger">Quá hạn báo cáo</Pill>
                          )}
                          {result && (
                            <Pill tone={result.tone}>{result.label}</Pill>
                          )}
                          {r.readiness.map((code) => (
                            <small key={code}>
                              {readinessText(code, "Cần đối soát cấu hình")}
                            </small>
                          ))}
                        </div>
                      </td>
                      <td data-label="Hạn nộp">
                        <div>
                          {r.reportDueAt
                            ? formatDateTime(r.reportDueAt)
                            : "Chưa cấu hình hạn tuần"}
                        </div>
                      </td>
                      <td data-label="Thao tác">
                        <div className="wg-cell-links">
                          {r.canEnsure && (
                            <button
                              disabled={ensure.isPending}
                              onClick={() => ensure.mutate(r)}
                              className="btn btn-secondary action-with-icon"
                            >
                              <Plus size={16} aria-hidden="true" />
                              Tạo nhiệm vụ cho {r.periodLabel}
                            </button>
                          )}
                          {r.currentTaskId && (
                            <Link
                              className="btn btn-secondary"
                              to={`/guidance/tasks/${r.currentTaskId}`}
                            >
                              Xem nhiệm vụ tuần
                            </Link>
                          )}
                          {!r.canEnsure && !r.currentTaskId && (
                            <span>Chưa có thao tác</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </ReviewState>
        {query.data && (
          <Pager
            page={page}
            totalPages={query.data.totalPages}
            total={query.data.total}
            noun="dòng"
            onChange={setPage}
            prevLabel="Nghĩa vụ trang trước"
            nextLabel="Nghĩa vụ trang sau"
          />
        )}
      </div>
    </section>
  );
}

/* ═════════ Danh sách nhiệm vụ ═════════ */

function listNextStep(
  total: number,
  overdueTotal: number,
  isStudent: boolean,
  filtered: boolean,
): Step | null {
  if (overdueTotal > 0)
    return {
      tone: "warn",
      icon: <AlertTriangle size={20} />,
      title: `Có ${overdueTotal} nhiệm vụ đã quá hạn${filtered ? " trong bộ lọc này" : ""}`,
      text: isStudent
        ? "Mở nhiệm vụ quá hạn và nộp báo cáo sớm nhất có thể; nhắn GVHD nếu cần gia hạn."
        : "Mở nhiệm vụ để xem tiến độ, nhắc sinh viên nộp bài hoặc điều chỉnh hạn khi cần.",
    };
  if (total > 0)
    return {
      tone: "info",
      icon: <Info size={20} />,
      title: isStudent
        ? "Chọn một nhiệm vụ để bắt đầu"
        : "Chọn một nhiệm vụ để xem chi tiết",
      text: isStudent
        ? "Bấm “Xem nhiệm vụ” để đọc yêu cầu, ghi tiến độ và nộp báo cáo."
        : "Bấm “Xem nhiệm vụ” để xem tiến độ, bài nộp và chỉnh sửa khi cần.",
    };
  return null;
}

function TaskListEmpty({
  isStudent,
  isFaculty,
  termId,
}: {
  isStudent: boolean;
  isFaculty: boolean;
  termId: string;
}) {
  if (isStudent)
    return (
      <WorkflowEmpty
        icon={<ListChecks size={30} />}
        title="Bạn chưa có nhiệm vụ nào trong đợt này"
        description="GVHD sẽ giao nhiệm vụ sau khi lập kế hoạch hướng dẫn. Việc cần làm và hạn nộp sẽ hiện ở đây."
        actions={
          <LinkButton to={withTerm("/guidance/plan", termId)}>
            Xem kế hoạch của tôi
          </LinkButton>
        }
      />
    );
  if (isFaculty)
    return (
      <WorkflowEmpty
        icon={<ListChecks size={30} />}
        title="Chưa có nhiệm vụ nào trong đợt này"
        description="Nhiệm vụ xuất hiện khi giảng viên lập kế hoạch và giao việc cho sinh viên."
      />
    );
  return (
    <WorkflowEmpty
      icon={<ListChecks size={30} />}
      title="Bạn chưa giao nhiệm vụ nào trong đợt này"
      description="Nhiệm vụ là từng việc cụ thể bạn giao cho sinh viên, có sản phẩm cần nộp và hạn nộp."
      checks={[
        {
          state: "todo",
          title: "Lập kế hoạch hướng dẫn cho sinh viên",
          detail: "Mở sinh viên bạn hướng dẫn và tạo kế hoạch.",
          to: withTerm("/guidance/plan", termId),
          linkLabel: "Mở kế hoạch",
        },
        {
          state: "todo",
          title: "Giao nhiệm vụ đầu tiên",
          detail: "Trong kế hoạch, bấm “Giao nhiệm vụ mới”.",
        },
      ]}
    />
  );
}

export function GuidanceTaskListPage() {
  const { termId, terms, setParams, search } = useTerm(),
    { isStudent, isFaculty } = useGuidanceRole(),
    [page, setPage] = useState(1),
    [periodId, setPeriod] = useState(""),
    [status, setStatus] = useState(""),
    [overdue, setOverdue] = useState(false);
  const periods = useQuery({
    queryKey: ["guidance-periods", termId],
    queryFn: () => api.periods(termId),
    enabled: !!termId,
  });
  const q: GuidanceTaskQuery = {
    page,
    limit: 20,
    search,
    periodId: periodId || undefined,
    status: (status || undefined) as GuidanceTaskQuery["status"],
    isOverdue: overdue ? "true" : undefined,
  };
  const list = useQuery({
    queryKey: ["guidance-tasks", termId, q],
    queryFn: () => api.tasks(termId, q),
    enabled: !!termId,
  });
  const filtersActive = !!(search || periodId || status || overdue);
  const clearFilters = () => {
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      next.delete("search");
      return next;
    });
    setPeriod("");
    setStatus("");
    setOverdue(false);
    setPage(1);
  };
  const waitingForTerm = !termId && (terms.isLoading || !!terms.data?.length);
  const next = list.data
    ? listNextStep(
        list.data.total,
        list.data.overdueTotal,
        isStudent,
        filtersActive,
      )
    : null;
  return (
    <div className="wf-page">
      <WorkflowHeading
        path="/guidance/tasks"
        actions={
          <LinkButton to={withTerm("/guidance/plan", termId)}>
            {isStudent ? "Xem kế hoạch của tôi" : "Xem kế hoạch hướng dẫn"}
          </LinkButton>
        }
      />
      <GuidanceSteps current="tasks" termId={termId} />
      {next && (
        <div className="wf-block">
          <NextStep tone={next.tone} icon={next.icon} title={next.title}>
            {next.text}
          </NextStep>
        </div>
      )}
      <section className="rg-panel mb-5">
        <PanelHead
          title="Danh sách nhiệm vụ"
          description={
            isStudent
              ? "Lọc theo tuần hoặc trạng thái để tìm việc cần làm."
              : "Lọc theo tuần, trạng thái hoặc tìm theo tên sinh viên, nhiệm vụ."
          }
          badge={list.data ? `${list.data.total} nhiệm vụ` : undefined}
        />
        <Toolbar>
          <TermPicker
            ariaLabel="Đợt nhiệm vụ"
            value={termId}
            terms={terms.data}
            onChange={(id) => {
              setParams({ termId: id });
              setPeriod("");
              setPage(1);
            }}
          />
          <ToolbarField label="Tuần / mốc">
            <select
              aria-label="Lọc mốc nhiệm vụ"
              value={periodId}
              onChange={(e) => {
                setPeriod(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Tất cả mốc</option>
              {periods.data?.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </ToolbarField>
          <ToolbarField label="Trạng thái">
            <select
              aria-label="Lọc trạng thái nhiệm vụ"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Tất cả trạng thái</option>
              {[
                "TODO",
                "IN_PROGRESS",
                "SUBMITTED",
                "REVISION_REQUESTED",
                "COMPLETED",
                "CANCELLED",
              ].map((s) => (
                <option key={s} value={s}>
                  {guidanceStatusLabel(s)}
                </option>
              ))}
            </select>
          </ToolbarField>
          <label className={`wg-toggle${overdue ? " is-on" : ""}`}>
            <input
              type="checkbox"
              checked={overdue}
              onChange={(e) => {
                setOverdue(e.target.checked);
                setPage(1);
              }}
            />
            Chỉ nhiệm vụ quá hạn
          </label>
        </Toolbar>
        <FilterBar
          searchControl={{
            value: search,
            label: "Tìm kiếm nhiệm vụ",
            onSearch: (value) => {
              setPage(1);
              setParams((previous) => {
                const nextParams = new URLSearchParams(previous);
                nextParams.set("search", value);
                return nextParams;
              });
            },
          }}
        >
          {null}
        </FilterBar>
      </section>
      <ReviewState
        loading={
          waitingForTerm || terms.isLoading || (!!termId && list.isLoading)
        }
        error={issue(terms.error || periods.error || list.error)}
        empty={!termId || !list.data?.data.length}
        emptyView={
          !termId ? (
            <NoTermEmpty noun="nhiệm vụ" />
          ) : filtersActive ? (
            <FilteredEmpty noun="nhiệm vụ" onClear={clearFilters} />
          ) : (
            <TaskListEmpty
              isStudent={isStudent}
              isFaculty={isFaculty}
              termId={termId}
            />
          )
        }
      >
        <ul className="wg-tasks">
          {list.data?.data.map((t) => (
            <TaskCard key={t.id} task={t} showStudent={!isStudent} />
          ))}
        </ul>
      </ReviewState>
      {list.data && (
        <Pager
          page={page}
          totalPages={list.data.totalPages}
          total={list.data.total}
          noun="nhiệm vụ"
          onChange={setPage}
          prevLabel="Trước"
          nextLabel="Sau"
        />
      )}
      {termId && (
        <WeeklyCoverage
          key={termId + periodId}
          termId={termId}
          periodId={periodId}
        />
      )}
    </div>
  );
}

/* ═════════ Giao nhiệm vụ mới ═════════ */

export function GuidanceTaskCreatePage() {
  const { proposalId = "" } = useParams(),
    key = useKey(),
    navigate = useNavigate(),
    refresh = useRefresh(),
    context = useQuery({
      queryKey: ["guidance-context", proposalId],
      queryFn: () => api.context(proposalId),
    });
  useRecordTerm(context.data?.termId);
  const create = useMutation({
    mutationFn: (input: GuidanceTaskCreate | GuidanceTaskUpdate) =>
      api.createTask(context.data!.plan!.id, input, key("create", input)),
    onSuccess: async (t) => {
      await refresh();
      navigate(`/guidance/tasks/${t.id}?saved=created`);
    },
  });
  const c = context.data;
  const allowed = !!c?.plan?.allowedActions.includes("create-task");
  return (
    <div className="wf-page wd-page">
      <DetailBack to={`/guidance/plan/${proposalId}`}>
        Kế hoạch hướng dẫn
      </DetailBack>
      {!c && <PendingHero title="Giao nhiệm vụ" />}
      <ReviewState loading={context.isLoading} error={issue(context.error)}>
        {c && (
          <>
            <DetailHero
              eyebrow="Giao nhiệm vụ"
              title="Giao nhiệm vụ cho sinh viên"
              person={{
                name: c.studentName,
                code: c.studentCode,
                note: c.title,
              }}
            />
            {allowed && c.plan ? (
              <div className="wd-layout">
                <div className="wd-main">
                  <GuidanceTaskForm
                    planRevision={c.plan.revision}
                    periods={c.periods}
                    busy={create.isPending}
                    onSubmit={(v) => create.mutate(v)}
                  />
                  {create.error && (
                    <Callout tone="danger" title="Chưa giao được nhiệm vụ">
                      {issue(create.error)}
                    </Callout>
                  )}
                </div>
                <aside className="wd-aside" aria-label="Gợi ý giao việc">
                  <Section
                    icon={<Info size={20} />}
                    title="Giao việc sao cho dễ hiểu"
                    description="Vài gợi ý để sinh viên làm đúng ngay từ lần đầu."
                  >
                    <Checklist
                      label="Gợi ý giao việc"
                      items={[
                        {
                          state: "info",
                          title: "Đặt tên ngắn gọn",
                          detail: "Ví dụ: “Thiết kế cơ sở dữ liệu”.",
                        },
                        {
                          state: "info",
                          title: "Nêu rõ sản phẩm cần nộp",
                          detail: "Ví dụ: sơ đồ ER và file SQL.",
                        },
                        {
                          state: "info",
                          title: "Chọn hạn nộp hợp lý",
                          detail: "Chừa thời gian để bạn nhận xét và sinh viên sửa.",
                        },
                      ]}
                    />
                  </Section>
                </aside>
              </div>
            ) : (
              <Callout
                tone="warn"
                role="alert"
                icon={<AlertTriangle size={18} />}
                title="Chưa giao nhiệm vụ được"
              >
                Kế hoạch/phân công/giai đoạn không cho phép giao nhiệm vụ.
              </Callout>
            )}
          </>
        )}
      </ReviewState>
    </div>
  );
}

/* ═════════ Chi tiết nhiệm vụ ═════════ */

function TaskProgressForm({
  task,
  onSaved,
}: {
  task: GuidanceTaskView;
  onSaved: (v: GuidanceTaskView) => void;
}) {
  const [note, setNote] = useState(""),
    [initialRevision] = useState(task.revision),
    key = useKey(),
    [revision, setRevision] = useState(initialRevision);
  const mutation = useMutation({
    mutationFn: async () => {
      const input = GuidanceTaskProgressSchema.parse({
        expectedRevision: revision,
        note,
      });
      return api.progress(task.id, input, key("progress", input));
    },
    onSuccess: (t) => {
      setNote("");
      setRevision(t.revision);
      onSaved(t);
    },
  });
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        mutation.mutate();
      }}
    >
      <Section
        icon={<Activity size={20} />}
        title="Ghi tiến độ"
        description="Cập nhật nhanh việc đã làm để GVHD theo dõi. Ghi chú này không thay thế báo cáo tuần và không đánh dấu hoàn thành nhiệm vụ."
      >
        <FormField label="Ghi nhận tiến độ" required>
          <textarea
            aria-label="Ghi nhận tiến độ"
            required
            rows={4}
            maxLength={20000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="w-full rounded border p-2"
          />
        </FormField>
        <div className="wd-actions">
          <button
            disabled={mutation.isPending}
            className="btn btn-primary action-with-icon"
          >
            <Play size={16} aria-hidden="true" />
            {task.status === "TODO"
              ? "Bắt đầu làm / Ghi tiến độ"
              : "Ghi tiến độ"}
          </button>
        </div>
        {mutation.error && (
          <Callout tone="danger" title="Chưa ghi được tiến độ">
            {issue(mutation.error)}
          </Callout>
        )}
      </Section>
    </form>
  );
}

function taskNextStep(t: GuidanceTaskView, isStudent: boolean): Step | null {
  const info = <Info size={20} />;
  if (t.status === "CANCELLED")
    return {
      tone: "info",
      icon: info,
      title: "Nhiệm vụ này đã bị hủy",
      text: "Bạn chỉ có thể xem lại nội dung, lịch sử tiến độ và lịch sử thay đổi.",
    };
  if (t.status === "COMPLETED")
    return {
      tone: "success",
      icon: <CheckCircle2 size={20} />,
      title: "Nhiệm vụ đã hoàn thành",
      text: "Không cần làm thêm gì. Bài nộp và nhận xét vẫn được lưu lại.",
    };
  if (t.status === "SUBMITTED")
    return {
      tone: "info",
      icon: info,
      title: isStudent
        ? "Bạn đã nộp bài, đang chờ GVHD nhận xét"
        : "Sinh viên đã nộp bài, đang chờ bạn nhận xét",
      text: isStudent
        ? "Bạn sẽ thấy kết quả ở đây khi GVHD đánh giá xong."
        : "Mở mục Nhận xét báo cáo trong menu để đọc bài và chọn kết quả.",
    };
  if (t.status === "REVISION_REQUESTED")
    return {
      tone: "warn",
      icon: <AlertTriangle size={20} />,
      title: isStudent
        ? "GVHD yêu cầu bạn làm lại"
        : "Đã yêu cầu sinh viên làm lại",
      text: isStudent
        ? "Đọc góp ý của GVHD, chỉnh bài rồi nộp lại trước hạn sửa."
        : "Chờ sinh viên nộp lại. Bạn có thể xem góp ý đã gửi ở trang nộp bài.",
    };
  if (t.isOverdue)
    return {
      tone: "warn",
      icon: <AlertTriangle size={20} />,
      title: isStudent
        ? "Nhiệm vụ đã quá hạn"
        : "Nhiệm vụ đã quá hạn nộp",
      text: isStudent
        ? "Hãy nộp báo cáo sớm nhất có thể và nhắn GVHD nếu cần gia hạn."
        : "Nhắc sinh viên nộp bài hoặc điều chỉnh hạn khi cần.",
    };
  if (isStudent)
    return {
      tone: "info",
      icon: info,
      title:
        t.status === "TODO"
          ? "Bắt đầu làm nhiệm vụ này"
          : "Tiếp tục làm và nộp báo cáo khi xong",
      text: "Đọc yêu cầu bên dưới, ghi tiến độ khi có thay đổi và bấm “Nộp báo cáo” khi hoàn thành.",
    };
  return null;
}

/** Ba bước của một nhiệm vụ theo từng vai trò, đánh dấu bước đã xong dựa trên dữ liệu có sẵn. */
function taskSteps(t: GuidanceTaskView, isStudent: boolean): CheckItem[] {
  const submitted =
    t.hasSubmissions || t.status === "SUBMITTED" || t.status === "COMPLETED";
  if (isStudent)
    return [
      {
        state: t.status && t.status !== "TODO" ? "ok" : "todo",
        title: "Đọc yêu cầu và bắt đầu làm",
        detail: "Ghi tiến độ mỗi khi bạn làm được thêm việc.",
      },
      {
        state: submitted ? "ok" : "todo",
        title: "Nộp báo cáo",
        detail: "Bấm nút nộp báo cáo ở đầu trang khi đã xong.",
      },
      {
        state:
          t.status === "COMPLETED"
            ? "ok"
            : t.status === "REVISION_REQUESTED"
              ? "todo"
              : "info",
        title:
          t.status === "REVISION_REQUESTED"
            ? "Sửa bài theo góp ý của GVHD"
            : "GVHD nhận xét và đánh giá",
        detail:
          t.status === "REVISION_REQUESTED"
            ? "Nộp lại trước hạn sửa."
            : "Kết quả hiện ngay trên trang này.",
      },
    ];
  return [
    {
      state: "ok",
      title: "Giao nhiệm vụ",
      detail: "Sinh viên thấy việc này trong mục Nhiệm vụ.",
    },
    {
      state: submitted ? "ok" : "todo",
      title: "Sinh viên nộp báo cáo",
      detail: "Xem bài ở nút “Xem bài nộp và nhận xét”.",
    },
    {
      state:
        t.status === "COMPLETED"
          ? "ok"
          : t.status === "SUBMITTED"
            ? "todo"
            : "info",
      title: "Nhận xét và đánh giá",
      detail: "Làm ở mục Nhận xét báo cáo trong menu.",
    },
  ];
}

export function GuidanceTaskDetailPage() {
  const { id = "" } = useParams(),
    [params] = useSearchParams(),
    client = useQueryClient(),
    refresh = useRefresh(),
    key = useKey(),
    { isStudent } = useGuidanceRole(),
    [editing, setEditing] = useState(false),
    [progressEpoch, setProgressEpoch] = useState(0),
    [cancelReason, setCancelReason] = useState(""),
    [ack, setAck] = useState(false),
    [success, setSuccess] = useState(
      params.get("saved") === "created" ? "Đã giao nhiệm vụ." : "",
    );
  const query = useQuery({
      queryKey: ["guidance-task", id],
      queryFn: () => api.task(id),
    }),
    t = query.data;
  useRecordTerm(t?.termId);
  const context = useQuery({
    queryKey: ["guidance-context", t?.proposalId],
    queryFn: () => api.context(t!.proposalId),
    enabled: !!t?.allowedActions.includes("update"),
  });
  const save = (v: GuidanceTaskView) => {
    client.setQueryData(["guidance-task", id], v);
    void refresh();
    setSuccess("Đã lưu thay đổi nhiệm vụ.");
  };
  const update = useMutation({
    mutationFn: (input: GuidanceTaskCreate | GuidanceTaskUpdate) =>
      api.updateTask(id, input, key("update", input)),
    onSuccess: (v) => {
      setEditing(false);
      save(v);
    },
  });
  const cancel = useMutation({
    mutationFn: () => {
      const input = GuidanceTaskCancelSchema.parse({
        expectedRevision: t!.revision,
        reason: cancelReason,
        acknowledgeExistingSubmissions: ack,
      });
      return api.cancel(id, input, key("cancel", input));
    },
    onSuccess: save,
  });
  const next = t ? taskNextStep(t, isStudent) : null;
  const byNewest = <T extends { createdAt: string }>(items: T[]) =>
    [...items].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const hint = t ? upcomingHint(t) : null;
  return (
    <div className="wf-page wd-page">
      <DetailBack
        to={t ? `/guidance/plan/${t.proposalId}` : "/guidance/tasks"}
      >
        Kế hoạch / nhiệm vụ
      </DetailBack>
      {!t && <PendingHero title="Chi tiết nhiệm vụ" />}
      <ReviewState loading={query.isLoading} error={issue(query.error)}>
        {t && (
          <>
            <DetailHero
              eyebrow="Chi tiết nhiệm vụ"
              title={t.title}
              person={{
                name: t.studentName,
                code: t.studentCode,
                note: t.topicTitle,
              }}
              badges={<TaskStatus task={t} />}
              facts={[
                { label: "Tuần / mốc", value: t.periodLabel ?? "Chưa cấu hình" },
                {
                  label: "Bắt đầu",
                  value: t.startDate
                    ? formatDateTime(t.startDate)
                    : "Chưa đối soát",
                },
                {
                  label: "Hạn hoàn thành (giờ Việt Nam)",
                  value: (
                    <>
                      {formatDateTime(t.dueDate)}
                      {hint && (
                        <>
                          {" "}
                          <Pill tone={hint.tone}>{hint.label}</Pill>
                        </>
                      )}
                    </>
                  ),
                },
                { label: "Ưu tiên", value: priorityLabel(t.priority) },
              ]}
            >
              <div className="wd-actions wg-hero-actions">
                <Link
                  className="btn btn-primary action-with-icon"
                  to={`/guidance/tasks/${id}/submissions`}
                >
                  <ClipboardList size={16} aria-hidden="true" />
                  {isStudent
                    ? "Nộp báo cáo / xem bài đã nộp"
                    : "Xem bài nộp và nhận xét"}
                </Link>
                {t.allowedActions.includes("update") && (
                  <button
                    type="button"
                    className="btn btn-secondary action-with-icon"
                    onClick={() => setEditing((v) => !v)}
                  >
                    <Pencil size={16} aria-hidden="true" />
                    {editing ? "Đóng chỉnh sửa" : "Chỉnh sửa nhiệm vụ"}
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-secondary action-with-icon"
                  onClick={async () => {
                    await query.refetch();
                    setEditing(false);
                    setProgressEpoch((v) => v + 1);
                  }}
                >
                  <RotateCcw size={16} aria-hidden="true" />
                  Tải lại nhiệm vụ
                </button>
              </div>
            </DetailHero>
            {success && (
              <Callout
                tone="success"
                role="status"
                icon={<CheckCheck size={18} />}
                title={success}
              />
            )}
            {next && (
              <NextStep tone={next.tone} icon={next.icon} title={next.title}>
                {next.text}
              </NextStep>
            )}
            {(update.error || context.error) && (
              <Callout tone="danger" title="Chưa lưu được thay đổi">
                {issue(update.error || context.error)}
              </Callout>
            )}
            <div className="wd-layout">
              <div className="wd-main">
                {editing && context.data && (
                  <GuidanceTaskForm
                    task={t}
                    planRevision={context.data.plan?.revision ?? 0}
                    periods={context.data.periods}
                    busy={update.isPending}
                    onSubmit={(v) => update.mutate(v)}
                  />
                )}
                <Section
                  icon={<ClipboardList size={20} />}
                  title="Yêu cầu của nhiệm vụ"
                  description="Việc cần làm, sản phẩm cần nộp và cách đánh giá."
                >
                  <div className="wd-doc">
                    <DocBlock
                      no={1}
                      title="Mô tả công việc"
                      text={t.description}
                      empty="GVHD chưa nhập mô tả."
                    />
                    <DocBlock
                      no={2}
                      title="Sản phẩm dự kiến"
                      text={t.expectedDeliverables}
                      empty="Chưa đối soát yêu cầu"
                    />
                    <DocBlock
                      no={3}
                      title="Tiêu chí hoàn thành"
                      text={t.completionCriteria || "Theo sản phẩm dự kiến"}
                      empty="Theo sản phẩm dự kiến"
                    />
                  </div>
                </Section>
                {t.allowedActions.includes("progress") && (
                  <TaskProgressForm
                    key={progressEpoch}
                    task={t}
                    onSaved={save}
                  />
                )}
                <Section
                  icon={<Activity size={20} />}
                  title="Lịch sử tiến độ"
                  description="Các ghi chú tiến độ đã cập nhật, mới nhất ở trên."
                >
                  {t.progress.length ? (
                    <Timeline
                      label="Lịch sử tiến độ"
                      items={byNewest(t.progress).map((e) => ({
                        key: e.id,
                        tone: "active" as const,
                        title: "Ghi nhận tiến độ",
                        meta: (
                          <span title={`Mã người ghi: ${e.actorId}`}>
                            {formatDateTime(e.createdAt)}
                          </span>
                        ),
                        body: e.note,
                      }))}
                    />
                  ) : (
                    <EmptyNote>Chưa có ghi chú tiến độ.</EmptyNote>
                  )}
                </Section>
                <Section
                  icon={<History size={20} />}
                  title="Lịch sử thay đổi"
                  description="Mỗi lần giao, sửa hoặc hủy nhiệm vụ đều được lưu kèm lý do."
                >
                  {t.history.length ? (
                    <Timeline
                      label="Lịch sử thay đổi"
                      items={byNewest(t.history).map((h) => ({
                        key: h.id,
                        tone: "done" as const,
                        title: h.reason,
                        meta: (
                          <span title={`Mã người thực hiện: ${h.actorId}`}>
                            {formatDateTime(h.createdAt)}
                          </span>
                        ),
                      }))}
                    />
                  ) : (
                    <EmptyNote>Chưa có thay đổi nào.</EmptyNote>
                  )}
                </Section>
                <TechDetails
                  items={[
                    { label: "Mã nhiệm vụ", value: t.id },
                    { label: "Mã kế hoạch", value: t.planId },
                    { label: "Phiên bản nhiệm vụ", value: t.revision },
                    {
                      label: "Loại nhiệm vụ",
                      value:
                        t.kind === "WEEKLY_REPORT"
                          ? "Báo cáo tuần"
                          : "Nhiệm vụ riêng",
                    },
                  ]}
                />
              </div>
              <aside className="wd-aside" aria-label="Các bước của nhiệm vụ">
                {t.status !== "CANCELLED" && (
                  <Section
                    icon={<Target size={20} />}
                    title="Các bước của nhiệm vụ"
                    description={
                      isStudent
                        ? "Bạn đang ở bước nào?"
                        : "Nhiệm vụ đã đi đến đâu?"
                    }
                  >
                    <Checklist
                      label="Các bước của nhiệm vụ"
                      items={taskSteps(t, isStudent)}
                    />
                  </Section>
                )}
                {t.allowedActions.includes("cancel") && (
                  <details className="wg-danger-zone">
                    <summary>Hủy nhiệm vụ</summary>
                    <FormField
                      label="Lý do hủy"
                      required
                      hint="Lý do được lưu vào lịch sử để sinh viên và Khoa đối chiếu."
                    >
                      <textarea
                        aria-label="Lý do hủy nhiệm vụ"
                        rows={3}
                        maxLength={2000}
                        value={cancelReason}
                        onChange={(e) => setCancelReason(e.target.value)}
                        className="w-full rounded border p-2"
                      />
                    </FormField>
                    {t.hasSubmissions && (
                      <label className={`wd-confirm${ack ? " is-checked" : ""}`}>
                        <input
                          type="checkbox"
                          checked={ack}
                          onChange={(e) => setAck(e.target.checked)}
                        />
                        <span>
                          Tôi xác nhận giữ nguyên các bài nộp và lịch sử đã có.
                        </span>
                      </label>
                    )}
                    <div className="wd-actions">
                      <button
                        disabled={
                          cancel.isPending ||
                          !cancelReason.trim() ||
                          (t.hasSubmissions && !ack)
                        }
                        onClick={() => cancel.mutate()}
                        className="btn wg-btn-danger action-with-icon"
                      >
                        <CheckCheck size={16} aria-hidden="true" />
                        Xác nhận hủy nhiệm vụ
                      </button>
                    </div>
                    {cancel.error && (
                      <Callout tone="danger" title="Chưa hủy được nhiệm vụ">
                        {issue(cancel.error)}
                      </Callout>
                    )}
                  </details>
                )}
              </aside>
            </div>
          </>
        )}
      </ReviewState>
    </div>
  );
}
