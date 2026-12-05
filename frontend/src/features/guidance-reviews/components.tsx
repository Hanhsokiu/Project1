import { ArrowRight, Check, ClipboardCheck, History, Save } from "lucide-react";
import React, { useId, useState } from "react";
import {
  ProgressReviewCreateSchema,
  ProgressReviewAmendSchema,
  GuidanceMeetingCreateSchema,
  GuidanceMeetingAmendSchema,
} from "@doan/shared";
import type {
  ProgressReviewContext,
  ProgressReviewCreate,
  ProgressReviewAmend,
  ProgressReviewView,
  GuidanceMeetingCreate,
  GuidanceMeetingAmend,
  GuidanceMeetingView,
  GuidanceMonitorRow,
} from "@doan/shared";
import { Link } from "react-router-dom";
import {
  fromVietnamInput,
  toVietnamInput,
  guidanceStatusLabel,
} from "../guidance-tasks/components";
import { getErrorMessage } from "../../shared/api/error-message";
import {
  Callout,
  FieldRow,
  FormField,
  Pill,
  Section,
  decisionTone,
  formatDateTime,
  statusTone,
  type Tone,
} from "../review-groups/guidance-ui";
import { Timeline } from "../review-groups/workflow-detail";

export const progressDecisionLabel = (decision: string | null) =>
  decision
    ? ({ PASS: "Đạt", FAIL: "Không đạt", REVISION_REQUIRED: "Cần sửa" }[
        decision
      ] ?? decision)
    : "Chưa đánh giá";

/** Nhãn màu của kết quả đánh giá: xanh = Đạt, vàng = Cần sửa, đỏ = Không đạt, xám = chưa đánh giá. */
export function DecisionPill({ decision }: { decision: string | null }) {
  return (
    <Pill tone={decision ? (decisionTone[decision] ?? "neutral") : "neutral"}>
      {progressDecisionLabel(decision)}
    </Pill>
  );
}

/** Nội dung nhật ký tại một thời điểm: đặt cạnh nhau "trước khi sửa" và "sau khi sửa" cho dễ so. */
export function MeetingHistoryContent({ snapshot }: { snapshot: unknown }) {
  if (!snapshot || typeof snapshot !== "object")
    return <p className="wd-hint">Lịch sử cũ cần đối soát.</p>;
  const root = snapshot as Record<string, unknown>,
    parts =
      root.before && root.after
        ? [
            ["Trước khi sửa", root.before],
            ["Sau khi sửa", root.after],
          ]
        : [["Nội dung đã ghi nhận", root]];
  return (
    <div className={`wg-snapshots${parts.length > 1 ? " is-pair" : ""}`}>
      {parts.map(([label, value]) => {
        const v = value as Record<string, unknown>;
        return (
          <section key={String(label)} className="wg-snapshot">
            <h4>{String(label)}</h4>
            {typeof v.occurredAt === "string" && (
              <p className="wg-snapshot-time">{formatDateTime(v.occurredAt)}</p>
            )}
            {typeof v.discussion === "string" && (
              <p>
                <b>Nội dung:</b> {v.discussion}
              </p>
            )}
            {typeof v.conclusion === "string" && (
              <p>
                <b>Kết luận:</b> {v.conclusion}
              </p>
            )}
          </section>
        );
      })}
    </div>
  );
}

type Decision = "PASS" | "FAIL" | "REVISION_REQUIRED";

/** Ba kết quả, mỗi kết quả kèm một câu giải thích hệ quả để giảng viên mới không phải đoán. */
const choices: Array<{
  value: Decision;
  label: string;
  tone: string;
  text: string;
}> = [
  {
    value: "PASS",
    label: "Đạt",
    tone: "is-pass",
    text: "Báo cáo đáp ứng yêu cầu. Nhiệm vụ được đánh dấu hoàn thành.",
  },
  {
    value: "REVISION_REQUIRED",
    label: "Cần sửa",
    tone: "is-revision",
    text: "Sinh viên sửa theo nhận xét rồi nộp lại trước hạn bạn đặt.",
  },
  {
    value: "FAIL",
    label: "Không đạt",
    tone: "is-fail",
    text: "Chưa đạt yêu cầu. Sinh viên chỉ nộp lại được khi bạn mở lại báo cáo.",
  },
];

