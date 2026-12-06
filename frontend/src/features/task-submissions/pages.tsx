import { useRecordTerm } from "../../shared/hooks/use-record-term";
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Download,
  Eye,
  FileText,
  FileUp,
  History,
  Info,
  ListChecks,
  RotateCcw,
  Save,
  Send,
} from "lucide-react";
import React, { useEffect, useRef, useState, type ReactNode } from "react";
import { isAxiosError } from "axios";
import { useParams, useNavigate, useBlocker } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  TaskSubmissionCreateSchema,
  WeeklyReportSubmitSchema,
} from "@doan/shared";
import {
  emptyReport,
  reportGroups,
  reportHints,
  reportLabels,
  REPORT_REQUIRED,
  ReportContent,
} from "./report-fields";
import type {
  SubmissionFileKind,
  SubmissionUploadPolicy,
  TaskSubmissionContext,
  TaskSubmissionView,
  WeeklyReportContent,
} from "@doan/shared";
import { submissionApi as api } from "./api";
import { GuidanceState, TaskStatus } from "../guidance-tasks/components";
import { getErrorMessage } from "../../shared/api/error-message";
import { guidanceApi } from "../guidance-tasks/api";
import {
  Callout,
  Checklist,
  DuePill,
  FormField,
  Pager,
  Pill,
  ProgressBar,
  Section,
  formatDateTime,
  useGuidanceRole,
  type CheckItem,
  type Tone,
} from "../review-groups/guidance-ui";
import { PendingHero, ReadinessCallout } from "../review-groups/guidance-views";
import {
  DetailBack,
  DetailHero,
  EmptyNote,
  NextStep,
  TechDetails,
} from "../review-groups/workflow-detail";
const issue = (e: unknown) =>
  getErrorMessage(e, "Không thể xử lý báo cáo/file.");
const kinds: SubmissionFileKind[] = ["REPORT", "SOURCE", "EVIDENCE"];
const labels = {
  REPORT: "Báo cáo PDF",
  SOURCE: "Mã nguồn ZIP",
  EVIDENCE: "Minh chứng",
};
const mib = (bytes: number) =>
  `${Number((bytes / 1024 / 1024).toFixed(1))} MiB`;
