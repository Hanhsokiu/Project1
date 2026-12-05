import { CalendarClock, CheckCheck, ClipboardList, FileText, Inbox, Save } from "lucide-react";
import React, { useState } from "react";
import { Notice } from "../../shared/components/kit";
import {
  Callout,
  FieldRow,
  FormField,
  Pill,
  Section,
  statusTone,
} from "../review-groups/guidance-ui";
export function GuidanceState({
  loading,
  loadingText = "Đang tải dữ liệu…",
  error,
  empty,
  emptyView,
  emptyTitle = "Chưa có nhiệm vụ hoặc kế hoạch phù hợp",
  emptyText = "Hãy kiểm tra lại đợt đồ án và bộ lọc đang chọn.",
  children,
}: {
  loading?: boolean;
  /** Dòng chữ hiện cùng khung xương khi đang tải. */
  loadingText?: string;
  error?: string;
  empty?: boolean;
  /** Nội dung riêng khi trống (nếu không truyền thì dùng khung mặc định với emptyTitle/emptyText). */
  emptyView?: React.ReactNode;
  emptyTitle?: string;
  emptyText?: string;
  children?: React.ReactNode;
}) {
  if (loading)
    return (
      <div role="status" aria-busy="true" className="wf-loading">
        <p>{loadingText}</p>
        <div className="wf-skeleton" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
      </div>
    );
  if (error) return <Notice tone="danger">{error}</Notice>;
  if (empty)
    return emptyView ? (
      <>{emptyView}</>
    ) : (
      <section className="wf-empty">
        <span className="wf-empty-icon" aria-hidden="true">
          <Inbox size={30} />
        </span>
        <h2>{emptyTitle}</h2>
        <p className="wf-empty-text">{emptyText}</p>
      </section>
    );
  return <>{children}</>;
}
import type {
  GuidancePeriodView,
  GuidanceTaskCreate,
  GuidanceTaskUpdate,
  GuidanceTaskView,
} from "@doan/shared";
import {
  GuidanceTaskCreateSchema,
  GuidanceTaskUpdateSchema,
} from "@doan/shared";
export const guidanceStatusLabel = (s: string | null) =>
  ({
    TODO: "Chưa bắt đầu",
    IN_PROGRESS: "Đang thực hiện",
    SUBMITTED: "Đã nộp",
    REVISION_REQUESTED: "Cần làm lại",
    COMPLETED: "Đã hoàn thành",
    CANCELLED: "Đã hủy",
    ACTIVE: "Đang hướng dẫn",
    PAUSED: "Tạm dừng",
    ARCHIVED: "Đã lưu trữ",
  })[s ?? ""] ?? "Cần đối soát";
export const vietnamDate = (v: string) =>
  new Date(v).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
export const toVietnamInput = (v: string) =>
  new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  })
    .format(new Date(v))
    .replace(" ", "T");