export function ProgressReviewForm({
  context,
  onSave,
  busy,
  amending = false,
  onCancel,
}: {
  context: ProgressReviewContext;
  onSave: (v: ProgressReviewCreate | ProgressReviewAmend) => void;
  busy: boolean;
  amending?: boolean;
  /** Có thì hiện nút "Hủy" để thoát chế độ sửa mà không lưu. */
  onCancel?: () => void;
}) {
  const [taskRevision] = useState(context.taskRevision),
    [submissionRevision] = useState(context.submission.revision),
    [reviewRevision] = useState(context.effectiveReview?.revision ?? 0),
    [decision, setDecision] = useState<Decision>(
      context.effectiveReview?.decision ?? "REVISION_REQUIRED",
    ),
    [comment, setComment] = useState(context.effectiveReview?.comment ?? ""),
    [reason, setReason] = useState(""),
    [revisionDueAt, setRevisionDueAt] = useState(
      context.effectiveReview?.revisionDueAt
        ? toVietnamInput(context.effectiveReview.revisionDueAt)
        : "",
    ),
    [error, setError] = useState("");
  const version = context.submission.versionNumber ?? "chưa đối soát";
  const choiceId = useId();
  return (
    <Section
      icon={<ClipboardCheck size={20} />}
      title={
        amending ? "Sửa đánh giá có lưu lịch sử" : "Đánh giá lần nộp " + version
      }
      description={
        amending
          ? "Đánh giá cũ vẫn được giữ trong lịch sử cùng lý do bạn sửa."
          : "Chọn một kết quả, viết nhận xét rồi bấm “Ghi nhận đánh giá”. Sinh viên sẽ được báo ngay."
      }
    >
      <form
        className="wg-form"
        onSubmit={(e) => {
          e.preventDefault();
          setError("");
          try {
            const input = {
              expectedTaskRevision: taskRevision,
              expectedSubmissionRevision: submissionRevision,
              decision,
              comment,
              revisionDueAt:
                decision === "REVISION_REQUIRED" && revisionDueAt
                  ? fromVietnamInput(revisionDueAt)
                  : undefined,
            };
            if (decision === "REVISION_REQUIRED" && !revisionDueAt)
              throw Error("Thiếu hạn sửa");
            if (
              !window.confirm(
                "Xác nhận kết quả đánh giá cho đúng phiên bản này?",
              )
            )
              return;
            onSave(
              amending
                ? ProgressReviewAmendSchema.parse({
                    ...input,
                    expectedReviewRevision: reviewRevision,
                    reason,
                  })
                : ProgressReviewCreateSchema.parse(input),
            );
          } catch {
            setError("Kiểm tra kết quả, nhận xét bắt buộc và lý do sửa.");
          }
        }}
      >
        <div
          className="wg-choices"
          role="radiogroup"
          aria-label="Kết quả đánh giá"
        >
          {choices.map((choice) => {
            const selected = decision === choice.value;
            return (
              <label
                key={choice.value}
                className={`wg-choice ${choice.tone}${selected ? " is-selected" : ""}${busy ? " is-disabled" : ""}`}
              >
                <input
                  type="radio"
                  name="review-decision"
                  aria-label={choice.label}
                  aria-describedby={`${choiceId}-${choice.value}`}
                  value={choice.value}
                  checked={selected}
                  disabled={busy}
                  onChange={() => setDecision(choice.value)}
                />
                {selected && (
                  <span className="wg-choice-check" aria-hidden="true">
                    <Check size={14} />
                  </span>
                )}
                <strong>{choice.label}</strong>
                <span id={`${choiceId}-${choice.value}`}>{choice.text}</span>
              </label>
            );
          })}
        </div>
        <FormField
          label="Nhận xét gửi sinh viên"
          required={decision !== "PASS"}
          hint={
            decision === "PASS"
              ? "Không bắt buộc. Có thể ghi lời khen hoặc góp ý thêm."
              : "Bắt buộc. Nói rõ chỗ nào cần sửa để sinh viên làm theo."
          }
          wide
        >
          <textarea
            aria-label="Nhận xét đánh giá"
            required={decision !== "PASS"}
            maxLength={20000}
            rows={5}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            disabled={busy}
          />
        </FormField>
        {decision === "REVISION_REQUIRED" && (
          <FormField
            label="Hạn nộp bản sửa"
            required
            hint="Giờ Việt Nam (UTC+7). Sinh viên chỉ nộp lại được trước hạn này."
          >
            <input
              aria-label="Hạn sửa"
              type="datetime-local"
              required
              value={revisionDueAt}
              disabled={busy}
              onChange={(e) => setRevisionDueAt(e.target.value)}
            />
          </FormField>
        )}
        {amending && (
          <FormField
            label="Lý do sửa đánh giá"
            required
            hint="Lý do này được lưu trong lịch sử, bên cạnh đánh giá cũ."
            wide
          >
            <textarea
              aria-label="Lý do sửa đánh giá"
              required
              maxLength={2000}
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              disabled={busy}
            />
          </FormField>
        )}
        {error && (
          <Callout tone="danger" role="alert">
            {error}
          </Callout>
        )}
        <div className="wg-form-foot">
          <p className="wd-hint">
            Bạn đang đánh giá đúng lần nộp {version}. Kết quả này không tính
            điểm tốt nghiệp hoặc điều kiện bảo vệ.
          </p>
          <div className="wg-actionbar-buttons">
            {onCancel && (
              <button
                type="button"
                className="btn btn-secondary"
                disabled={busy}
                onClick={onCancel}
              >
                Hủy sửa
              </button>
            )}
            <button
              disabled={
                busy ||
                (decision !== "PASS" && !comment.trim()) ||
                (decision === "REVISION_REQUIRED" && !revisionDueAt) ||
                (amending && !reason.trim())
              }
              className="btn btn-primary action-with-icon"
            >
              <Save size={16} aria-hidden="true" />
              {busy
                ? "Đang lưu…"
                : amending
                  ? "Lưu sửa đánh giá"
                  : "Ghi nhận đánh giá"}
            </button>
          </div>
        </div>
      </form>
    </Section>
  );
}

