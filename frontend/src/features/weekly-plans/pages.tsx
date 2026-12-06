import React, { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Download,
  History,
  Info,
  Pencil,
  Plus,
  Save,
} from "lucide-react";
import { WeeklyPlanCreateSchema, WeeklyPlanUpdateSchema } from "@doan/shared";
import type {
  WeeklyPlanView,
  WeeklyQuery,
  WeeklyStudentRow,
  WeeklySummary,
} from "@doan/shared";
import { weeklyApi as api } from "./api";
import {
  GuidanceState,
  fromVietnamInput,
  toVietnamInput,
} from "../guidance-tasks/components";
import { getErrorMessage } from "../../shared/api/error-message";
import {
  preferredWorkflowTerm,
  useWorkflowTerms,
} from "../../shared/hooks/use-workflow-terms";
import { WorkflowHeading } from "../review-groups/workflow-heading";
import {
  Callout,
  DuePill,
  FieldRow,
  FormField,
  GuidanceSteps,
  Metric,
  Metrics,
  Pager,
  Pill,
  Section,
  TermPicker,
  Toolbar,
  ToolbarField,
  formatDate,
  formatDateTime,
  formatDayMonth,
  useGuidanceRole,
  type Tone,
} from "../review-groups/guidance-ui";
import {
  FilteredEmpty,
  NoTermEmpty,
  PanelHead,
} from "../review-groups/guidance-views";
import {
  EmptyNote,
  NextStep,
  Timeline,
} from "../review-groups/workflow-detail";
import { WorkflowEmpty } from "../review-groups/workflow-ui";
import { useDebouncedValue } from "../../shared/hooks/use-debounced-value";
import { keepPreviousInScope } from "../../shared/data/keep-previous";

