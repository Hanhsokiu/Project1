import {
  Activity,
  AlertTriangle,
  Bell,
  CalendarDays,
  CheckCheck,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileText,
  Info,
  MailCheck,
  Pencil,
  RotateCcw,
} from "lucide-react";
import React, { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  ProgressReviewCreate,
  ProgressReviewAmend,
  ProgressReviewContext,
  ProgressReviewView,
  GuidanceMonitorQuery,
  GuidanceMeetingCreate,
  GuidanceMeetingAmend,
  GuidanceMeetingView,
} from "@doan/shared";
import { FilterBar } from "../../shared/components/filter-bar";
import { useRecordTerm } from "../../shared/hooks/use-record-term";
import { useApiSession } from "../../shared/hooks/use-api-session";
import { preferredWorkflowTerm } from "../../shared/hooks/use-workflow-terms";
import { progressApi as api } from "./api";
import { submissionApi } from "../task-submissions/api";
import { ReportContent } from "../task-submissions/report-fields";
import { ReopenReportForm } from "./reopen-form";
import { GuidanceState } from "../guidance-tasks/components";
import { getErrorMessage } from "../../shared/api/error-message";
import {
  DecisionPill,
  GuidanceMeetingForm,
  MeetingHistoryContent,
  ProgressReviewForm,
  ProgressReviewHistory,
  ProgressTaskList,
  ProgressTaskTable,
  progressDecisionLabel,
} from "./components";
import { WorkflowHeading } from "../review-groups/workflow-heading";
import {
  Callout,
  GuidanceSteps,
  Metric,
  Metrics,
  Pager,
  Pill,
  ProgressBar,
  Section,
  TermPicker,
  Toolbar,
  ToolbarField,
  formatDateTime,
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
} from "../review-groups/workflow-detail";
import { WorkflowEmpty } from "../review-groups/workflow-ui";

const issue = (e: unknown) =>
  e ? getErrorMessage(e, "Không thể xử lý đánh giá/tiến độ.") : undefined;
function useKey() {
  const keys = useRef(new Map<string, string>());
  return (input: unknown) => {
    const v = JSON.stringify(input);
    if (!keys.current.has(v)) keys.current.set(v, crypto.randomUUID());
    return keys.current.get(v)!;
  };
}
const kib = (bytes: number) => `${(bytes / 1024).toFixed(1)} KiB`;
const fileKindLabel = {
  REPORT: "báo cáo PDF",
  SOURCE: "mã nguồn ZIP",
  EVIDENCE: "minh chứng",
} as const;

/** Đợt đồ án lấy từ địa chỉ trang; chưa có thì tự chọn đợt đang dùng để người dùng thấy dữ liệu ngay. */
function useTerm() {
  const user = useApiSession();
  const [params, setParams] = useSearchParams(),
    termId = params.get("termId") ?? "",
    options = useQuery({
      queryKey: ["progress-options", user?.id],
      queryFn: api.options,
    });
  useEffect(() => {
    const terms = options.data?.terms;
    if (!termId && terms?.[0] && !options.isFetching)
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set("termId", preferredWorkflowTerm(terms)!.id);
          return next;
        },
        { replace: true },
      );
  }, [termId, options.data, options.isFetching, setParams]);
  return { termId, options, setParams };
}

/* ═════════ Hộp thư: báo cáo cần nhận xét (giảng viên) ═════════ */