export function ProgressReviewHistory({
  reviews,
}: {
  reviews: ProgressReviewView[];
}) {
  return (
    <Section
      icon={<History size={20} />}
      title="Lịch sử đánh giá lần nộp này"
      description="Mỗi lần ghi nhận hoặc sửa đánh giá đều được lưu lại, không bị xóa."
      aside={reviews.length ? <Pill>{reviews.length} lần ghi nhận</Pill> : null}
    >
      {!reviews.length && <p className="wd-note">Chưa có nhận xét đánh giá.</p>}
      {!!reviews.length && (
        <Timeline
          label="Lịch sử đánh giá"
          items={reviews.map((r) => ({
            key: r.id,
            tone:
              r.state === "SUPERSEDED"
                ? "idle"
                : r.decision === "PASS"
                  ? "done"
                  : "warn",
            title: progressDecisionLabel(r.decision),
            chips: (
              <Pill tone={r.state === "SUPERSEDED" ? "neutral" : "info"}>
                {r.state === "SUPERSEDED"
                  ? "Đã được sửa"
                  : "Kết luận của lần nộp này"}
              </Pill>
            ),
            meta: `${r.reviewerName} · ${formatDateTime(r.recordedAt)}`,
            body: (
              <>
                <p className="wg-pre">
                  {r.comment ?? "Không có nhận xét bổ sung."}
                </p>
                {r.amendmentReason && (
                  <p className="wg-pre">
                    <b>Lý do sửa:</b> {r.amendmentReason}
                  </p>
                )}
                {r.revisionDueAt && (
                  <p>
                    <b>Hạn sửa:</b> {formatDateTime(r.revisionDueAt)}
                  </p>
                )}
              </>
            ),
          }))}
        />
      )}
    </Section>
  );
}