const statusLabels = {
  NOT_SUBMITTED: "Chưa nộp",
  PENDING: "Chờ đánh giá",
  PASS: "Đạt",
  FAIL: "Không đạt",
  REVISION_REQUIRED: "Cần sửa",
  LATE: "Nộp muộn",
};
const statusTone: Record<keyof typeof statusLabels, Tone> = {
  NOT_SUBMITTED: "neutral",
  PENDING: "info",
  PASS: "success",
  FAIL: "danger",
  REVISION_REQUIRED: "warn",
  LATE: "warn",
};
/** Thứ tự các ô số liệu: việc cần chú ý nhất đứng trước. */
const metricOrder = [
  "NOT_SUBMITTED",
  "PENDING",
  "REVISION_REQUIRED",
  "PASS",
  "FAIL",
  "LATE",
] as const;
export function csvCell(v: unknown) {
  const text = String(v ?? "");
  return (
    '"' +
    (/^[\s]*[=+@-]/.test(text) ? "'" : "") +
    text.replace(/"/g, '""') +
    '"'
  );
}

/** "13/11 – 20/11/2026" khi cùng năm, để dòng ngày ngắn gọn trên thẻ tuần. */
function weekRange(start: string, end: string) {
  return formatDate(start).slice(-4) === formatDate(end).slice(-4)
    ? `${formatDayMonth(start)} – ${formatDate(end)}`
    : `${formatDate(start)} – ${formatDate(end)}`;
}

/** Trạng thái của một tuần: nhãn, màu và lớp hiển thị. */
function weekState(state: string | null) {
  return state === "DRAFT"
    ? { text: "Nháp", tone: "warn" as Tone, className: "is-draft" }
    : state === "LOCKED"
      ? { text: "Đã khóa", tone: "neutral" as Tone, className: "is-locked" }
      : { text: "Đã công bố", tone: "success" as Tone, className: "is-open" };
}
/** Việc tiếp theo có thể làm với tuần: đang mở thì khóa, còn lại thì công bố/mở lại. */
function stateAction(state: string | null) {
  return state === "OPEN"
    ? {
        label: "Khóa tuần",
        hint: "Sinh viên sẽ không nộp thêm được báo cáo cho tuần này.",
      }
    : state === "DRAFT"
      ? {
          label: "Công bố tuần",
          hint: "Sinh viên sẽ thấy tuần này và nộp được báo cáo.",
        }
      : {
          label: "Mở lại tuần",
          hint: "Sinh viên nộp được báo cáo cho tuần này trở lại.",
        };
}

function PlanForm({
  value,
  onSave,
  onCancel,
  busy,
}: {
  value?: WeeklyPlanView;
  onSave: (v: unknown) => Promise<void>;
  onCancel: () => void;
  busy: boolean;
}) {
  const [error, setError] = useState("");
  const [allowLate, setAllowLate] = useState(value?.allowLate ?? true);
  return (
    <form
      className="wg-form"
      onSubmit={async (e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        setError("");
        try {
          const body = {
            ordinal: Number(data.get("ordinal")),
            label: data.get("label"),
            description: data.get("description"),
            startsAt: fromVietnamInput(String(data.get("startsAt"))),
            endsAt: fromVietnamInput(String(data.get("endsAt"))),
            reportDueAt: fromVietnamInput(String(data.get("reportDueAt"))),
            expectedDeliverables: data.get("expectedDeliverables"),
            allowLate: data.get("allowLate") === "on",
          };
          await onSave(
            value
              ? WeeklyPlanUpdateSchema.parse({
                  ...body,
                  expectedRevision: value.revision,
                  reason: data.get("reason"),
                })
              : WeeklyPlanCreateSchema.parse(body),
          );
        } catch (e) {
          setError(
            getErrorMessage(e, "Kiểm tra các trường và khoảng thời gian tuần."),
          );
        }
      }}
    >
      <fieldset disabled={busy}>
        <Section
          icon={<CalendarDays size={20} />}
          title={value ? `Điều chỉnh ${value.label}` : "Tạo kế hoạch tuần"}
          description="Thời gian theo giờ Việt Nam (UTC+7). Thay đổi hạn không làm đổi nhãn đúng hạn của bản đã nộp."
        >
          <FieldRow>
            <FormField
              label="Số tuần"
              required
              hint="Thứ tự của tuần trong đợt, ví dụ 4."
            >
              <input
                aria-label="Số tuần"
                className="w-full rounded border p-2"
                name="ordinal"
                type="number"
                min="1"
                max="520"
                required
                defaultValue={value?.ordinal ?? 1}
              />
            </FormField>
            <FormField
              label="Tiêu đề"
              required
              hint="Ví dụ: Tuần 4 – Thiết kế chi tiết."
            >
              <input
                aria-label="Tiêu đề"
                className="w-full rounded border p-2"
                name="label"
                required
                maxLength={255}
                defaultValue={value?.label}
              />
            </FormField>
          </FieldRow>
          <FieldRow>
            <FormField label="Bắt đầu" required>
              <input
                aria-label="Bắt đầu"
                className="w-full min-w-0 rounded border p-2"
                name="startsAt"
                type="datetime-local"
                required
                defaultValue={value ? toVietnamInput(value.startsAt) : ""}
              />
            </FormField>
            <FormField label="Kết thúc" required>
              <input
                aria-label="Kết thúc"
                className="w-full min-w-0 rounded border p-2"
                name="endsAt"
                type="datetime-local"
                required
                defaultValue={value ? toVietnamInput(value.endsAt) : ""}
              />
            </FormField>
          </FieldRow>
          <FormField
            label="Hạn nộp"
            required
            hint="Sinh viên cần nộp báo cáo của tuần này trước thời điểm này."
          >
            <input
              aria-label="Hạn nộp"
              className="w-full min-w-0 rounded border p-2"
              name="reportDueAt"
              type="datetime-local"
              required
              defaultValue={value ? toVietnamInput(value.reportDueAt) : ""}
            />
          </FormField>
        </Section>
        <Section
          icon={<Info size={20} />}
          title="Nội dung của tuần"
          description="Sinh viên đọc phần này để biết tuần này cần làm và nộp gì."
        >
          <FormField label="Mô tả" hint="Không bắt buộc.">
            <textarea
              aria-label="Mô tả"
              className="w-full rounded border p-2"
              name="description"
              rows={3}
              defaultValue={value?.description}
              maxLength={20000}
            />
          </FormField>
          <FormField
            label="Kết quả mong đợi"
            required
            hint="Ví dụ: Báo cáo tiến độ và mã nguồn."
          >
            <textarea
              aria-label="Kết quả mong đợi"
              className="w-full rounded border p-2"
              name="expectedDeliverables"
              rows={3}
              required
              defaultValue={
                value?.expectedDeliverables ?? "Báo cáo tiến độ và mã nguồn"
              }
              maxLength={20000}
            />
          </FormField>
          <label className={`wd-confirm${allowLate ? " is-checked" : ""}`}>
            <input
              name="allowLate"
              type="checkbox"
              checked={allowLate}
              onChange={(e) => setAllowLate(e.target.checked)}
            />
            <span>
              Cho phép nộp muộn lần đầu khi giai đoạn hướng dẫn còn mở
            </span>
          </label>
        </Section>
        {value && (
          <Section
            icon={<Save size={20} />}
            title="Vì sao điều chỉnh?"
            description="Lý do được lưu vào lịch sử thay đổi của tuần."
          >
            <FormField label="Lý do điều chỉnh" required>
              <input
                aria-label="Lý do điều chỉnh"
                name="reason"
                className="w-full rounded border p-2"
                required
                maxLength={2000}
              />
            </FormField>
          </Section>
        )}
        <div className="wg-actionbar">
          <p className="wd-hint">
            Kiểm tra kỹ ngày giờ rồi bấm “Lưu kế hoạch tuần”.
          </p>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onCancel}
          >
            Hủy
          </button>
          <button className="btn btn-primary action-with-icon">
            <Save size={16} aria-hidden="true" />
            {busy ? "Đang lưu…" : "Lưu kế hoạch tuần"}
          </button>
        </div>
        {error && (
          <Callout tone="danger" title="Chưa lưu được">
            {error}
          </Callout>
        )}
      </fieldset>
    </form>
  );
}