export function ProgressReviewInboxPage() {
  const { termId, options, setParams } = useTerm(),
    [page, setPage] = useState(1),
    [pending, setPending] = useState("true"),
    [decision, setDecision] = useState(""),
    [search, setSearch] = useState("");
  useEffect(() => setPage(1), [termId]);
  const canReview = !!options.data?.canReview;
  const q: GuidanceMonitorQuery = {
      page,
      limit: 20,
      pending: (pending as "true" | "false") || undefined,
      decision: (decision as GuidanceMonitorQuery["decision"]) || undefined,
      search: search || undefined,
    },
    query = useQuery({
      queryKey: ["progress-inbox", termId, q],
      staleTime: 0,
      queryFn: () => api.inbox(termId, q),
      enabled: !!termId && canReview,
    });
  /** Bộ lọc mặc định: chỉ những bài đang chờ nhận xét. */
  const isDefault = pending === "true" && !decision && !search;
  const clearFilters = () => {
    setPending("true");
    setDecision("");
    setSearch("");
    setPage(1);
  };
  const waitingForTerm = !termId && !!options.data?.terms.length;
  const total = query.data?.total ?? 0;
  return (
    <div className="wf-page">
      <WorkflowHeading path="/guidance/review" />
      <GuidanceSteps current="review" termId={termId} />
      {query.data && isDefault && total > 0 && (
        <div className="wf-block">
          <NextStep
            tone="info"
            icon={<ClipboardCheck size={20} />}
            title={`Có ${total} báo cáo đang chờ bạn nhận xét`}
          >
            Bấm “Nhận xét ngay” ở một bài để đọc báo cáo, chọn kết quả và viết
            nhận xét. Sinh viên được báo ngay khi bạn ghi nhận.
          </NextStep>
        </div>
      )}
      {options.data && !canReview ? (
        <Callout
          tone="warn"
          role="alert"
          icon={<AlertTriangle size={18} />}
          title="Bạn chưa có quyền nhận xét báo cáo"
        >
          Chức năng dành cho GVHD có quyền đánh giá.
        </Callout>
      ) : (
        <>
          <section className="rg-panel mb-5">
            <PanelHead
              title="Báo cáo sinh viên đã nộp"
              description="Mặc định chỉ hiện bài đang chờ bạn nhận xét. Đổi bộ lọc để xem lại các bài đã nhận xét."
              badge={query.data ? `${total} bài` : undefined}
            />
            <Toolbar>
              <TermPicker
                value={termId}
                terms={options.data?.terms}
                onChange={(id) => {
                  setParams({ termId: id });
                  setPage(1);
                }}
              />
              <ToolbarField label="Trạng thái xét">
                <select
                  aria-label="Lọc trạng thái xét"
                  value={pending}
                  onChange={(e) => {
                    setPending(e.target.value);
                    if (e.target.value === "true") setDecision("");
                    setPage(1);
                  }}
                >
                  <option value="true">Chờ đánh giá</option>
                  <option value="false">Đã có đánh giá</option>
                  <option value="">Tất cả bài đã nộp</option>
                </select>
              </ToolbarField>
              <ToolbarField label="Kết quả">
                <select
                  aria-label="Lọc kết quả"
                  value={decision}
                  onChange={(e) => {
                    setDecision(e.target.value);
                    setPending("");
                    setPage(1);
                  }}
                >
                  <option value="">Tất cả</option>
                  <option value="PASS">Đạt</option>
                  <option value="FAIL">Không đạt</option>
                  <option value="REVISION_REQUIRED">Cần sửa</option>
                </select>
              </ToolbarField>
            </Toolbar>
            <FilterBar
              searchControl={{
                value: search,
                label: "Tìm sinh viên hoặc nhiệm vụ",
                onSearch: (value) => {
                  setSearch(value);
                  setPage(1);
                },
              }}
            >
              {null}
            </FilterBar>
          </section>
          <GuidanceState
            loading={
              options.isLoading ||
              waitingForTerm ||
              (!!termId && canReview && query.isLoading)
            }
            error={issue(options.error || query.error)}
            empty={!termId || !query.data?.data.length}
            emptyView={
              !termId ? (
                <NoTermEmpty noun="báo cáo" />
              ) : isDefault ? (
                <WorkflowEmpty
                  icon={<CheckCircle2 size={30} />}
                  title="Không có báo cáo nào đang chờ nhận xét"
                  description="Khi sinh viên nộp báo cáo mới, bài sẽ hiện ở đây. Bạn cũng có thể xem lại những bài đã nhận xét."
                  actions={
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => {
                        setPending("");
                        setPage(1);
                      }}
                    >
                      Xem tất cả bài đã nộp
                    </button>
                  }
                />
              ) : (
                <FilteredEmpty noun="báo cáo" onClear={clearFilters} />
              )
            }
          >
            {query.data && <ProgressTaskList rows={query.data.data} />}
          </GuidanceState>
          {query.data && (
            <Pager
              page={page}
              totalPages={query.data.totalPages}
              total={query.data.total}
              noun="bài"
              onChange={setPage}
              prevLabel="Trước"
              nextLabel="Sau"
            />
          )}
        </>
      )}
    </div>
  );
}

/* ═════════ Chi tiết bài nộp: đọc, đánh giá, xem kết quả ═════════ */

type Step = {
  tone: "info" | "success" | "warn";
  icon: ReactNode;
  title: string;
  text: string;
};

/** Câu "việc tiếp theo" ở đầu trang, viết theo vai trò và tình trạng đánh giá hiện tại. */
function reviewNextStep({
  isStudent,
  canReview,
  canAmend,
  canReopen,
  isCurrent,
  review,
}: {
  isStudent: boolean;
  canReview: boolean;
  canAmend: boolean;
  canReopen: boolean;
  isCurrent: boolean;
  review: ProgressReviewView | null;
}): Step {
  if (!isCurrent)
    return {
      tone: "warn",
      icon: <AlertTriangle size={20} />,
      title: "Đây là bản nộp cũ",
      text: "Không thể đánh giá hoặc sửa đánh giá trên phiên bản này.",
    };
  if (canReview)
    return {
      tone: "info",
      icon: <ClipboardCheck size={20} />,
      title: "Việc của bạn: đọc báo cáo rồi chọn kết quả",
      text: "Đọc nội dung và file bên dưới. Sau đó chọn Đạt, Cần sửa hoặc Không đạt, viết nhận xét và bấm “Ghi nhận đánh giá”.",
    };
  if (canReopen)
    return {
      tone: "warn",
      icon: <AlertTriangle size={20} />,
      title: "Báo cáo này không đạt nên sinh viên chưa nộp lại được",
      text: canAmend
        ? "Muốn cho sinh viên nộp bản mới, điền lý do và hạn nộp lại ở phần “Mở lại báo cáo Không đạt” bên dưới. Nếu đánh giá chưa đúng, bạn cũng có thể sửa đánh giá có lý do."
        : "Muốn cho sinh viên nộp bản mới, điền lý do và hạn nộp lại ở phần “Mở lại báo cáo Không đạt” bên dưới.",
    };
  if (canAmend)
    return {
      tone: "info",
      icon: <ClipboardCheck size={20} />,
      title: `Bài này đã được đánh giá: ${progressDecisionLabel(review?.decision ?? null)}`,
      text: "Nếu cần đổi kết quả, bấm “Sửa đánh giá có lý do”. Đánh giá cũ vẫn được lưu trong lịch sử.",
    };
  if (isStudent) {
    if (review?.decision === "PASS")
      return {
        tone: "success",
        icon: <CheckCircle2 size={20} />,
        title: "GVHD đã đánh giá Đạt",
        text: "Báo cáo này đã hoàn thành, bạn không cần làm thêm.",
      };
    if (review?.decision === "REVISION_REQUIRED")
      return {
        tone: "warn",
        icon: <AlertTriangle size={20} />,
        title: "GVHD yêu cầu bạn sửa báo cáo",
        text: "Đọc nhận xét bên dưới, sửa báo cáo rồi nộp lại trước hạn sửa.",
      };
    if (review?.decision === "FAIL")
      return {
        tone: "warn",
        icon: <AlertTriangle size={20} />,
        title: "Báo cáo này chưa đạt",
        text: "Bạn chỉ nộp lại được sau khi GVHD mở lại báo cáo. Hãy trao đổi với GVHD.",
      };
    return {
      tone: "info",
      icon: <Info size={20} />,
      title: "Báo cáo của bạn đang chờ GVHD nhận xét",
      text: "Khi GVHD đánh giá, kết quả và nhận xét sẽ hiện ngay tại đây.",
    };
  }
  return {
    tone: "info",
    icon: <Info size={20} />,
    title: "Bạn đang ở chế độ xem",
    text: "Chỉ GVHD hiện hành được đánh giá khi hồ sơ, kế hoạch và giai đoạn hợp lệ.",
  };
}