/** Màu viền trái của thẻ: xanh dương = đang chờ GVHD, xanh lá = Đạt, vàng = Cần sửa, đỏ = Không đạt/quá hạn. */
function rowTone(r: GuidanceMonitorRow) {
  if (r.decision === "PASS") return "is-done";
  if (r.decision === "FAIL") return "is-overdue";
  if (r.decision === "REVISION_REQUIRED") return "is-warn";
  if (r.pendingReview) return "is-active";
  return r.isOverdue ? "is-overdue" : "";
}

/** Các nhãn trạng thái của một dòng: dữ liệu cũ, trạng thái nhiệm vụ, quá hạn. */
function RowPills({ r }: { r: GuidanceMonitorRow }) {
  if (r.legacyUnknown)
    return <Pill tone="neutral">Dữ liệu cũ cần đối soát</Pill>;
  const tone: Tone = statusTone[r.status ?? ""] ?? "neutral";
  return (
    <>
      <Pill tone={tone}>{guidanceStatusLabel(r.status ?? "")}</Pill>
      {r.isOverdue && <Pill tone="danger">Quá hạn</Pill>}
    </>
  );
}

/**
 * Hộp thư nhận xét dạng thẻ: mỗi bài nộp một thẻ, bài đang chờ có nút "Nhận xét ngay" nổi bật.
 * Dùng cho giảng viên; Khoa dùng bảng ProgressTaskTable để quét nhanh nhiều dòng.
 */
export function ProgressTaskList({ rows }: { rows: GuidanceMonitorRow[] }) {
  return (
    <ul className="wg-tasks">
      {rows.map((r) => (
        <li
          key={`${r.taskId}-${r.submissionId ?? "none"}`}
          className={`wg-task ${rowTone(r)}`}
        >
          <div className="wg-task-main">
            <h3 className="wg-task-title">{r.title}</h3>
            <p className="wg-task-meta">
              {r.studentName} · {r.studentCode} ·{" "}
              {r.periodLabel ?? "Chưa cấu hình mốc"}
            </p>
          </div>
          <div className="wg-task-side">
            {r.pendingReview && <Pill tone="info">Chờ nhận xét</Pill>}
            {r.decision && <DecisionPill decision={r.decision} />}
            <RowPills r={r} />
            {r.submissionId ? (
              <Link
                className={`btn ${r.pendingReview ? "btn-primary" : "btn-secondary"}`}
                to={`/guidance/review/${r.submissionId}`}
              >
                {r.pendingReview ? "Nhận xét ngay" : "Xem kết quả"}
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
            ) : (
              <Link
                className="btn btn-secondary"
                to={`/guidance/tasks/${r.taskId}`}
              >
                Xem nhiệm vụ
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
            )}
          </div>
          <p className="wg-task-foot">
            <span>
              {r.submissionId
                ? `Lần nộp ${r.versionNumber ?? "chưa đối soát"}`
                : r.legacyUnknown
                  ? "Chưa xác định bài nộp"
                  : "Chưa nộp"}
            </span>
            <span>
              Hạn nhiệm vụ: <b>{formatDateTime(r.dueDate)}</b>
            </span>
            <span>
              GVHD: {r.advisorName ?? "Chưa xác định phân công chính thức"}
            </span>
            {r.submissionId && (
              <Link
                className="wg-inline-link"
                to={`/guidance/tasks/${r.taskId}`}
              >
                Xem nhiệm vụ
              </Link>
            )}
          </p>
        </li>
      ))}
    </ul>
  );
}