function WeekCard({
  plan: p,
  busy,
  onEdit,
  onHistory,
  onState,
}: {
  plan: WeeklyPlanView;
  busy: boolean;
  onEdit: () => void;
  onHistory: () => void;
  onState: (reason: string) => Promise<void>;
}) {
  const [asking, setAsking] = useState(false),
    [reason, setReason] = useState(""),
    [error, setError] = useState("");
  const info = weekState(p.state),
    action = stateAction(p.state);
  async function confirm() {
    setError("");
    try {
      await onState(reason.trim());
      setAsking(false);
      setReason("");
    } catch (e) {
      setError(getErrorMessage(e, "Không thể xử lý yêu cầu."));
    }
  }
  return (
    <li className={`wg-week ${info.className}`}>
      <div className="wg-week-head">
        <span className="wg-week-no" aria-hidden="true">
          {p.ordinal}
        </span>
        <div className="wg-week-title">
          <h3>{p.label}</h3>
          <p>{weekRange(p.startsAt, p.endsAt)}</p>
        </div>
        <Pill tone={info.tone}>{info.text}</Pill>
      </div>
      <dl className="wg-week-list">
        <div>
          <dt>Hạn nộp báo cáo</dt>
          <dd>
            {formatDateTime(p.reportDueAt)}{" "}
            <DuePill due={p.reportDueAt} hidden={p.state !== "OPEN"} />
          </dd>
        </div>
        <div>
          <dt>Kết quả mong đợi</dt>
          <dd>{p.expectedDeliverables}</dd>
        </div>
        <div>
          <dt>Nộp muộn</dt>
          <dd>
            {p.allowLate
              ? "Được nhận khi giai đoạn còn mở"
              : "Không nhận sau hạn"}
          </dd>
        </div>
      </dl>
      {p.description && <p className="wg-week-text">{p.description}</p>}
      {p.canManage && (
        <div className="wg-week-actions">
          <button
            type="button"
            className="btn btn-secondary action-with-icon"
            onClick={onEdit}
          >
            <Pencil size={16} aria-hidden="true" />
            Điều chỉnh
          </button>
          <button
            type="button"
            disabled={busy}
            className="btn btn-secondary"
            onClick={() => setAsking((v) => !v)}
          >
            {action.label}
          </button>
          <button
            type="button"
            className="btn btn-secondary action-with-icon"
            onClick={onHistory}
          >
            <History size={16} aria-hidden="true" />
            Lịch sử
          </button>
        </div>
      )}
      {asking && (
        <form
          className="wg-week-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (reason.trim()) void confirm();
          }}
        >
          <FormField
            label={`Lý do ${action.label.toLowerCase()}`}
            required
            hint={`${action.hint} Lý do được lưu vào lịch sử của tuần.`}
          >
            <input
              aria-label="Lý do công bố/mở/khóa tuần"
              className="w-full rounded border p-2"
              maxLength={2000}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </FormField>
          {error && (
            <Callout tone="danger" title="Chưa thực hiện được">
              {error}
            </Callout>
          )}
          <div className="wd-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setAsking(false);
                setReason("");
                setError("");
              }}
            >
              Hủy
            </button>
            <button
              className="btn btn-primary"
              disabled={busy || !reason.trim()}
            >
              Xác nhận: {action.label}
            </button>
          </div>
        </form>
      )}
    </li>
  );
}