/** Kết quả đánh giá hiện hành, đặt nổi bật để sinh viên đọc trước tiên. */
function ResultCallout({ review }: { review: ProgressReviewView }) {
  if (review.decision === "REVISION_REQUIRED")
    return (
      <Callout
        tone="warn"
        role="status"
        icon={<AlertTriangle size={18} />}
        title="Yêu cầu chỉnh sửa"
      >
        <span className="wg-pre">{review.comment}</span>
        {review.revisionDueAt && (
          <span className="wg-callout-line">
            Hạn sửa: <b>{formatDateTime(review.revisionDueAt)}</b>
          </span>
        )}
      </Callout>
    );
  if (review.decision === "FAIL")
    return (
      <Callout
        tone="danger"
        role="status"
        icon={<AlertTriangle size={18} />}
        title="Báo cáo không đạt"
      >
        Chỉ được nộp lại sau khi GVHD mở lại.
        <span className="wg-callout-line wg-pre">{review.comment}</span>
      </Callout>
    );
  return (
    <Callout
      tone="success"
      role="status"
      icon={<CheckCircle2 size={18} />}
      title="Báo cáo đạt yêu cầu"
    >
      {review.comment ? (
        <span className="wg-pre">{review.comment}</span>
      ) : (
        "GVHD không ghi thêm nhận xét."
      )}
    </Callout>
  );
}

function SubmittedContent({
  c,
  isReviewer,
  downloadError,
  onDownload,
}: {
  c: ProgressReviewContext;
  isReviewer: boolean;
  downloadError: string;
  onDownload: (fileId: string, name: string) => void;
}) {
  const s = c.submission;
  const empty = !s.content && !s.report && !s.changeExplanation;
  return (
    <Section
      icon={<FileText size={20} />}
      title="Bài sinh viên đã nộp"
      description={
        isReviewer
          ? "Đọc kỹ nội dung và các file bên dưới trước khi đánh giá."
          : "Nội dung và file của lần nộp này."
      }
    >
      {s.content && <p className="wg-version-note">{s.content}</p>}
      {s.report && (
        <details className="wg-version-report" open>
          <summary>Nội dung báo cáo</summary>
          <ReportContent value={s.report} />
        </details>
      )}
      {s.changeExplanation && (
        <p className="wg-version-note">
          <strong>Giải trình thay đổi:</strong> {s.changeExplanation}
        </p>
      )}
      {empty && (
        <EmptyNote>
          Lần nộp này không có nội dung chữ, xem các file đính kèm.
        </EmptyNote>
      )}
      {s.files.length ? (
        <div className="wg-version-files">
          {s.files.map((f) => (
            <button
              key={f.id}
              type="button"
              className="btn btn-secondary action-with-icon"
              onClick={() => onDownload(f.id, f.originalName)}
            >
              <Download size={16} aria-hidden="true" />
              Tải {fileKindLabel[f.kind]}: {f.originalName} ({kib(f.sizeBytes)})
            </button>
          ))}
        </div>
      ) : (
        <p className="wd-hint">Chưa có file đã đối soát.</p>
      )}
      {downloadError && (
        <Callout tone="danger" role="alert" title="Chưa tải được file">
          {downloadError}
        </Callout>
      )}
    </Section>
  );
}