/** Bảng theo dõi cho Khoa: nhiều dòng, quét nhanh trạng thái; trên điện thoại tự chuyển thành thẻ. */
export function ProgressTaskTable({ rows }: { rows: GuidanceMonitorRow[] }) {
  return (
    <div className="wg-table-wrap">
      <table className="wg-table responsive-table">
        <thead>
          <tr>
            <th>Sinh viên</th>
            <th>Nhiệm vụ / mốc</th>
            <th>GVHD</th>
            <th>Trạng thái</th>
            <th>Bài nộp</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.taskId}>
              <td data-label="Sinh viên">
                <div>
                  <strong>{r.studentName}</strong>
                  <small>{r.studentCode}</small>
                </div>
              </td>
              <td data-label="Nhiệm vụ / mốc">
                <div>
                  <Link
                    className="wg-inline-link"
                    to={`/guidance/tasks/${r.taskId}`}
                  >
                    {r.title}
                  </Link>
                  <small>{r.periodLabel ?? "Chưa cấu hình"}</small>
                </div>
              </td>
              <td data-label="GVHD">
                <div>
                  {r.advisorName ?? "Chưa xác định phân công chính thức"}
                </div>
              </td>
              <td data-label="Trạng thái">
                <div>
                  <RowPills r={r} />
                </div>
              </td>
              <td data-label="Bài nộp">
                <div>
                  {r.submissionId ? (
                    <>
                      <Link
                        className="wg-inline-link"
                        to={`/guidance/review/${r.submissionId}`}
                      >
                        Xem lần nộp {r.versionNumber}
                      </Link>
                      <small>
                        {r.pendingReview ? (
                          <Pill tone="info">Chờ nhận xét</Pill>
                        ) : (
                          <DecisionPill decision={r.decision} />
                        )}
                      </small>
                    </>
                  ) : r.legacyUnknown ? (
                    "Chưa xác định"
                  ) : (
                    <Pill tone="neutral">Chưa nộp</Pill>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && (
        <p className="wg-table-empty">
          Không có nhiệm vụ trong phạm vi và bộ lọc.
        </p>
      )}
    </div>
  );
}