/** Dòng nhắc việc đầu trang theo vai trò, chỉ khi không đang lọc dữ liệu. */
function weeksNextStep({
  plans,
  metrics,
  manage,
  isStudent,
  isLecturer,
}: {
  plans?: WeeklyPlanView[];
  metrics?: WeeklySummary["metrics"];
  manage: boolean;
  isStudent: boolean;
  isLecturer: boolean;
}): {
  tone: "info" | "success" | "warn";
  icon: ReactNode;
  title: string;
  text: string;
} | null {
  const drafts = plans?.filter((p) => p.state === "DRAFT").length ?? 0;
  if (manage && drafts > 0)
    return {
      tone: "warn",
      icon: <AlertTriangle size={20} />,
      title: `Có ${drafts} tuần đang ở dạng nháp`,
      text: "Sinh viên chưa thấy và chưa nộp được các tuần này. Bấm “Công bố tuần” trên thẻ tuần khi đã sẵn sàng.",
    };
  if (!metrics) return null;
  if (isStudent && metrics.REVISION_REQUIRED > 0)
    return {
      tone: "warn",
      icon: <AlertTriangle size={20} />,
      title: `GVHD yêu cầu bạn sửa ${metrics.REVISION_REQUIRED} báo cáo`,
      text: "Tìm dòng “Cần sửa” trong bảng bên dưới và bấm “Xem báo cáo” để nộp bản sửa trước hạn sửa.",
    };
  if (isStudent && metrics.PENDING > 0)
    return {
      tone: "info",
      icon: <CheckCircle2 size={20} />,
      title: `${metrics.PENDING} báo cáo của bạn đang chờ GVHD nhận xét`,
      text: "Kết quả sẽ hiện trong bảng bên dưới khi GVHD nhận xét.",
    };
  if (isLecturer && metrics.PENDING > 0)
    return {
      tone: "info",
      icon: <CheckCircle2 size={20} />,
      title: `Có ${metrics.PENDING} báo cáo đang chờ bạn nhận xét`,
      text: "Bấm “Nhận xét” ở dòng tương ứng trong bảng bên dưới.",
    };
  return null;
}

function useTermParam() {
  const [params, setParams] = useSearchParams(),
    term = params.get("termId") ?? "",
    options = useWorkflowTerms("guidance");
  useEffect(() => {
    if (!term && options.data?.[0] && !options.isFetching)
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set("termId", preferredWorkflowTerm(options.data)!.id);
          return next;
        },
        { replace: true },
      );
  }, [term, options.data, options.isFetching, setParams]);
  return { term, setParams, options };
}