export function ProgressReviewDetailPage() {
  const { submissionId = "" } = useParams(),
    client = useQueryClient(),
    key = useKey(),
    { user, isStudent } = useGuidanceRole(),
    [amending, setAmending] = useState(false),
    [epoch, setEpoch] = useState(0),
    [success, setSuccess] = useState(""),
    [downloadError, setDownloadError] = useState("");
  const query = useQuery({
      queryKey: ["progress-review-context", submissionId],
      staleTime: 0,
      queryFn: () => api.context(submissionId),
      refetchOnWindowFocus: false,
    }),
    c = query.data;
  useRecordTerm(c?.termId);
  const save = useMutation({
    mutationFn: (input: ProgressReviewCreate | ProgressReviewAmend) =>
      amending
        ? api.amend(
            c!.effectiveReview!.id,
            input as ProgressReviewAmend,
            key(input),
          )
        : api.record(submissionId, input, key(input)),
    onSuccess: async () => {
      setAmending(false);
      setEpoch((v) => v + 1);
      setSuccess("Đã lưu đánh giá, lịch sử và thông báo cho sinh viên.");
      await Promise.all(
        [
          "progress-review-context",
          "progress-inbox",
          "guidance-dashboard",
          "guidance-task",
          "guidance-tasks",
          "guidance-plan-tasks",
          "task-submission-context",
          "task-submissions",
          "weekly-coverage",
          "guidance-notifications",
          "weekly-summary",
        ].map((k) => client.invalidateQueries({ queryKey: [k] })),
      );
    },
  });
  useEffect(() => {
    if (success)
      document
        .getElementById("danh-gia-thong-bao")
        ?.scrollIntoView?.({ block: "nearest" });
  }, [success]);
  const reload = async () => {
    await query.refetch();
    setAmending(false);
    setEpoch((v) => v + 1);
  };
  const canReview = !!c?.allowedActions.includes("review"),
    canAmend = !!c?.allowedActions.includes("amend"),
    canAct = canReview || canAmend,
    isCurrent = !c || c.currentSubmissionId === c.submission.id,
    review = c?.effectiveReview ?? null,
    isLecturer = user.roles.includes("LECTURER"),
    formOpen = canReview || (amending && canAmend);
  const canReopen = !!c?.canReopen && isCurrent;
  const step = c
    ? reviewNextStep({
        isStudent,
        canReview,
        canAmend,
        canReopen,
        isCurrent,
        review,
      })
    : null;
  const planId =
    (c?.submission.contextSnapshot as { planId?: string } | null)?.planId ?? "";
  return (
    <div className="wf-page wd-page">
      <DetailBack
        to={c ? `/guidance/tasks/${c.taskId}/submissions` : "/guidance/tasks"}
      >
        Báo cáo và lịch sử nộp
      </DetailBack>
      {c ? (
        <DetailHero
          eyebrow={canAct ? "Nhận xét báo cáo" : "Kết quả đánh giá"}
          title={c.taskTitle}
          person={{
            name: c.studentName,
            code: c.studentCode,
            note: c.topicTitle,
          }}
          badges={
            <>
              {!isCurrent && <Pill tone="neutral">Bản nộp cũ</Pill>}
              <DecisionPill decision={review?.decision ?? null} />
            </>
          }
          facts={[
            {
              label: "Lần nộp",
              value: c.submission.versionNumber ?? "Chưa đối soát",
            },
            {
              label: "Nộp lúc",
              value: c.submission.submittedAt
                ? formatDateTime(c.submission.submittedAt)
                : "Chưa đối soát",
            },
            {
              label: "Thời hạn",
              value:
                c.submission.isLate === true
                  ? "Nộp trễ"
                  : c.submission.isLate === false
                    ? "Đúng hạn"
                    : "Chưa xác định đúng/trễ",
            },
            {
              label: "Tuần / mốc",
              value: c.periodLabel ?? "Chưa cấu hình mốc",
            },
          ]}
        >
          {(formOpen ||
            canReopen ||
            (isStudent &&
              isCurrent &&
              review?.decision === "REVISION_REQUIRED")) && (
            <div className="wd-actions wg-hero-actions">
              {formOpen ? (
                <button
                  type="button"
                  className="btn btn-primary action-with-icon"
                  onClick={() =>
                    document
                      .getElementById("danh-gia")
                      ?.scrollIntoView?.({ block: "start" })
                  }
                >
                  <ClipboardCheck size={16} aria-hidden="true" />
                  Viết nhận xét ngay
                </button>
              ) : canReopen ? (
                <button
                  type="button"
                  className="btn btn-primary action-with-icon"
                  onClick={() =>
                    document
                      .getElementById("mo-lai")
                      ?.scrollIntoView?.({ block: "start" })
                  }
                >
                  <RotateCcw size={16} aria-hidden="true" />
                  Mở lại báo cáo cho sinh viên
                </button>
              ) : (
                <LinkButton
                  primary
                  to={`/guidance/tasks/${c.taskId}/submissions`}
                >
                  Nộp lại báo cáo
                </LinkButton>
              )}
            </div>
          )}
        </DetailHero>
      ) : (
        <PendingHero
          title={isLecturer ? "Nhận xét báo cáo" : "Kết quả đánh giá báo cáo"}
        />
      )}
      {success && (
        <div id="danh-gia-thong-bao">
          <Callout
            tone="success"
            role="status"
            icon={<CheckCircle2 size={18} />}
            title={success}
          >
            {isLecturer && (
              <Link className="wg-inline-link" to="/guidance/review">
                Về danh sách báo cáo chờ nhận xét
              </Link>
            )}
          </Callout>
        </div>
      )}
      {step && !success && (
        <NextStep tone={step.tone} icon={step.icon} title={step.title}>
          {step.text}
        </NextStep>
      )}
      <GuidanceState loading={query.isLoading} error={issue(query.error)} />
      {c && (
        <div className="wd-layout">
          <div className="wd-main">
            {review && <ResultCallout review={review} />}
            {!isStudent && !canAct && isCurrent && (
              <ReadinessCallout
                codes={c.readiness}
                title="Vì sao bạn chưa đánh giá được:"
              />
            )}
            <SubmittedContent
              c={c}
              isReviewer={canReview}
              downloadError={downloadError}
              onDownload={(fileId, name) => {
                setDownloadError("");
                void submissionApi
                  .download(c.submission.id, fileId, name)
                  .catch((e) =>
                    setDownloadError(issue(e) ?? "Không tải được file."),
                  );
              }}
            />
            {c.canReopen && (
              <div id="mo-lai">
                <ReopenReportForm
                  submissionId={submissionId}
                  taskRevision={c.taskRevision}
                  onSaved={async () => {
                    await query.refetch();
                    await client.invalidateQueries({
                      queryKey: ["task-submission-context"],
                    });
                  }}
                />
              </div>
            )}
            {save.error && (
              <Callout
                tone="danger"
                role="alert"
                title="Chưa lưu được đánh giá"
              >
                {issue(save.error)} Nội dung đang nhập được giữ lại; tải bản mới
                trước khi gửi tiếp.
                <span className="wg-callout-line">
                  <button
                    type="button"
                    className="btn btn-secondary action-with-icon"
                    onClick={reload}
                  >
                    <Download size={16} aria-hidden="true" />
                    Tải phiên bản hiện tại
                  </button>
                </span>
              </Callout>
            )}
            {formOpen && (
              <div id="danh-gia">
                <ProgressReviewForm
                  key={`${submissionId}-${epoch}-${amending}`}
                  context={c}
                  amending={amending}
                  busy={save.isPending}
                  onSave={(v) => save.mutate(v)}
                  onCancel={amending ? () => setAmending(false) : undefined}
                />
              </div>
            )}
            {canAmend && !amending && (
              <Section
                icon={<Pencil size={20} />}
                title="Cần đổi kết quả?"
                description="Bạn có thể sửa đánh giá kèm lý do. Đánh giá cũ vẫn được giữ trong lịch sử."
              >
                <button
                  type="button"
                  className="btn btn-secondary action-with-icon"
                  onClick={() => setAmending(true)}
                >
                  <Pencil size={16} aria-hidden="true" />
                  Sửa đánh giá có lý do
                </button>
              </Section>
            )}
            <ProgressReviewHistory reviews={c.history} />
          </div>
          <aside className="wd-aside" aria-label="Liên kết liên quan">
            <Section
              title="Đi tới"
              description="Các trang liên quan đến bài nộp này."
            >
              <div className="wg-links">
                {isLecturer && (
                  <Link className="btn btn-secondary" to="/guidance/review">
                    Danh sách báo cáo chờ nhận xét
                  </Link>
                )}
                <Link
                  className="btn btn-secondary"
                  to={`/guidance/tasks/${c.taskId}/submissions`}
                >
                  Xem yêu cầu và nộp lại
                </Link>
                <Link
                  className="btn btn-secondary"
                  to={`/guidance/meetings?planId=${planId}`}
                >
                  Nhật ký hướng dẫn
                </Link>
                <Link
                  className="btn btn-secondary"
                  to={`/guidance/plan/${c.proposalId}`}
                >
                  Kế hoạch hướng dẫn
                </Link>
                {canAct && (
                  <Link
                    className="btn btn-secondary"
                    to={`/guidance/plan/${c.proposalId}/tasks/new`}
                  >
                    Giao việc tiếp theo
                  </Link>
                )}
                <button
                  type="button"
                  className="btn btn-secondary action-with-icon"
                  onClick={reload}
                >
                  <Download size={16} aria-hidden="true" />
                  Tải phiên bản hiện tại
                </button>
              </div>
            </Section>
          </aside>
        </div>
      )}
    </div>
  );
}