export const fromVietnamInput = (v: string) => (v ? `${v}:00+07:00` : "");
export function TaskStatus({
  task,
}: {
  task: Pick<GuidanceTaskView, "status" | "isOverdue">;
}) {
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Pill tone={statusTone[task.status ?? ""] ?? "neutral"}>
        {guidanceStatusLabel(task.status)}
      </Pill>
      {task.isOverdue && <Pill tone="danger">Quá hạn</Pill>}
    </span>
  );
}
export function GuidanceTaskForm({
  task,
  planRevision,
  periods,
  busy,
  onSubmit,
}: {
  task?: GuidanceTaskView;
  planRevision: number;
  periods: GuidancePeriodView[];
  busy: boolean;
  onSubmit: (v: GuidanceTaskCreate | GuidanceTaskUpdate) => void;
}) {
  const [initial] = useState({ task, planRevision });
  const [title, setTitle] = useState(task?.title ?? ""),
    [description, setDescription] = useState(task?.description ?? ""),
    [expected, setExpected] = useState(task?.expectedDeliverables ?? ""),
    [criteria, setCriteria] = useState(task?.completionCriteria ?? ""),
    [priority, setPriority] = useState(task?.priority ?? 2),
    [periodId, setPeriod] = useState(task?.periodId ?? ""),
    [start, setStart] = useState(
      task?.startDate ? toVietnamInput(task.startDate) : "",
    ),
    [due, setDue] = useState(task ? toVietnamInput(task.dueDate) : ""),
    [reason, setReason] = useState(""),
    [ack, setAck] = useState(false),
    [error, setError] = useState("");
  const weekly = task?.kind === "WEEKLY_REPORT";
  return (
    <form
      className="wg-form"
      onSubmit={(e) => {
        e.preventDefault();
        const values = initial.task
          ? {
              expectedRevision: initial.task.revision,
              completionCriteria: criteria,
              priority,
              title,
              description,
              ...(!weekly
                ? {
                    expectedDeliverables: expected,
                    startDate: fromVietnamInput(start),
                    dueDate: fromVietnamInput(due),
                  }
                : {}),
              reason,
              acknowledgeExistingSubmissions: ack,
            }
          : {
              expectedPlanRevision: initial.planRevision,
              completionCriteria: criteria,
              priority,
              title,
              description,
              expectedDeliverables: expected,
              periodId,
              startDate: fromVietnamInput(start),
              dueDate: fromVietnamInput(due),
            };
        const parsed = initial.task
          ? GuidanceTaskUpdateSchema.safeParse(values)
          : GuidanceTaskCreateSchema.safeParse(values);
        if (!parsed.success) {
          setError(
            parsed.error.issues
              .map((i) => `${i.path.join(".")}: ${i.message}`)
              .join("; "),
          );
          return;
        }
        setError("");
        onSubmit(parsed.data);
      }}
    >
      <fieldset disabled={busy}>
        <Section
          icon={<ClipboardList size={20} />}
          title={task ? "Chỉnh sửa nhiệm vụ" : "Nhiệm vụ là gì?"}
          description="Đặt tên ngắn gọn và mô tả để sinh viên hiểu cần làm gì."
        >
          <FormField
            label="Tên nhiệm vụ"
            required
            hint="Ví dụ: Thiết kế cơ sở dữ liệu, Báo cáo tuần 3."
          >
            <input
              aria-label="Tên nhiệm vụ"
              maxLength={255}
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded border p-2"
            />
          </FormField>
          <FormField
            label="Mô tả"
            hint="Giải thích rõ việc cần làm, tài liệu cần đọc… (không bắt buộc)."
          >
            <textarea
              aria-label="Mô tả nhiệm vụ"
              maxLength={20000}
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded border p-2"
            />
          </FormField>
        </Section>
        <Section
          icon={<FileText size={20} />}
          title="Sinh viên cần nộp những gì?"
          description="Mô tả sản phẩm và cách bạn đánh giá là hoàn thành. Màn hình này chỉ ghi yêu cầu, chưa nhận tệp hoặc chấm kết quả."
        >
          <FormField
            label="Sản phẩm dự kiến"
            required
            hint="Ví dụ: Sơ đồ ER (PNG) và file SQL khởi tạo."
          >
            <textarea
              aria-label="Sản phẩm dự kiến"
              maxLength={20000}
              required
              rows={3}
              value={expected}
              disabled={weekly}
              onChange={(e) => setExpected(e.target.value)}
              className="w-full rounded border p-2"
            />
          </FormField>
          <FormField
            label="Tiêu chí hoàn thành"
            hint="Khi nào bạn coi nhiệm vụ này là đạt? (không bắt buộc)"
          >
            <textarea
              aria-label="Tiêu chí hoàn thành"
              className="w-full rounded border p-2"
              maxLength={5000}
              rows={3}
              value={criteria}
              onChange={(e) => setCriteria(e.target.value)}
            />
          </FormField>
          <FormField label="Mức ưu tiên">
            <select
              aria-label="Ưu tiên"
              className="w-full rounded border p-2"
              value={priority}
              onChange={(e) => setPriority(Number(e.target.value))}
            >
              <option value={1}>Cao</option>
              <option value={2}>Bình thường</option>
              <option value={3}>Thấp</option>
            </select>
          </FormField>
        </Section>
        <Section
          icon={<CalendarClock size={20} />}
          title="Làm trong khoảng thời gian nào?"
          description="Thời gian nhập theo giờ Việt Nam (UTC+7)."
        >
          <FormField
            label="Tuần / mốc kế hoạch"
            required
            hint={
              task
                ? "Mốc của nhiệm vụ đã giao không đổi được."
                : "Chọn một mốc đã được Khoa cấu hình."
            }
          >
            <select
              aria-label="Mốc nhiệm vụ"
              required
              disabled={!!task}
              value={periodId}
              onChange={(e) => setPeriod(e.target.value)}
              className="w-full rounded border p-2"
            >
              <option value="">Chọn mốc đã cấu hình</option>
              {periods.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </FormField>
          <FieldRow>
            <FormField label="Ngày bắt đầu" required>
              <input
                aria-label="Ngày bắt đầu"
                type="datetime-local"
                required
                disabled={weekly}
                value={start}
                onChange={(e) => setStart(e.target.value)}
                className="w-full min-w-0 rounded border p-2"
              />
            </FormField>
            <FormField label="Hạn hoàn thành" required>
              <input
                aria-label="Hạn hoàn thành"
                type="datetime-local"
                required
                disabled={weekly}
                value={due}
                onChange={(e) => setDue(e.target.value)}
                className="w-full min-w-0 rounded border p-2"
              />
            </FormField>
          </FieldRow>
          {weekly && (
            <Callout tone="warn" title="Nhiệm vụ tuần">
              Lịch và sản phẩm của nhiệm vụ tuần do cấu hình nghĩa vụ báo cáo
              quyết định nên không sửa riêng tại đây.
            </Callout>
          )}
        </Section>
        {task && (
          <Section
            icon={<Save size={20} />}
            title="Vì sao thay đổi?"
            description="Lý do được lưu vào lịch sử để sinh viên và Khoa đối chiếu."
          >
            <FormField label="Lý do thay đổi" required>
              <textarea
                aria-label="Lý do thay đổi"
                required
                rows={3}
                value={reason}
                maxLength={2000}
                onChange={(e) => setReason(e.target.value)}
                className="w-full rounded border p-2"
              />
            </FormField>
            {task.hasSubmissions && (
              <label className={`wd-confirm${ack ? " is-checked" : ""}`}>
                <input
                  type="checkbox"
                  checked={ack}
                  onChange={(e) => setAck(e.target.checked)}
                />
                <span>
                  Tôi xác nhận nhiệm vụ đã có bài nộp; giữ nguyên bài và lịch sử
                  cũ.
                </span>
              </label>
            )}
          </Section>
        )}
        <div className="wg-actionbar">
          <p className="wd-hint">
            Kiểm tra kỹ rồi bấm nút bên phải. Nội dung nhập được giữ lại nếu
            lưu chưa thành công.
          </p>
          <button className="btn btn-primary action-with-icon">
            {task ? (
              <Save size={16} aria-hidden="true" />
            ) : (
              <CheckCheck size={16} aria-hidden="true" />
            )}
            {busy
              ? "Đang lưu…"
              : task
                ? "Lưu thay đổi nhiệm vụ"
                : "Giao nhiệm vụ"}
          </button>
        </div>
        {error && <Callout tone="danger" title="Chưa lưu được">{error}</Callout>}
      </fieldset>
    </form>
  );
}