export function GuidanceMeetingForm({
  planRevision,
  meeting,
  onSave,
  busy,
  onCancel,
}: {
  planRevision: number;
  meeting?: GuidanceMeetingView;
  onSave: (v: GuidanceMeetingCreate | GuidanceMeetingAmend) => void;
  busy: boolean;
  /** Có thì hiện nút "Hủy sửa" khi đang sửa một buổi đã ghi. */
  onCancel?: () => void;
}) {
  const [revision] = useState(meeting?.revision ?? planRevision),
    [occurredAt, setOccurredAt] = useState(
      meeting ? toVietnamInput(meeting.occurredAt) : "",
    ),
    [mode, setMode] = useState<"IN_PERSON" | "ONLINE">(
      meeting?.mode ?? "IN_PERSON",
    ),
    [location, setLocation] = useState(meeting?.location ?? ""),
    [discussion, setDiscussion] = useState(meeting?.discussion ?? ""),
    [conclusion, setConclusion] = useState(meeting?.conclusion ?? ""),
    [reason, setReason] = useState(""),
    [error, setError] = useState("");
  return (
    <Section
      icon={<ClipboardCheck size={20} />}
      title={meeting ? "Sửa nhật ký có lưu lịch sử" : "Ghi nhận buổi hướng dẫn"}
      description={
        meeting
          ? "Nội dung cũ vẫn được giữ trong lịch sử cùng lý do bạn sửa."
          : "Ghi lại buổi gặp để hai bên cùng xem lại: thời gian, nội dung đã trao đổi và việc tiếp theo."
      }
    >
      <form
        className="wg-form"
        onSubmit={(e) => {
          e.preventDefault();
          setError("");
          try {
            const fields = {
              occurredAt: fromVietnamInput(occurredAt),
              mode,
              location,
              discussion,
              conclusion,
            };
            onSave(
              meeting
                ? GuidanceMeetingAmendSchema.parse({
                    ...fields,
                    expectedRevision: revision,
                    reason,
                  })
                : GuidanceMeetingCreateSchema.parse({
                    ...fields,
                    expectedPlanRevision: revision,
                  }),
            );
          } catch (e) {
            setError(getErrorMessage(e, "Kiểm tra nhật ký."));
          }
        }}
      >
        <FieldRow>
          <FormField
            label="Thời gian thực tế"
            required
            hint="Giờ Việt Nam (UTC+7)."
          >
            <input
              aria-label="Thời gian buổi hướng dẫn"
              type="datetime-local"
              required
              value={occurredAt}
              onChange={(e) => setOccurredAt(e.target.value)}
            />
          </FormField>
          <FormField label="Hình thức" hint="Gặp trực tiếp hay trực tuyến.">
            <select
              aria-label="Hình thức hướng dẫn"
              value={mode}
              onChange={(e) => setMode(e.target.value as typeof mode)}
            >
              <option value="IN_PERSON">Trực tiếp</option>
              <option value="ONLINE">Trực tuyến</option>
            </select>
          </FormField>
        </FieldRow>
        <FormField
          label="Địa điểm / thông tin kết nối"
          hint="Ví dụ: phòng 301 nhà A2, hoặc đường dẫn cuộc họp trực tuyến."
          wide
        >
          <input
            aria-label="Địa điểm hướng dẫn"
            maxLength={1000}
            value={location}
            onChange={(e) => setLocation(e.target.value)}
          />
        </FormField>
        <FormField
          label="Nội dung trao đổi"
          required
          hint="Hai bên đã trao đổi những vấn đề gì?"
          wide
        >
          <textarea
            aria-label="Nội dung trao đổi"
            required
            maxLength={20000}
            rows={4}
            value={discussion}
            onChange={(e) => setDiscussion(e.target.value)}
          />
        </FormField>
        <FormField
          label="Kết luận / việc tiếp theo"
          required
          hint="Hai bên thống nhất điều gì, sinh viên cần làm gì tiếp?"
          wide
        >
          <textarea
            aria-label="Kết luận hướng dẫn"
            required
            maxLength={20000}
            rows={4}
            value={conclusion}
            onChange={(e) => setConclusion(e.target.value)}
          />
        </FormField>
        {meeting && (
          <FormField
            label="Lý do sửa nhật ký"
            required
            hint="Lý do này được lưu trong lịch sử thay đổi."
            wide
          >
            <textarea
              aria-label="Lý do sửa nhật ký"
              required
              maxLength={2000}
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </FormField>
        )}
        {error && (
          <Callout tone="danger" role="alert">
            Kiểm tra thời gian, nội dung, kết luận và lý do sửa.
          </Callout>
        )}
        <div className="wg-form-foot">
          <p className="wd-hint">
            Các mục có dấu * là bắt buộc. Nhật ký đã lưu có thể sửa sau, mọi lần
            sửa đều được ghi lại.
          </p>
          <div className="wg-actionbar-buttons">
            {onCancel && (
              <button
                type="button"
                className="btn btn-secondary"
                disabled={busy}
                onClick={onCancel}
              >
                Hủy sửa
              </button>
            )}
            <button
              disabled={busy}
              className="btn btn-primary action-with-icon"
            >
              <Save size={16} aria-hidden="true" />
              {busy
                ? "Đang lưu…"
                : meeting
                  ? "Lưu sửa nhật ký"
                  : "Lưu buổi hướng dẫn"}
            </button>
          </div>
        </div>
      </form>
    </Section>
  );
}