/* ═════════ Theo dõi tiến độ toàn đợt (Khoa) ═════════ */

const taskMetricRows: Array<{
  label: string;
  tone: Tone;
  hint: string;
  value: (d: { metrics: Record<string, number> }) => number;
  key: string;
}> = [
  {
    label: "Tổng nhiệm vụ",
    tone: "neutral",
    hint: "Trong phạm vi và bộ lọc hiện tại",
    key: "totalTasks",
    value: (d) => d.metrics.totalTasks,
  },
  {
    label: "Đã hoàn thành (Đạt)",
    tone: "success",
    hint: "Đã nộp và được đánh giá Đạt",
    key: "completed",
    value: (d) => d.metrics.completed,
  },
  {
    label: "Nhiệm vụ chưa nộp",
    tone: "neutral",
    hint: "Sinh viên chưa nộp bài",
    key: "notSubmitted",
    value: (d) => d.metrics.notSubmitted,
  },
  {
    label: "Nhiệm vụ quá hạn",
    tone: "danger",
    hint: "Đã quá hạn nộp",
    key: "overdue",
    value: (d) => d.metrics.overdue,
  },
  {
    label: "Cần làm/nộp lại",
    tone: "warn",
    hint: "Trạng thái “Cần làm lại”",
    key: "needsResubmission",
    value: (d) => d.metrics.needsResubmission,
  },
  {
    label: "Không đạt",
    tone: "danger",
    hint: "GVHD đánh giá Không đạt",
    key: "failed",
    value: (d) => d.metrics.failed,
  },
  {
    label: "Cần sửa",
    tone: "warn",
    hint: "GVHD yêu cầu sinh viên sửa",
    key: "revisionRequired",
    value: (d) => d.metrics.revisionRequired,
  },
  {
    label: "Chờ đánh giá",
    tone: "info",
    hint: "Đã nộp, GVHD chưa nhận xét",
    key: "pendingReview",
    value: (d) => d.metrics.pendingReview,
  },
];