const kib = (bytes: number) => `${(bytes / 1024).toFixed(1)} KiB`;
export function validateSubmissionSelection(
  files: Array<{
    kind: SubmissionFileKind;
    file: Pick<File, "name" | "size" | "type">;
  }>,
  p: SubmissionUploadPolicy,
) {
  for (const kind of kinds) {
    const selected = files.filter((f) => f.kind === kind);
    if (
      (kind !== "EVIDENCE" && selected.length !== 1) ||
      selected.length > p.roles[kind].maxFiles
    )
      return `Cần chọn ${kind === "EVIDENCE" ? "đúng số lượng minh chứng" : "1 " + labels[kind]}.`;
    for (const { file } of selected) {
      const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
      if (!(p.roles[kind].extensions as string[]).includes(ext))
        return `Định dạng ${labels[kind]} không hợp lệ.`;
      if (
        !file.size ||
        file.size >
          Math.min(p.maxFileBytes, p.roles[kind].maxBytes ?? p.maxFileBytes)
      )
        return "File rỗng hoặc vượt dung lượng cấu hình.";
      if (
        Array.from(file.name).some((c) => c.charCodeAt(0) < 32) ||
        /[<>:"/\\|?*‪-‮]/.test(file.name)
      )
        return "Tên file không an toàn.";
    }
  }
  return files.reduce((s, f) => s + f.file.size, 0) > p.maxSubmissionBytes
    ? "Tổng dung lượng vượt cấu hình."
    : null;
}
/** Lời dặn ngắn dưới tên mỗi ô tải file: cần file gì, định dạng nào, tối đa bao nhiêu. */
function uploadRule(kind: SubmissionFileKind, p: SubmissionUploadPolicy) {
  const role = p.roles[kind];
  const limit = mib(Math.min(p.maxFileBytes, role.maxBytes ?? p.maxFileBytes));
  const ext = role.extensions.map((e) => "." + e).join(", ");
  if (kind === "EVIDENCE")
    return `Không bắt buộc. Tối đa ${role.maxFiles} file (${ext}), mỗi file tối đa ${limit}. Ví dụ: ảnh chụp kết quả chạy chương trình.`;
  return kind === "REPORT"
    ? `Chọn đúng 1 file ${ext}, tối đa ${limit}. Đây là quyển báo cáo của tuần này.`
    : `Chọn đúng 1 file ${ext}, tối đa ${limit}. Nén toàn bộ mã nguồn thành một file.`;
}
type Selected = {
  kind: SubmissionFileKind;
  file: File;
  key: string;
  requestKey?: string;
  progress: number;
  uploadId?: string;
  expiresAt?: string;
  error?: string;
};
/** Khung "Hạn nộp" dùng cho cả sinh viên (có nút tải lại) và người xem. */
function DeadlineCard({
  context,
  action,
}: {
  context: TaskSubmissionContext;
  action?: ReactNode;
}) {
  const due = context.effectiveDeadline ?? context.dueDate;
  return (
    <Section
      icon={<CalendarDays size={20} />}
      title="Hạn nộp"
      description="Theo giờ Việt Nam (UTC+7)."
    >
      <p className="wg-deadline">
        <strong>{formatDateTime(due)}</strong>
        <DuePill due={due} />
      </p>
      <p className="wd-hint">
        {context.allowLate === false
          ? "Không nhận bài sau hạn này."
          : "Nộp muộn vẫn được ghi nhận khi giai đoạn hướng dẫn còn mở, nhưng bài sẽ được đánh dấu “Nộp trễ”."}
      </p>
      {action}
    </Section>
  );
}
function SubmissionForm({
  context,
  onSaved,
  onReload,
  onSubmitted,
  below,
}: {
  context: TaskSubmissionContext;
  onSaved: () => Promise<void>;
  onReload: () => Promise<TaskSubmissionContext>;
  /** Báo cho trang biết đã nộp xong, để trang còn lời xác nhận khi biểu mẫu tự đóng lại. */
  onSubmitted?: (message: string) => void;
  /** Phần đặt dưới biểu mẫu, trải hết bề ngang trang (lịch sử các lần nộp). */
  below?: ReactNode;
}) {
  const [files, setFiles] = useState<Selected[]>([]),
    [content, setContent] = useState(context.draft?.content ?? ""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [success, setSuccess] = useState(""),
    [revision, setRevision] = useState(context.taskRevision),
    [selectionEpoch, setSelectionEpoch] = useState(0),
    keys = useRef(new Map<string, string>()),
    p = context.policy!;
  const [report, setReport] = useState({
    ...emptyReport,
    ...context.draft?.report,
  });
  const [changeExplanation, setExplanation] = useState(
    context.draft?.changeExplanation ?? "",
  );
  const [draftRevision, setDraftRevision] = useState(
    context.draftRevision ?? 0,
  );
  const [dirty, setDirty] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const reportValidation = WeeklyReportSubmitSchema.safeParse(report);
  const fieldErrors: Record<string, string> = reportValidation.success
    ? {}
    : Object.fromEntries(
        reportValidation.error.issues.map((i) => [
          String(i.path[0]),
          i.message,
        ]),
      );
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty && currentLocation.pathname !== nextLocation.pathname,
  );
  useEffect(() => {
    if (blocker.state === "blocked") {
      if (window.confirm("Nội dung chưa lưu. Bạn muốn rời trang?"))
        blocker.proceed();
      else blocker.reset();
    }
  }, [blocker]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  async function saveDraft() {
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const body = {
          expectedDraftRevision: draftRevision,
          report,
          changeExplanation,
          content,
        },
        hash = JSON.stringify(body);
      if (!keys.current.has(hash)) keys.current.set(hash, crypto.randomUUID());
      const result = await api.draft(
        context.taskId,
        body,
        keys.current.get(hash)!,
      );
      setDraftRevision(result.draftRevision);
      setDirty(false);
      setSuccess("Đã lưu bản nháp. Bản nháp chưa được tính là đã nộp.");
    } catch (e) {
      setError(issue(e));
    } finally {
      setBusy(false);
    }
  }
  const update = (key: string, changes: Partial<Selected>) =>
    setFiles((items) =>
      items.map((f) => (f.key === key ? { ...f, ...changes } : f)),
    );
  async function upload() {
    setError("");
    setSuccess("");
    const invalid = validateSubmissionSelection(files, p);
    if (invalid) {
      setError(invalid);
      return;
    }
    setBusy(true);
    try {
      for (const f of files) {
        if (f.uploadId && Date.parse(f.expiresAt!) > Date.now()) continue;
        const requestKey = f.uploadId
          ? crypto.randomUUID()
          : (f.requestKey ?? f.key);
        update(f.key, { requestKey });
        update(f.key, { progress: 0, error: undefined });
        try {
          const result = await api.stage(
            context.taskId,
            f.kind,
            f.file,
            requestKey,
            (percent) => update(f.key, { progress: percent }),
          );
          update(f.key, {
            uploadId: result.id,
            expiresAt: result.expiresAt,
            progress: 100,
          });
        } catch (e) {
          const code = isAxiosError<{ error?: { code?: string } }>(e)
            ? e.response?.data.error?.code
            : undefined;
          update(f.key, {
            error: issue(e),
            ...([
              "UPLOAD_EXPIRED",
              "UPLOAD_FAILED",
              "FILE_POLICY_CHANGED",
            ].includes(code ?? "")
              ? {
                  requestKey: crypto.randomUUID(),
                  uploadId: undefined,
                  expiresAt: undefined,
                }
              : {}),
          });
          throw e;
        }
      }
      setSuccess("Đã tải file lên. Bấm “Xác nhận nộp” để gửi bài chính thức.");
    } catch (e) {
      setError(issue(e));
    } finally {
      setBusy(false);
    }
  }
  async function submit() {
    if (
      !window.confirm(
        "Xác nhận nộp chính thức? Nội dung và hai file sẽ được lưu thành phiên bản không thể chỉnh sửa.",
      )
    )
      return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const input = TaskSubmissionCreateSchema.parse({
        expectedTaskRevision: revision,
        uploadIds: files.map((f) => f.uploadId),
        content,
        report,
        changeExplanation,
      });
      if (files.some((f) => Date.parse(f.expiresAt!) <= Date.now()))
        throw Error("File staging đã hết hạn; chọn và tải lại file.");
      const hash = JSON.stringify(input);
      if (!keys.current.has(hash)) keys.current.set(hash, crypto.randomUUID());
      await api.submit(context.taskId, input, keys.current.get(hash)!);
      setDirty(false);
      setFiles([]);
      setSelectionEpoch((v) => v + 1);
      setContent("");
      await onSaved();
      const message =
        "Đã nộp báo cáo và source. Hệ thống giữ lịch sử; chưa có kết quả đánh giá.";
      onSubmitted?.(message);
      const latest = await onReload();
      setRevision(latest.taskRevision);
      setSuccess(message);
    } catch (e) {
      setError(issue(e));
    } finally {
      setBusy(false);
    }
  }
  const weekly = !!context.isWeekly;
  const selectionError = validateSubmissionSelection(files, p);
  const allStaged = files.length > 0 && files.every((f) => !!f.uploadId);
  const missingLabels = Object.keys(fieldErrors).map(
    (k) => reportLabels[k as keyof WeeklyReportContent] ?? k,
  );
  const submitDisabled =
    busy ||
    (weekly && !reportValidation.success) ||
    (!!context.requiresChangeExplanation && !changeExplanation.trim()) ||
    !!selectionError ||
    files.some((f) => !f.uploadId);
  const steps: CheckItem[] = [];
  if (weekly)
    steps.push({
      state: reportValidation.success ? "ok" : "todo",
      title: "Điền đủ các mục bắt buộc của báo cáo",
      detail: reportValidation.success
        ? "Đã đủ nội dung bắt buộc."
        : `Còn thiếu: ${missingLabels.join(", ")}.`,
    });
  if (context.requiresChangeExplanation)
    steps.push({
      state: changeExplanation.trim() ? "ok" : "todo",
      title: "Giải trình thay đổi so với bản trước",
      detail: "Cho GVHD biết bạn đã sửa những gì.",
    });
  steps.push({
    state: selectionError ? "todo" : "ok",
    title: "Chọn file báo cáo PDF và mã nguồn ZIP",
    detail: selectionError ?? "Đã chọn đủ file hợp lệ.",
  });
  steps.push({
    state: allStaged ? "ok" : "todo",
    title: "Bấm “Tải file lên”",
    detail: allStaged
      ? "File đã tải lên, sẵn sàng để nộp."
      : "Hệ thống kiểm tra file trước khi bạn nộp chính thức.",
  });
  steps.push({
    state: "todo",
    title: "Bấm “Xác nhận nộp”",
    detail: "Sau khi nộp, bài được lưu thành một lần nộp và không sửa được.",
  });
  const prep = steps.slice(0, -1);
  const prepDone = prep.filter((s) => s.state === "ok").length;
  const nextTodo = steps.find((s) => s.state !== "ok");
  const reportField = (key: keyof WeeklyReportContent) => {
    const label = reportLabels[key];
    const message = weekly && touched[key] ? fieldErrors[key] : undefined;
    return (
      <FormField
        key={key}
        label={label}
        hint={reportHints[key]}
        required={weekly && REPORT_REQUIRED.includes(key)}
      >
        <textarea
          aria-label={label}
          className="w-full rounded border p-2"
          rows={3}
          maxLength={5000}
          disabled={busy}
          aria-invalid={!!message}
          aria-describedby={message ? `report-error-${key}` : undefined}
          onBlur={() => setTouched((v) => ({ ...v, [key]: true }))}
          value={report[key]}
          onChange={(e) => {
            setReport((v) => ({ ...v, [key]: e.target.value }));
            setDirty(true);
          }}
        />
        {message && (
          <span id={`report-error-${key}`} className="wg-field-error">
            {message}
          </span>
        )}
      </FormField>
    );
  };
  const uploadCard = (kind: SubmissionFileKind) => {
    const mine = files.filter((f) => f.kind === kind);
    const staged = mine.length > 0 && mine.every((f) => !!f.uploadId);
    return (
      <div key={kind} className={`wg-upload${staged ? " is-ready" : ""}`}>
        <div className="wg-upload-head">
          <span className="wg-upload-icon" aria-hidden="true">
            {staged ? <CheckCircle2 size={20} /> : <FileUp size={20} />}
          </span>
          <div>
            <div className="wg-upload-title">
              {labels[kind]}
              <Pill tone={kind === "EVIDENCE" ? "neutral" : "warn"}>
                {kind === "EVIDENCE" ? "Tùy chọn" : "Bắt buộc"}
              </Pill>
              {mine.length > 0 && (
                <Pill tone={staged ? "success" : "info"}>
                  {staged ? "Đã tải lên" : "Đã chọn, chưa tải lên"}
                </Pill>
              )}
            </div>
            <p className="wg-upload-rule">{uploadRule(kind, p)}</p>
          </div>
        </div>
        <input
          key={kind + selectionEpoch}
          type="file"
          aria-label={labels[kind]}
          multiple={kind === "EVIDENCE"}
          accept={p.roles[kind].extensions.map((e) => "." + e).join(",")}
          disabled={busy}
          onChange={(e) => {
            const list = Array.from(e.target.files ?? []);
            setFiles((old) => [
              ...old.filter((f) => f.kind !== kind),
              ...list.map((file) => ({
                kind,
                file,
                key: crypto.randomUUID(),
                progress: 0,
              })),
            ]);
            setError("");
            setSuccess("");
          }}
        />
        {mine.map((f) => (
          <div key={f.key} className="wg-file">
            <div className="wg-file-top">
              <span className="wg-file-name">{f.file.name}</span>
              <span>
                {kib(f.file.size)} ·{" "}
                {f.uploadId ? "Đã tải lên" : "Chưa tải lên"}
              </span>
            </div>
            <progress
              aria-label={`Upload ${f.file.name}`}
              max={100}
              value={f.progress}
            />
            <span>{f.progress}% tải file</span>
            {f.error && (
              <p role="alert" className="wg-file-err">
                {f.error}
              </p>
            )}
          </div>
        ))}
      </div>
    );
  };
  return (
    <>
      <div className="wd-layout">
        <div className="wd-main">
          <Section
            icon={<FileText size={20} />}
            title="Nội dung báo cáo"
            description={
              weekly
                ? "Viết ngắn gọn, cụ thể. Mục có dấu * là bắt buộc."
                : "Viết những gì bạn muốn GVHD xem. Các mục đều không bắt buộc."
            }
          >
            {reportGroups.map((group) => (
              <div className="wg-form" key={group.title}>
                <h3 className="wg-group-title">{group.title}</h3>
                <p className="wd-hint">{group.description}</p>
                {group.keys.map(reportField)}
              </div>
            ))}
            <div className="wg-form">
              <h3 className="wg-group-title">Nội dung bổ sung</h3>
              <FormField
                label="Nội dung báo cáo bổ sung"
                hint="Không bắt buộc. Dán thêm nội dung nếu báo cáo ở trên chưa đủ chỗ."
              >
                <textarea
                  aria-label="Nội dung báo cáo bổ sung"
                  className="w-full rounded border p-2"
                  rows={4}
                  value={content}
                  maxLength={20000}
                  disabled={busy}
                  onChange={(e) => {
                    setContent(e.target.value);
                    setDirty(true);
                  }}
                />
              </FormField>
            </div>
          </Section>
          {context.requiresChangeExplanation && (
            <Section
              tone="warn"
              icon={<AlertTriangle size={20} />}
              title="Vì sao bản nộp này khác bản trước?"
              description="Bạn đang nộp lại, GVHD cần biết bạn đã sửa những gì."
            >
              <FormField label="Giải trình thay đổi" required>
                <textarea
                  aria-label="Giải trình thay đổi"
                  className="w-full rounded border p-2"
                  rows={3}
                  disabled={busy}
                  maxLength={5000}
                  value={changeExplanation}
                  onChange={(e) => {
                    setExplanation(e.target.value);
                    setDirty(true);
                  }}
                />
              </FormField>
            </Section>
          )}
          <Section
            icon={<FileUp size={20} />}
            title="File cần nộp"
            description="Làm ba bước: chọn file, bấm “Tải file lên”, rồi bấm “Xác nhận nộp”."
          >
            <div className="wg-uploads">{kinds.map(uploadCard)}</div>
            <Callout
              tone="warn"
              icon={<AlertTriangle size={18} />}
              title="Đừng đưa vào file ZIP"
            >
              Mật khẩu, API key, file .env chứa bí mật hoặc dữ liệu cá nhân
              không cần thiết. Hệ thống không chạy mã nguồn của bạn.
            </Callout>
            <TechDetails
              title="Quy định nộp file"
              items={[
                {
                  label: "File bắt buộc",
                  value: "1 báo cáo PDF và 1 mã nguồn ZIP",
                },
                {
                  label: "Minh chứng",
                  value: `Không bắt buộc, tối đa ${p.roles.EVIDENCE.maxFiles} file`,
                },
                {
                  label: "Dung lượng",
                  value: `Mỗi file tối đa ${mib(p.maxFileBytes)}; cả bài tối đa ${mib(p.maxSubmissionBytes)}`,
                },
                {
                  label: "File đã tải lên",
                  value: `Được giữ ${p.stagingTtlHours} giờ, quá thời gian này bạn phải tải lại`,
                },
                {
                  label: "Sau khi nộp",
                  value:
                    "Mỗi lần nộp được lưu thành một phiên bản trong lịch sử",
                },
              ]}
            />
          </Section>
          {error && (
            <Callout tone="danger" role="alert" title="Chưa thực hiện được">
              {error}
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
          <div className="wg-actionbar wg-actionbar-stack">
            <p className="wd-hint">
              {dirty && (
                <>
                  <Pill tone="warn">Chưa lưu nháp</Pill>{" "}
                </>
              )}
              Việc tiếp theo: <strong>{nextTodo?.title}</strong>
            </p>
            <div className="wg-actionbar-buttons">
              <button
                type="button"
                disabled={busy}
                onClick={() => void saveDraft()}
                className="btn btn-secondary action-with-icon"
              >
                <Save size={16} aria-hidden="true" />
                Lưu nháp
              </button>
              <button
                type="button"
                disabled={busy || !files.length}
                onClick={() => void upload()}
                className="btn btn-secondary action-with-icon"
              >
                <FileUp size={16} aria-hidden="true" />
                {busy ? "Đang xử lý…" : "Tải file lên"}
              </button>
              <button
                type="button"
                disabled={submitDisabled}
                onClick={() => void submit()}
                className="btn btn-primary action-with-icon"
              >
                <Send size={16} aria-hidden="true" />
                Xác nhận nộp
              </button>
            </div>
          </div>
        </div>
        <aside className="wd-aside" aria-label="Hướng dẫn nộp bài">
          <DeadlineCard
            context={context}
            action={
              <div className="wg-card-foot">
                <p className="wd-hint">
                  GVHD vừa đổi hạn hoặc nhiệm vụ? Tải lại để cập nhật; file bạn
                  đã chọn vẫn được giữ.
                </p>
                <button
                  type="button"
                  disabled={busy}
                  className="btn btn-secondary action-with-icon"
                  onClick={async () => {
                    try {
                      const latest = await onReload();
                      setRevision(latest.taskRevision);
                      setError("");
                      setSuccess(
                        "Đã tải trạng thái mới của nhiệm vụ; các file đang chọn vẫn được giữ.",
                      );
                    } catch (e) {
                      setError(issue(e));
                    }
                  }}
                >
                  <RotateCcw size={16} aria-hidden="true" />
                  Tải trạng thái mới
                </button>
              </div>
            }
          />
          <Section
            icon={<ListChecks size={20} />}
            title="Trước khi nộp, bạn cần"
            description="Làm lần lượt từ trên xuống."
          >
            <div className="wg-bar-line">
              <p>
                <span>Đã chuẩn bị</span>
                <strong>
                  {prepDone}/{prep.length} bước
                </strong>
              </p>
              <ProgressBar
                value={prepDone}
                max={prep.length}
                label="Mức độ sẵn sàng nộp bài"
              />
            </div>
            <Checklist label="Các bước nộp báo cáo" items={steps} />
          </Section>
        </aside>
      </div>
      {below}
    </>
  );
}
export function SubmissionHistoryItem({
  submission: s,
  currentId,
  onDownload,
  onViewReview,
}: {
  submission: TaskSubmissionView;
  currentId: string | null;
  onDownload: (submissionId: string, fileId: string, name: string) => void;
  onViewReview?: (submissionId: string) => void;
}) {
  const isCurrent = s.id === currentId;
  const stateLabel =
    s.state === "SUPERSEDED"
      ? "Đã có bản nộp mới"
      : s.state === "REVIEWED"
        ? "Đã ghi nhận đánh giá"
        : s.state === "SUBMITTED"
          ? "Đã nộp"
          : "Legacy — chưa đối soát";
  const stateTone: Tone =
    s.state === "REVIEWED"
      ? "success"
      : s.state === "SUBMITTED"
        ? "info"
        : "neutral";
  const lateTone: Tone =
    s.isLate === true ? "warn" : s.isLate === false ? "success" : "neutral";
  return (
    <article className={`wg-version${isCurrent ? " is-current" : ""}`}>
      <header className="wg-version-head">
        <h3>Lần nộp {s.versionNumber ?? "legacy — chưa đối soát"}</h3>
        {isCurrent && <Pill tone="info">Hiện hành</Pill>}
        <Pill tone={stateTone}>{stateLabel}</Pill>
        <Pill tone={lateTone}>
          {s.isLate === true
            ? "Nộp trễ"
            : s.isLate === false
              ? "Đúng hạn"
              : "Chưa xác định đúng/trễ"}
        </Pill>
      </header>
      <div className="wg-version-meta">
        <span>
          Nộp lúc:{" "}
          <strong>
            {s.submittedAt
              ? formatDateTime(s.submittedAt)
              : "Chưa có metadata thời gian chính thức"}
          </strong>
        </span>
        <span>
          Hạn tại lúc nộp:{" "}
          {s.deadlineSnapshot
            ? formatDateTime(s.deadlineSnapshot)
            : "Chưa đối soát"}
        </span>
        <span>Người nộp: {s.submittedBy ?? "Chưa đối soát"}</span>
      </div>
      {s.content && <p className="wg-version-note">{s.content}</p>}
      {s.report && (
        <details className="wg-version-report" open={isCurrent}>
          <summary>Nội dung báo cáo</summary>
          <ReportContent value={s.report} />
        </details>
      )}
      {s.changeExplanation && (
        <p className="wg-version-note">
          <strong>Giải trình thay đổi:</strong> {s.changeExplanation}
        </p>
      )}
      {s.files.length ? (
        <div className="wg-version-files">
          {s.files.map((f) => (
            <button
              key={f.id}
              type="button"
              className="btn btn-secondary action-with-icon"
              onClick={() => onDownload(s.id, f.id, f.originalName)}
            >
              <Download size={16} aria-hidden="true" />
              Tải {labels[f.kind]}: {f.originalName} ({kib(f.sizeBytes)})
            </button>
          ))}
        </div>
      ) : (
        <p className="wd-hint">Chưa có file private đã đối soát.</p>
      )}
      {onViewReview && (
        <div className="wd-actions">
          <button
            type="button"
            className="btn btn-secondary action-with-icon"
            onClick={() => onViewReview(s.id)}
          >
            <Eye size={16} aria-hidden="true" />
            Xem nhận xét và đánh giá
          </button>
        </div>
      )}
    </article>
  );
}
/** Câu "việc tiếp theo" đầu trang, viết theo vai trò và tình trạng nộp hiện tại. */
function submissionNextStep(
  c: TaskSubmissionContext,
  current: TaskSubmissionView | undefined,
  isStudent: boolean,
): {
  tone: "info" | "success" | "warn";
  icon: ReactNode;
  title: string;
  text: string;
} {
  if (!isStudent)
    return {
      tone: "info",
      icon: <ClipboardList size={20} />,
      title: "Các bài sinh viên đã nộp",
      text: "Mỗi lần nộp là một phiên bản được lưu ở bên dưới. Bấm “Xem nhận xét và đánh giá” để xem kết quả của từng lần nộp.",
    };
  if (c.canSubmit && c.policy) {
    const due = formatDateTime(c.effectiveDeadline ?? c.dueDate);
    return c.requiresChangeExplanation
      ? {
          tone: "warn",
          icon: <Send size={20} />,
          title: "Bạn đang nộp lại báo cáo",
          text: `Sửa theo nhận xét của GVHD, giải trình những chỗ đã đổi rồi nộp trước ${due}.`,
        }
      : {
          tone: "info",
          icon: <Send size={20} />,
          title: "Việc của bạn: nộp báo cáo",
          text: `Điền báo cáo, chọn file PDF và ZIP, bấm “Tải file lên” rồi “Xác nhận nộp” trước ${due}. Chưa làm xong? Bấm “Lưu nháp” để làm tiếp sau.`,
        };
  }
  if (current?.state === "SUBMITTED")
    return {
      tone: "success",
      icon: <CheckCircle2 size={20} />,
      title: "Bài của bạn đang chờ GVHD nhận xét",
      text: `Bạn đã nộp lần ${current.versionNumber ?? "gần nhất"}. Khi GVHD nhận xét, kết quả sẽ hiện ở lịch sử bên dưới.`,
    };
  if (current?.state === "REVIEWED")
    return {
      tone: "info",
      icon: <CheckCircle2 size={20} />,
      title: "GVHD đã nhận xét bài của bạn",
      text: "Bấm “Xem nhận xét và đánh giá” ở lần nộp hiện hành để đọc kết quả.",
    };
  return {
    tone: "warn",
    icon: <AlertTriangle size={20} />,
    title: "Hiện bạn chưa nộp được",
    text: "Xem lý do ở khung bên dưới. Khi đủ điều kiện, biểu mẫu nộp bài sẽ hiện ở đây.",
  };
}
export function TaskSubmissionsPage() {
  const navigate = useNavigate();
  const { id = "" } = useParams(),
    client = useQueryClient(),
    { isStudent } = useGuidanceRole(),
    [page, setPage] = useState(1),
    [downloadError, setDownloadError] = useState(""),
    [notice, setNotice] = useState("");
  const context = useQuery({
      queryKey: ["task-submission-context", id],
      queryFn: () => api.context(id),
    }),
    history = useQuery({
      queryKey: ["task-submissions", id, page],
      queryFn: () => api.list(id, page),
    });
  const task = useQuery({
    queryKey: ["guidance-task", id],
    queryFn: () => guidanceApi.task(id),
  });
  useRecordTerm(task.data?.termId);
  async function refresh() {
    await Promise.all(
      [
        "task-submissions",
        "progress-review-context",
        "progress-inbox",
        "guidance-dashboard",
        "guidance-task",
        "guidance-tasks",
        "guidance-plan-tasks",
        "weekly-coverage",
        "weekly-summary",
      ].map((k) => client.invalidateQueries({ queryKey: [k] })),
    );
  }
  async function reload() {
    const result = await context.refetch();
    if (!result.data) throw result.error;
    return result.data;
  }
  useEffect(() => {
    if (notice)
      document
        .getElementById("nop-bai-thong-bao")
        ?.scrollIntoView?.({ block: "nearest" });
  }, [notice]);
  const t = task.data,
    c = context.data,
    submitting = !!c?.canSubmit && !!c.policy,
    current = history.data?.data.find(
      (s) => s.id === history.data?.currentSubmissionId,
    ),
    next =
      c && !history.isLoading
        ? submissionNextStep(c, current, isStudent)
        : null;
  const historyView = (
    <div id="lich-su-nop">
      <Section
        icon={<History size={20} />}
        title="Lịch sử nộp báo cáo"
        description="Mỗi lần nộp là một phiên bản được lưu lại, lần mới nhất ở trên."
        aside={
          history.data ? <Pill>{history.data.total} lần nộp</Pill> : undefined
        }
      >
        {downloadError && (
          <Callout tone="danger" role="alert" title="Chưa tải được file">
            {downloadError}
          </Callout>
        )}
        <GuidanceState
          loading={history.isLoading}
          error={history.error ? issue(history.error) : undefined}
        >
          {history.data && !history.data.data.length && (
            <EmptyNote>
              Chưa có bài nộp. Tiến độ ghi chú không thay thế báo cáo.
            </EmptyNote>
          )}
          <div className="wg-versions">
            {history.data?.data.map((s) => (
              <SubmissionHistoryItem
                key={s.id}
                submission={s}
                currentId={history.data.currentSubmissionId}
                onViewReview={(sid) => navigate(`/guidance/review/${sid}`)}
                onDownload={(sid, fid, name) => {
                  setDownloadError("");
                  void api
                    .download(sid, fid, name)
                    .catch((e) => setDownloadError(issue(e)));
                }}
              />
            ))}
          </div>
        </GuidanceState>
        {history.data && (
          <Pager
            page={page}
            totalPages={history.data.totalPages}
            total={history.data.total}
            noun="lần nộp"
            onChange={setPage}
          />
        )}
      </Section>
    </div>
  );
  return (
    <div className="wf-page wd-page">
      <DetailBack to={`/guidance/tasks/${id}`}>Chi tiết nhiệm vụ</DetailBack>
      {t ? (
        <DetailHero
          eyebrow={isStudent ? "Nộp báo cáo" : "Bài nộp của sinh viên"}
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
              label: "Hạn nhiệm vụ",
              value: formatDateTime(t.dueDate),
            },
            { label: "GVHD", value: t.advisorName ?? "Chưa xác định" },
            { label: "Đợt đồ án", value: t.termName ?? "Chưa xác định" },
          ]}
        >
          {!!history.data?.data.length && (
            <div className="wd-actions wg-hero-actions">
              <button
                type="button"
                className="btn btn-secondary action-with-icon"
                onClick={() =>
                  document
                    .getElementById("lich-su-nop")
                    ?.scrollIntoView?.({ block: "start" })
                }
              >
                <History size={16} aria-hidden="true" />
                Xem lịch sử các lần nộp
              </button>
            </div>
          )}
        </DetailHero>
      ) : (
        <PendingHero title="Nộp báo cáo" />
      )}
      {!submitting && notice && (
        <div id="nop-bai-thong-bao">
          <Callout
            tone="success"
            role="status"
            icon={<CheckCircle2 size={18} />}
            title={notice}
          />
        </div>
      )}
      {next && !(notice && !submitting) && (
        <NextStep tone={next.tone} icon={next.icon} title={next.title}>
          {next.text}
        </NextStep>
      )}
      <GuidanceState
        loading={context.isLoading}
        error={context.error ? issue(context.error) : undefined}
      />
      {c && submitting ? (
        <SubmissionForm
          key={id}
          context={c}
          onSaved={refresh}
          onReload={reload}
          onSubmitted={setNotice}
          below={historyView}
        />
      ) : (
        <div className={`wd-layout${c ? "" : " wg-single"}`}>
          <div className="wd-main">
            {c && (
              <Section
                tone={isStudent && !current ? "warn" : "default"}
                icon={<Info size={20} />}
                title={
                  !isStudent
                    ? "Bạn đang ở chế độ xem"
                    : current
                      ? "Vì sao chưa nộp thêm được?"
                      : "Hiện bạn chưa nộp được"
                }
                description="Chỉ sinh viên sở hữu hồ sơ hợp lệ mới nộp được báo cáo, và chỉ khi giai đoạn hướng dẫn đang mở."
              >
                <ReadinessCallout codes={c.readiness} title="Lý do:" />
              </Section>
            )}
            {historyView}
          </div>
          {c && (
            <aside className="wd-aside" aria-label="Thông tin hạn nộp">
              <DeadlineCard context={c} />
            </aside>
          )}
        </div>
      )}
    </div>
  );
}