export function WeeklyPlansPage() {
  const { term, setParams, options } = useTermParam(),
    { isStudent, isLecturer } = useGuidanceRole();
  const client = useQueryClient(),
    keys = useRef(new Map<string, string>());
  const [editing, setEditing] = useState<WeeklyPlanView | "new" | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [page, setPage] = useState(1),
    [periodId, setPeriod] = useState(""),
    [status, setStatus] = useState("");
  const [studentSearch, setStudentSearch] = useState(""),
    [advisorSearch, setAdvisorSearch] = useState(""),
    [late, setLate] = useState(false);
  const [historyId, setHistoryId] = useState("");
  const formRef = useRef<HTMLDivElement>(null),
    historyRef = useRef<HTMLDivElement>(null);
  const plans = useQuery({
    queryKey: ["weekly-plans", term],
    queryFn: () => api.plans(term),
    enabled: !!term,
  });
  const queryStudentSearch = useDebouncedValue(studentSearch),
    queryAdvisorSearch = useDebouncedValue(advisorSearch);
  const query: WeeklyQuery = {
    page,
    limit: 20,
    periodId: periodId || undefined,
    status: (status || undefined) as WeeklyQuery["status"],
    studentSearch: queryStudentSearch || undefined,
    advisorSearch: queryAdvisorSearch || undefined,
    isLate: late ? "true" : undefined,
  };
  const summary = useQuery({
    queryKey: ["weekly-summary", term, query],
    queryFn: () => api.summary(term, query),
    enabled: !!term,
    placeholderData: keepPreviousInScope("weekly-summary", term),
  });
  const history = useQuery({
    queryKey: ["weekly-history", term, historyId],
    queryFn: () => api.history(term, historyId),
    enabled: !!historyId,
  });
  useEffect(() => {
    if (editing) formRef.current?.scrollIntoView?.({ block: "start" });
  }, [editing]);
  useEffect(() => {
    if (historyId) historyRef.current?.scrollIntoView?.({ block: "start" });
  }, [historyId]);
  const manage = options.data?.find((o) => o.id === term)?.canManage;
  async function write(body: unknown, id?: string, state = false) {
    setBusy(true);
    setError("");
    const hash = JSON.stringify({ term, id, state, body });
    if (!keys.current.has(hash)) keys.current.set(hash, crypto.randomUUID());
    try {
      await api.write(term, body, keys.current.get(hash)!, id, state);
      setEditing(null);
      await client.invalidateQueries({ queryKey: ["weekly-plans"] });
      await client.invalidateQueries({ queryKey: ["weekly-summary"] });
      await client.invalidateQueries({ queryKey: ["weekly-history"] });
    } finally {
      setBusy(false);
    }
  }
  async function exportCsv() {
    setBusy(true);
    try {
      const rows: WeeklyStudentRow[] = [];
      let p = 1,
        totalPages = 1;
      do {
        const result = await api.summary(term, {
          ...query,
          page: p++,
          limit: 100,
        });
        rows.push(...result.data);
        totalPages = result.totalPages;
      } while (p <= totalPages);
      const csv = [
        [
          "Tuần",
          "Mã SV",
          "Họ tên",
          "GVHD",
          "Trạng thái",
          "Lần nộp",
          "Nộp muộn",
        ],
        ...rows.map((r) => [
          r.label,
          r.studentCode,
          r.studentName,
          r.advisorName,
          statusLabels[r.status],
          r.versionNumber,
          r.isLate === null ? "" : r.isLate ? "Có" : "Không",
        ]),
      ]
        .map((r) => r.map(csvCell).join(","))
        .join("\r\n");
      const href = URL.createObjectURL(
        new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }),
      );
      const a = document.createElement("a");
      a.href = href;
      a.download = "tien-do-tuan.csv";
      a.click();
      setTimeout(() => URL.revokeObjectURL(href), 1000);
    } catch (e) {
      setError(getErrorMessage(e, "Không thể xử lý yêu cầu."));
    } finally {
      setBusy(false);
    }
  }
  const filtersActive = !!(
    periodId ||
    status ||
    studentSearch ||
    advisorSearch ||
    late
  );
  const clearFilters = () => {
    setPeriod("");
    setStatus("");
    setStudentSearch("");
    setAdvisorSearch("");
    setLate(false);
    setPage(1);
  };
  const waitingForTerm = !term && (options.isLoading || !!options.data?.length);
  const next = weeksNextStep({
    plans: plans.data,
    metrics: filtersActive ? undefined : summary.data?.metrics,
    manage: !!manage,
    isStudent,
    isLecturer,
  });
  const historyPlan = plans.data?.find((p) => p.id === historyId);
  return (
    <div className="wf-page">
      <WorkflowHeading
        path="/guidance/weeks"
        actions={
          manage ? (
            <button
              type="button"
              className="btn btn-primary action-with-icon"
              onClick={() => setEditing("new")}
            >
              <Plus size={16} aria-hidden="true" />
              Tạo tuần mới
            </button>
          ) : undefined
        }
      />
      <GuidanceSteps current="weeks" termId={term} />
      {next && (
        <div className="wf-block">
          <NextStep tone={next.tone} icon={next.icon} title={next.title}>
            {next.text}
          </NextStep>
        </div>
      )}
      <section className="rg-panel mb-5">
        <PanelHead
          title="Đợt đồ án"
          description="Lịch tuần và tình hình nộp báo cáo được tính theo từng đợt."
          badge={plans.data ? `${plans.data.length} tuần` : undefined}
        />
        <Toolbar>
          <TermPicker
            value={term}
            terms={options.data}
            onChange={(id) => {
              setParams({ termId: id });
              setPage(1);
              setPeriod("");
              setEditing(null);
              setHistoryId("");
            }}
          />
        </Toolbar>
      </section>
      {error && (
        <Callout tone="danger" title="Chưa thực hiện được">
          {error}
        </Callout>
      )}
      {editing && (
        <div ref={formRef}>
          <PlanForm
            key={editing === "new" ? term : editing.id + editing.revision}
            value={editing === "new" ? undefined : editing}
            busy={busy}
            onCancel={() => setEditing(null)}
            onSave={(body) =>
              write(body, editing === "new" ? undefined : editing.id)
            }
          />
        </div>
      )}
      <section className="rg-panel mb-5" aria-label="Các tuần báo cáo">
        <PanelHead
          title="Các tuần báo cáo"
          description={
            manage
              ? "Tạo từng tuần, đặt hạn nộp rồi công bố để sinh viên thấy và nộp báo cáo."
              : "Mỗi tuần có một hạn nộp báo cáo. Nộp trước hạn để được tính là đúng hạn."
          }
        />
        <div className="wg-panel-body">
          <GuidanceState
            loading={waitingForTerm || (!!term && plans.isLoading)}
            error={
              options.error || plans.error
                ? getErrorMessage(
                    options.error || plans.error,
                    "Không tải được dữ liệu.",
                  )
                : undefined
            }
            empty={!term || plans.data?.length === 0}
            emptyView={
              !term ? (
                <NoTermEmpty noun="tuần báo cáo" />
              ) : manage ? (
                <WorkflowEmpty
                  icon={<CalendarDays size={30} />}
                  title="Chưa có tuần báo cáo nào"
                  description="Tạo từng tuần với ngày bắt đầu, ngày kết thúc và hạn nộp. Sinh viên chỉ thấy và nộp được khi tuần đã được công bố."
                  actions={
                    <button
                      type="button"
                      className="btn btn-primary action-with-icon"
                      onClick={() => setEditing("new")}
                    >
                      <Plus size={16} aria-hidden="true" />
                      Tạo tuần mới
                    </button>
                  }
                />
              ) : (
                <WorkflowEmpty
                  icon={<CalendarDays size={30} />}
                  title="Khoa chưa công bố tuần báo cáo nào"
                  description="Khi Khoa lập và công bố lịch tuần, các tuần cùng hạn nộp sẽ hiện ở đây."
                />
              )
            }
          >
            <ul className="wg-weeks">
              {plans.data?.map((p) => (
                <WeekCard
                  key={p.id}
                  plan={p}
                  busy={busy}
                  onEdit={() => setEditing(p)}
                  onHistory={() => setHistoryId(p.id)}
                  onState={(reason) =>
                    write(
                      {
                        expectedRevision: p.revision,
                        state: p.state === "OPEN" ? "LOCKED" : "OPEN",
                        reason,
                      },
                      p.id,
                      true,
                    )
                  }
                />
              ))}
            </ul>
          </GuidanceState>
        </div>
      </section>
      {historyId && (
        <div ref={historyRef}>
          <Section
            icon={<History size={20} />}
            title={`Lịch sử thay đổi${historyPlan ? ` – ${historyPlan.label}` : " tuần"}`}
            description="Mỗi lần điều chỉnh, công bố hoặc khóa tuần đều được lưu kèm lý do."
            aside={
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setHistoryId("")}
              >
                Đóng
              </button>
            }
          >
            <GuidanceState
              loading={history.isLoading}
              error={
                history.error
                  ? getErrorMessage(history.error, "Không tải được lịch sử.")
                  : undefined
              }
            >
              {history.data?.length ? (
                <Timeline
                  label="Lịch sử thay đổi tuần"
                  items={history.data.map((h) => ({
                    key: h.id,
                    tone: "done" as const,
                    title: h.newValue.reason ?? "Điều chỉnh tuần",
                    meta: formatDateTime(h.createdAt),
                    body: (
                      <>
                        Hạn nộp:{" "}
                        {h.newValue.before?.reportDueAt
                          ? formatDateTime(h.newValue.before.reportDueAt)
                          : "—"}{" "}
                        →{" "}
                        {h.newValue.after?.reportDueAt
                          ? formatDateTime(h.newValue.after.reportDueAt)
                          : "—"}
                      </>
                    ),
                  }))}
                />
              ) : (
                <EmptyNote>Tuần này chưa có thay đổi nào.</EmptyNote>
              )}
            </GuidanceState>
          </Section>
        </div>
      )}
      {term && (
        <section className="rg-panel mb-5" aria-label="Tình hình nộp báo cáo">
          <PanelHead
            title="Tình hình nộp báo cáo"
            description={
              isStudent
                ? "Báo cáo của bạn theo từng tuần. Bấm “Xem báo cáo” để nộp bài hoặc xem nhận xét."
                : "Mỗi dòng là một tuần báo cáo của một sinh viên. Lọc để tìm người chưa nộp hoặc bài cần nhận xét."
            }
            badge={summary.data ? `${summary.data.total} dòng` : undefined}
          />
          <Toolbar>
            <ToolbarField label="Tuần">
              <select
                aria-label="Tuần"
                value={periodId}
                onChange={(e) => {
                  setPeriod(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">Tất cả các tuần</option>
                {plans.data?.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </ToolbarField>
            <ToolbarField label="Trạng thái">
              <select
                aria-label="Trạng thái"
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">Tất cả trạng thái</option>
                {Object.entries(statusLabels)
                  .filter(([k]) => k !== "LATE")
                  .map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
              </select>
            </ToolbarField>
            {!isStudent && (
              <>
                <ToolbarField label="Sinh viên">
                  <input
                    aria-label="Lọc sinh viên"
                    placeholder="Họ tên hoặc mã sinh viên"
                    maxLength={100}
                    value={studentSearch}
                    onChange={(e) => {
                      setStudentSearch(e.target.value);
                      setPage(1);
                    }}
                  />
                </ToolbarField>
                <ToolbarField label="GVHD">
                  <input
                    aria-label="Lọc GVHD"
                    placeholder="Tên giảng viên"
                    maxLength={100}
                    value={advisorSearch}
                    onChange={(e) => {
                      setAdvisorSearch(e.target.value);
                      setPage(1);
                    }}
                  />
                </ToolbarField>
              </>
            )}
            <label className={`wg-toggle${late ? " is-on" : ""}`}>
              <input
                type="checkbox"
                checked={late}
                onChange={(e) => {
                  setLate(e.target.checked);
                  setPage(1);
                }}
              />
              Chỉ bài nộp muộn
            </label>
            <button
              type="button"
              className="btn btn-secondary action-with-icon"
              disabled={busy}
              onClick={() => void exportCsv()}
            >
              <Download size={16} aria-hidden="true" />
              Xuất CSV
            </button>
          </Toolbar>
          <div className="wg-panel-body">
            {summary.data && (
              <Metrics label="Tổng hợp trạng thái báo cáo">
                {metricOrder.map((k) => {
                  const count = summary.data.metrics[k] ?? 0;
                  return (
                    <Metric
                      key={k}
                      label={statusLabels[k]}
                      value={count}
                      tone={count > 0 ? statusTone[k] : "neutral"}
                      metric={statusLabels[k]}
                    />
                  );
                })}
              </Metrics>
            )}
            <GuidanceState
              loading={summary.isLoading}
              error={
                summary.error
                  ? getErrorMessage(summary.error, "Không tải được dữ liệu.")
                  : undefined
              }
              empty={summary.data?.total === 0}
              emptyView={
                filtersActive ? (
                  <FilteredEmpty noun="dòng báo cáo" onClear={clearFilters} />
                ) : (
                  <EmptyNote>
                    Chưa có nghĩa vụ báo cáo trong phạm vi đã chọn.
                  </EmptyNote>
                )
              }
            >
              <div className="wg-table-wrap">
                <table className="wg-table responsive-table">
                  <thead>
                    <tr>
                      <th>Tuần</th>
                      <th>Sinh viên</th>
                      <th>Đề tài / GVHD</th>
                      <th>Nhiệm vụ</th>
                      <th>Báo cáo</th>
                      <th>Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.data?.data.map((r) => (
                      <tr key={r.periodId + r.studentId}>
                        <td data-label="Tuần">
                          <div>
                            <strong>{r.label}</strong>
                            <small>Hạn {formatDateTime(r.dueAt, "—")}</small>
                          </div>
                        </td>
                        <td data-label="Sinh viên">
                          <div>
                            <strong>{r.studentName}</strong>
                            <small>{r.studentCode}</small>
                          </div>
                        </td>
                        <td data-label="Đề tài / GVHD">
                          <div>
                            <strong>{r.topicTitle ?? "Chưa có đề tài"}</strong>
                            <small>
                              {r.advisorName ?? "Chưa có GVHD chính thức"}
                            </small>
                          </div>
                        </td>
                        <td data-label="Nhiệm vụ">
                          <div>{r.taskCount}</div>
                        </td>
                        <td data-label="Báo cáo">
                          <div>
                            <Pill tone={statusTone[r.status]}>
                              {statusLabels[r.status]}
                            </Pill>
                            {r.isLate !== null && (
                              <Pill tone={r.isLate ? "warn" : "success"}>
                                {r.isLate ? "Nộp muộn" : "Đúng hạn"}
                              </Pill>
                            )}
                            {r.versionNumber > 0 && (
                              <small>Lần nộp {r.versionNumber}</small>
                            )}
                            {r.revisionDueAt && (
                              <small>
                                Hạn sửa: {formatDateTime(r.revisionDueAt)}
                              </small>
                            )}
                          </div>
                        </td>
                        <td data-label="Thao tác">
                          <div className="wg-cell-links">
                            {r.taskId ? (
                              <Link
                                className="btn btn-secondary"
                                to={`/guidance/tasks/${r.taskId}/submissions`}
                              >
                                Xem báo cáo
                              </Link>
                            ) : r.proposalId ? (
                              <Link
                                className="btn btn-secondary"
                                to={`/guidance/plan/${r.proposalId}`}
                              >
                                Mở kế hoạch / tạo báo cáo tuần
                              </Link>
                            ) : (
                              <span>Chưa đủ hồ sơ</span>
                            )}
                            {r.submissionId && (
                              <Link
                                className="btn btn-secondary"
                                to={`/guidance/review/${r.submissionId}`}
                              >
                                {isStudent ? "Xem nhận xét" : "Nhận xét"}
                              </Link>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </GuidanceState>
            {summary.data && (
              <Pager
                page={page}
                totalPages={summary.data.totalPages}
                total={summary.data.total}
                noun="dòng"
                onChange={setPage}
              />
            )}
          </div>
        </section>
      )}
    </div>
  );
}