export function GuidanceProgressDashboardPage() {
  const { termId, options, setParams } = useTerm(),
    [page, setPage] = useState(1),
    [advisorId, setAdvisor] = useState(""),
    [studentId, setStudent] = useState("");
  useEffect(() => {
    setPage(1);
    setAdvisor("");
    setStudent("");
  }, [termId]);
  const canMonitor = !!options.data?.canMonitor;
  const q: GuidanceMonitorQuery = {
      page,
      limit: 20,
      advisorId: advisorId || undefined,
      studentId: studentId || undefined,
    },
    query = useQuery({
      queryKey: ["guidance-dashboard", termId, q],
      staleTime: 0,
      queryFn: () => api.dashboard(termId, q),
      enabled: !!termId && canMonitor,
    }),
    d = query.data;
  const waitingForTerm = !termId && !!options.data?.terms.length;
  const next: Step | null = d
    ? d.metrics.overdue > 0
      ? {
          tone: "warn",
          icon: <AlertTriangle size={20} />,
          title: `Có ${d.metrics.overdue} nhiệm vụ đã quá hạn`,
          text: "Lọc theo giảng viên hoặc sinh viên rồi mở nhiệm vụ trong bảng bên dưới để xem chi tiết và nhắc việc.",
        }
      : d.metrics.pendingReview > 0
        ? {
            tone: "info",
            icon: <ClipboardCheck size={20} />,
            title: `Có ${d.metrics.pendingReview} bài đang chờ GVHD nhận xét`,
            text: "Bấm “Xem lần nộp” trong bảng bên dưới để xem bài và nhắc GVHD khi cần.",
          }
        : {
            tone: "success",
            icon: <CheckCircle2 size={20} />,
            title: "Chưa có nhiệm vụ nào quá hạn hoặc chờ nhận xét",
            text: "Tiến độ trong phạm vi này đang ổn. Bảng bên dưới liệt kê từng nhiệm vụ.",
          }
    : null;
  return (
    <div className="wf-page">
      <WorkflowHeading path="/guidance/progress" />
      <GuidanceSteps current="progress" termId={termId} />
      {next && (
        <div className="wf-block">
          <NextStep tone={next.tone} icon={next.icon} title={next.title}>
            {next.text}
          </NextStep>
        </div>
      )}
      {options.data && !canMonitor ? (
        <Callout
          tone="warn"
          role="alert"
          icon={<AlertTriangle size={18} />}
          title="Bạn chưa có quyền xem tiến độ toàn đợt"
        >
          Chức năng dành cho Khoa có phạm vi được cấp.
        </Callout>
      ) : (
        <>
          <section className="rg-panel mb-5">
            <PanelHead
              title="Phạm vi theo dõi"
              description="Chọn đợt, rồi lọc theo giảng viên hoặc sinh viên để thu hẹp số liệu bên dưới."
              badge={d ? `${d.tasks.total} nhiệm vụ` : undefined}
            />
            <Toolbar>
              <TermPicker
                value={termId}
                terms={options.data?.terms}
                onChange={(id) => setParams({ termId: id })}
              />
              <ToolbarField label="GVHD">
                <select
                  aria-label="Lọc GVHD"
                  value={advisorId}
                  onChange={(e) => {
                    setAdvisor(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">Tất cả trong phạm vi</option>
                  {d?.advisors.map((a) => (
                    <option value={a.id} key={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </ToolbarField>
              <ToolbarField label="Sinh viên">
                <select
                  aria-label="Lọc sinh viên"
                  value={studentId}
                  onChange={(e) => {
                    setStudent(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">Tất cả trong phạm vi</option>
                  {d?.students.map((s) => (
                    <option value={s.id} key={s.id}>
                      {s.name} · {s.code}
                    </option>
                  ))}
                </select>
              </ToolbarField>
            </Toolbar>
          </section>
          <GuidanceState
            loading={
              options.isLoading ||
              waitingForTerm ||
              (!!termId && canMonitor && query.isLoading)
            }
            error={issue(options.error || query.error)}
            empty={!termId}
            emptyView={<NoTermEmpty noun="số liệu tiến độ" />}
          >
            {d && (
              <>
                <Section
                  icon={<Activity size={20} />}
                  title="Tổng quan nhiệm vụ"
                  description="Các nhóm có thể giao nhau, ví dụ một bài vừa quá hạn vừa chờ đánh giá."
                  aside={<Pill>{formatDateTime(d.asOf)}</Pill>}
                >
                  <Metrics label="Số liệu nhiệm vụ">
                    {taskMetricRows.map((m) => (
                      <Metric
                        key={m.key}
                        label={m.label}
                        value={m.value(d)}
                        tone={m.tone}
                        hint={m.hint}
                        metric={m.label}
                      />
                    ))}
                  </Metrics>
                  <p className="wd-hint">
                    Nhiệm vụ hủy: {d.metrics.cancelled}; dữ liệu cũ chưa đối
                    soát: {d.metrics.legacyUnknown}. Thời điểm thống kê:{" "}
                    {formatDateTime(d.asOf)}.
                  </p>
                </Section>
                <Section
                  icon={<CalendarDays size={20} />}
                  title="Báo cáo tuần của sinh viên"
                  description="Mỗi sinh viên phải nộp một báo cáo cho mỗi tuần. Số liệu tính cả sinh viên chưa có kế hoạch hoặc nhiệm vụ."
                  tone={
                    d.weekly.coverageState === "NOT_CONFIGURED"
                      ? "warn"
                      : "default"
                  }
                >
                  {d.weekly.coverageState === "NOT_CONFIGURED" && (
                    <Callout
                      tone="warn"
                      role="alert"
                      icon={<AlertTriangle size={18} />}
                      title="Cấu hình báo cáo tuần chưa đầy đủ"
                    >
                      Cấu hình tuần/đối tượng/nghĩa vụ chưa đầy đủ. Các số dưới
                      đây chỉ phản ánh phần đã xác định.
                    </Callout>
                  )}
                  <div className="wg-bar-line">
                    <span>
                      Đã nộp <strong>{d.weekly.submitted}</strong> /{" "}
                      {d.weekly.required} báo cáo
                    </span>
                  </div>
                  <ProgressBar
                    value={d.weekly.submitted}
                    max={d.weekly.required}
                    label="Tỷ lệ báo cáo tuần đã nộp"
                  />
                  <Metrics label="Số liệu báo cáo tuần">
                    <Metric
                      label="Tổng nghĩa vụ"
                      value={d.weekly.required}
                      hint="Số báo cáo tuần phải nộp"
                      metric="Tổng nghĩa vụ"
                    />
                    <Metric
                      label="Đã nộp"
                      value={d.weekly.submitted}
                      tone="success"
                      hint="Kể cả bài Cần sửa/Không đạt"
                      metric="Đã nộp"
                    />
                    <Metric
                      label="Chưa nộp"
                      value={d.weekly.missing}
                      tone="warn"
                      hint="Đã đến tuần nhưng chưa nộp"
                      metric="Chưa nộp"
                    />
                    <Metric
                      label="Chưa tới tuần"
                      value={d.weekly.notDue}
                      hint="Tuần chưa bắt đầu"
                      metric="Chưa tới tuần"
                    />
                    <Metric
                      label="Quá hạn chưa nộp"
                      value={d.weekly.overdue}
                      tone="danger"
                      hint="Đã hết hạn nộp báo cáo"
                      metric="Quá hạn chưa nộp"
                    />
                    <Metric
                      label="Chưa có kế hoạch"
                      value={d.weekly.missingPlan}
                      tone="warn"
                      hint="Sinh viên chưa có kế hoạch"
                      metric="Chưa có kế hoạch"
                    />
                    <Metric
                      label="Chưa có nhiệm vụ"
                      value={d.weekly.missingTask}
                      tone="warn"
                      hint="Tuần chưa được giao việc"
                      metric="Chưa có nhiệm vụ"
                    />
                  </Metrics>
                  <p className="wd-hint">
                    Bài Không đạt/Cần sửa vẫn là đã nộp. Thống kê này không xác
                    nhận hoàn thành SV hoặc điều kiện bảo vệ.
                  </p>
                </Section>
                <Section
                  icon={<ClipboardCheck size={20} />}
                  title="Danh sách nhiệm vụ"
                  description="Bấm tên nhiệm vụ để xem chi tiết, hoặc “Xem lần nộp” để đọc bài và nhận xét."
                  aside={<Pill>{d.tasks.total} nhiệm vụ</Pill>}
                >
                  <ProgressTaskTable rows={d.tasks.data} />
                  <Pager
                    page={page}
                    totalPages={d.tasks.totalPages}
                    total={d.tasks.total}
                    noun="nhiệm vụ"
                    onChange={setPage}
                    prevLabel="Trước"
                    nextLabel="Sau"
                  />
                </Section>
              </>
            )}
          </GuidanceState>
        </>
      )}
    </div>
  );
}

/* ═════════ Nhật ký buổi hướng dẫn ═════════ */

const modeLabel = (mode: GuidanceMeetingView["mode"]) =>
  mode === "ONLINE"
    ? "Trực tuyến"
    : mode === "IN_PERSON"
      ? "Trực tiếp"
      : "Dữ liệu cũ chưa đối soát";

export function GuidanceMeetingsPage() {
  const client = useQueryClient();
  const [params] = useSearchParams(),
    planId = params.get("planId") ?? "",
    [page, setPage] = useState(1),
    [editing, setEditing] = useState<GuidanceMeetingView | null>(null),
    [epoch, setEpoch] = useState(0),
    [success, setSuccess] = useState(""),
    key = useKey();
  const query = useQuery({
    queryKey: ["guidance-meetings", planId, page],
    staleTime: 0,
    queryFn: () => api.meetings(planId, page),
    refetchOnWindowFocus: false,
    enabled: !!planId,
  });
  const save = useMutation({
    mutationFn: (v: GuidanceMeetingCreate | GuidanceMeetingAmend) =>
      editing
        ? api.amendMeeting(editing.id, v as GuidanceMeetingAmend, key(v))
        : api.createMeeting(planId, v as GuidanceMeetingCreate, key(v)),
    onSuccess: async () => {
      setEditing(null);
      setEpoch((v) => v + 1);
      setSuccess("Đã lưu nhật ký và lịch sử hướng dẫn.");
      await client.invalidateQueries({ queryKey: ["guidance-context"] });
      await query.refetch();
    },
  });
  useEffect(() => {
    if (editing)
      document
        .getElementById("nhat-ky-bieu-mau")
        ?.scrollIntoView?.({ block: "start" });
  }, [editing]);
  const d = query.data;
  return (
    <div className="wf-page">
      <WorkflowHeading
        path="/guidance/meetings"
        actions={
          <LinkButton
            to={d ? `/guidance/plan/${d.proposalId}` : "/guidance/plan"}
          >
            Xem kế hoạch hướng dẫn
          </LinkButton>
        }
      />
      {!planId && (
        <WorkflowEmpty
          icon={<CalendarDays size={30} />}
          title="Chưa chọn kế hoạch hướng dẫn"
          description="Nhật ký buổi hướng dẫn nằm trong kế hoạch của từng sinh viên. Mở kế hoạch của sinh viên rồi chọn “Nhật ký hướng dẫn”."
          actions={
            <LinkButton to="/guidance/plan">Mở danh sách kế hoạch</LinkButton>
          }
        />
      )}
      <GuidanceState
        loading={!!planId && query.isLoading}
        error={issue(query.error)}
      >
        {d && (
          <>
            <section className="rg-panel mb-5">
              <PanelHead
                title={`Nhật ký của ${d.studentName}`}
                description="Các buổi gặp giữa sinh viên và GVHD. Buổi mới nhất nằm ở trên."
                badge={`${d.total} buổi`}
              />
            </section>
            {d.canCreate && (
              <div id="nhat-ky-bieu-mau">
                <GuidanceMeetingForm
                  key={editing?.id ?? "new-" + epoch}
                  planRevision={d.planRevision}
                  meeting={editing ?? undefined}
                  busy={save.isPending}
                  onSave={(v) => save.mutate(v)}
                  onCancel={editing ? () => setEditing(null) : undefined}
                />
              </div>
            )}
            {!d.canCreate && (
              <ReadinessCallout
                codes={d.readiness}
                title="Chưa thể ghi thêm nhật ký vì:"
              />
            )}
            {save.error && (
              <Callout tone="danger" role="alert" title="Chưa lưu được nhật ký">
                {issue(save.error)} Nội dung đang nhập được giữ lại.
              </Callout>
            )}
            {success && (
              <Callout
                tone="success"
                role="status"
                icon={<CheckCircle2 size={18} />}
                title={success}
              />
            )}
            {!d.data.length && (
              <WorkflowEmpty
                icon={<CalendarDays size={30} />}
                title="Chưa có nhật ký hướng dẫn"
                description={
                  d.canCreate
                    ? "Sau mỗi buổi gặp sinh viên, hãy ghi lại nội dung trao đổi và kết luận ở biểu mẫu phía trên."
                    : "Khi GVHD ghi lại các buổi gặp, nhật ký sẽ hiện ở đây."
                }
              />
            )}
            <div className="wg-versions">
              {d.data.map((m) => (
                <article key={m.id} className="wg-version">
                  <header className="wg-version-head">
                    <h3>{formatDateTime(m.occurredAt)}</h3>
                    <Pill
                      tone={
                        m.mode === "ONLINE"
                          ? "info"
                          : m.mode === "IN_PERSON"
                            ? "success"
                            : "neutral"
                      }
                    >
                      {modeLabel(m.mode)}
                    </Pill>
                  </header>
                  {m.location && (
                    <p className="wg-version-note">
                      <strong>Địa điểm / kết nối:</strong> {m.location}
                    </p>
                  )}
                  <dl className="wg-report">
                    <div>
                      <dt>Nội dung trao đổi</dt>
                      <dd>{m.discussion ?? "Chưa đối soát"}</dd>
                    </div>
                    <div>
                      <dt>Kết luận / việc tiếp theo</dt>
                      <dd>{m.conclusion ?? "Chưa đối soát"}</dd>
                    </div>
                  </dl>
                  {m.canAmend && (
                    <div className="wd-actions">
                      <button
                        type="button"
                        className="btn btn-secondary action-with-icon"
                        onClick={() => setEditing(m)}
                      >
                        <Pencil size={16} aria-hidden="true" />
                        Sửa nhật ký
                      </button>
                    </div>
                  )}
                  <details className="wg-version-report">
                    <summary>Lịch sử thay đổi ({m.history.length})</summary>
                    {!m.history.length && (
                      <p className="wd-hint">Chưa có lần sửa nào.</p>
                    )}
                    {m.history.map((h) => (
                      <div key={h.id} className="wg-history-entry">
                        <p className="wd-hint">
                          <strong>{formatDateTime(h.createdAt)}</strong> · Lý
                          do: {h.reason} · Mã người sửa: {h.actorId}
                        </p>
                        <MeetingHistoryContent snapshot={h.snapshot} />
                      </div>
                    ))}
                  </details>
                </article>
              ))}
            </div>
            <Pager
              page={page}
              totalPages={d.totalPages}
              total={d.total}
              noun="buổi"
              onChange={setPage}
              prevLabel="Trước"
              nextLabel="Sau"
            />
            <div className="wd-actions">
              <button
                type="button"
                className="btn btn-secondary action-with-icon"
                onClick={async () => {
                  await query.refetch();
                  setEditing(null);
                  setEpoch((v) => v + 1);
                }}
              >
                <Download size={16} aria-hidden="true" />
                Tải nhật ký mới nhất
              </button>
            </div>
          </>
        )}
      </GuidanceState>
    </div>
  );
}

/* ═════════ Thông báo ═════════ */

export function GuidanceNotificationsPage() {
  const [page, setPage] = useState(1),
    query = useQuery({
      queryKey: ["guidance-notifications", page],
      staleTime: 0,
      queryFn: () => api.notifications(page),
    }),
    [error, setError] = useState("");
  return (
    <div className="wf-page">
      <WorkflowHeading path="/guidance/notifications" />
      {error && (
        <Callout tone="danger" role="alert">
          {error}
        </Callout>
      )}
      <GuidanceState
        loading={query.isLoading}
        error={issue(query.error)}
        empty={!query.data?.data.length}
        emptyView={
          <WorkflowEmpty
            icon={<Bell size={30} />}
            title="Chưa có thông báo"
            description="Thông báo về kế hoạch, nhiệm vụ, bài nộp và nhận xét của GVHD sẽ hiện ở đây."
          />
        }
      >
        <ul className="wg-notices">
          {query.data?.data.map((n) => {
            const unread = n.status === "UNREAD";
            return (
              <li
                className={`wg-notice${unread ? " is-unread" : ""}`}
                key={n.id}
              >
                <span className="wg-notice-icon" aria-hidden="true">
                  {unread ? <Bell size={20} /> : <CheckCheck size={20} />}
                </span>
                <div className="wg-notice-body">
                  <h2>
                    {n.title}
                    <Pill tone={unread ? "info" : "neutral"}>
                      {unread ? "Chưa đọc" : "Đã đọc"}
                    </Pill>
                  </h2>
                  <p className="wg-notice-text">{n.body}</p>
                  <div className="wg-notice-foot">
                    <span>{formatDateTime(n.createdAt)}</span>
                    {n.link?.startsWith("/guidance/") && (
                      <Link to={n.link} className="btn btn-secondary">
                        Mở hồ sơ liên quan
                      </Link>
                    )}
                    {unread && (
                      <button
                        type="button"
                        className="btn btn-secondary action-with-icon"
                        onClick={async () => {
                          try {
                            await api.read(n.id);
                            await query.refetch();
                          } catch (e) {
                            setError(
                              issue(e) ?? "Không cập nhật được thông báo.",
                            );
                          }
                        }}
                      >
                        <MailCheck size={16} aria-hidden="true" />
                        Đánh dấu đã đọc
                      </button>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </GuidanceState>
      {query.data && (
        <Pager
          page={page}
          totalPages={query.data.totalPages}
          total={query.data.total}
          noun="thông báo"
          onChange={setPage}
          prevLabel="Trước"
          nextLabel="Sau"
        />
      )}
    </div>
  );
}
