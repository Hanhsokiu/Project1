import { CheckCheck, FileText } from 'lucide-react';
import React, { useRef, useState } from 'react';
import type { ProposalReviewView, ReviewDecisionInput } from '@doan/shared';
import { ReviewDecisionSchema } from '@doan/shared';
import { Notice } from '../../shared/components/kit';
export const reviewStatusLabel = (state: string) =>
  ({
    SUBMITTED: 'Chờ duyệt',
    UNDER_REVIEW: 'Đang duyệt',
    REVISION_REQUESTED: 'Yêu cầu sửa',
    REVISION_REQUIRED: 'Yêu cầu sửa',
    APPROVED: 'Đã duyệt',
    DRAFT: 'Bản nháp',
    REJECTED: 'Legacy — cần đối soát',
    ASSIGNED: 'Đã phân nhóm',
    IN_REVIEW: 'Đang xét',
    DECIDED: 'Đã kết luận',
    SUPERSEDED: 'Đã thay thế',
  })[state] ?? state;
export function ReviewState({
  loading,
  loadingText = 'Đang tải đề cương…',
  error,
  empty,
  emptyView,
  children,
}: {
  loading?: boolean;
  /** Dòng chữ hiện cùng khung xương khi đang tải. */
  loadingText?: string;
  error?: string;
  empty?: boolean;
  /** Nội dung riêng khi danh sách trống (nếu không truyền thì dùng khung mặc định). */
  emptyView?: React.ReactNode;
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
      <div className="rounded-lg border bg-white p-10 text-center">
        <h2 className="font-semibold">Chưa có đề cương</h2>
        <p className="mt-2 text-slate-500">
          Không có hồ sơ trong phạm vi và bộ lọc đã chọn.
        </p>
      </div>
    );
  return <>{children}</>;
}
/** Các mục văn bản của mẫu đề cương, theo thứ tự trình bày. */
const TEXT_SECTIONS: ReadonlyArray<readonly [string, string]> = [
  ['objectives', 'Mục tiêu'],
  ['scope', 'Phạm vi'],
  ['mainContents', 'Nội dung chính'],
  ['tools', 'Công nghệ / công cụ'],
  ['expectedResults', 'Kết quả dự kiến'],
];
const GENERIC_LABELS: Record<string, string> = {
  schemaVersion: 'Phiên bản cấu trúc',
  objectives: 'Mục tiêu',
  scope: 'Phạm vi',
  mainContents: 'Nội dung chính',
  tools: 'Công cụ',
  expectedResults: 'Kết quả dự kiến',
  startsAt: 'Bắt đầu',
  endsAt: 'Kết thúc',
  schedule: 'Kế hoạch thực hiện',
  label: 'Mốc',
  deliverables: 'Sản phẩm',
};
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const contentTime = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
function contentDate(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) return '—';
  const time = Date.parse(value);
  return Number.isNaN(time) ? value : contentTime.format(time);
}
/** Hiển thị mọi giá trị còn lại dưới dạng chữ thuần (React tự thoát ký tự HTML). */
function renderValue(value: unknown): React.ReactNode {
  if (value === null || value === undefined) return '—';
  if (Array.isArray(value))
    return (
      <ol className="space-y-3">
        {value.map((item, i) => (
          <li className="rounded border p-3" key={i}>
            {renderValue(item)}
          </li>
        ))}
      </ol>
    );
  if (typeof value === 'object')
    return (
      <dl className="space-y-4">
        {Object.entries(value).map(([key, item]) => (
          <div key={key}>
            <dt className="mb-1 text-xs font-semibold text-slate-500">
              {GENERIC_LABELS[key] ?? key}
            </dt>
            <dd className="whitespace-pre-wrap break-words text-sm">
              {renderValue(item)}
            </dd>
          </div>
        ))}
      </dl>
    );
  return String(value);
}
function DocText({ value }: { value: unknown }) {
  const text = typeof value === 'string' ? value : renderValue(value);
  const blank = typeof text === 'string' && !text.trim();
  return blank ? (
    <p className="wd-doc-empty">Chưa nhập nội dung</p>
  ) : (
    <div className="wd-doc-text">{text}</div>
  );
}
function StructuredContent({ content }: { content: Record<string, unknown> }) {
  const sections = TEXT_SECTIONS.filter(([key]) => key in content);
  const hasTime = 'startsAt' in content || 'endsAt' in content;
  const schedule = Array.isArray(content.schedule) ? content.schedule : null;
  const known = new Set([
    'schemaVersion',
    'startsAt',
    'endsAt',
    'schedule',
    ...TEXT_SECTIONS.map(([key]) => key),
  ]);
  const rest = Object.entries(content).filter(([key]) => !known.has(key));
  const timeNo = sections.length + 1;
  const scheduleNo = timeNo + (hasTime ? 1 : 0);
  const restNo = scheduleNo + (schedule ? 1 : 0);
  return (
    <div className="wd-doc">
      {sections.map(([key, label], index) => (
        <section className="wd-doc-section" key={key}>
          <h3>
            <span className="wd-doc-no" aria-hidden="true">
              {index + 1}
            </span>
            {label}
          </h3>
          <DocText value={content[key]} />
        </section>
      ))}
      {hasTime && (
        <section className="wd-doc-section">
          <h3>
            <span className="wd-doc-no" aria-hidden="true">
              {timeNo}
            </span>
            Thời gian thực hiện
          </h3>
          <p className="wd-doc-range">
            <span>{contentDate(content.startsAt)}</span>
            <span aria-hidden="true">→</span>
            <span>{contentDate(content.endsAt)}</span>
          </p>
        </section>
      )}
      {schedule && (
        <section className="wd-doc-section">
          <h3>
            <span className="wd-doc-no" aria-hidden="true">
              {scheduleNo}
            </span>
            Kế hoạch thực hiện
          </h3>
          {schedule.length ? (
            <ol className="wd-milestones">
              {schedule.map((row, index) => {
                const item = isRecord(row) ? row : {};
                return (
                  <li key={index}>
                    <span className="wd-milestone-no" aria-hidden="true">
                      {index + 1}
                    </span>
                    <div>
                      <strong>
                        {typeof item.label === 'string' && item.label.trim()
                          ? item.label
                          : `Mốc ${index + 1}`}
                      </strong>
                      <p className="wd-milestone-time">
                        {contentDate(item.startsAt)} → {contentDate(item.endsAt)}
                      </p>
                      {typeof item.deliverables === 'string' &&
                        item.deliverables.trim() && (
                          <p className="wd-milestone-out">
                            Sản phẩm: {item.deliverables}
                          </p>
                        )}
                    </div>
                  </li>
                );
              })}
            </ol>
          ) : (
            <p className="wd-doc-empty">Chưa có mốc kế hoạch</p>
          )}
        </section>
      )}
      {!!rest.length && (
        <section className="wd-doc-section">
          <h3>
            <span className="wd-doc-no" aria-hidden="true">
              {restNo}
            </span>
            Thông tin khác
          </h3>
          {renderValue(Object.fromEntries(rest))}
        </section>
      )}
      {'schemaVersion' in content && (
        <p className="wd-doc-foot">
          Mẫu đề cương phiên bản {String(content.schemaVersion)}
        </p>
      )}
    </div>
  );
}
export function ProposalContent({
  content,
  title = 'Nội dung đề cương',
  description,
  plain = false,
}: {
  content: unknown;
  title?: string;
  description?: string;
  /** Chỉ phần nội dung, không có khung thẻ (dùng khi đã nằm trong một thẻ khác). */
  plain?: boolean;
}) {
  const body = isRecord(content) ? (
    <StructuredContent content={content} />
  ) : (
    <div className="wd-doc">
      <section className="wd-doc-section">{renderValue(content)}</section>
    </div>
  );
  if (plain) return body;
  return (
    <section className="wd-card">
      <header className="wd-card-head">
        <span className="wd-card-icon" aria-hidden="true">
          <FileText size={18} />
        </span>
        <div className="wd-card-title">
          <h2>{title}</h2>
          {description && <p>{description}</p>}
        </div>
      </header>
      <div className="wd-card-body">{body}</div>
    </section>
  );
}
export function ReviewEvidence({ review }: { review: ProposalReviewView }) {
  return (
    <>
      <section className="rg-panel p-5">
        <h2 className="font-semibold">
          Nhận xét thành viên ({review.comments.length})
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Nhận xét tham khảo; kết luận chung được lưu riêng. Chưa áp dụng tiêu
          chí hoặc kết quả cá nhân.
        </p>
        <div className="mt-4 space-y-4">
          {!review.comments.length && (
            <p className="text-sm text-slate-500">Chưa có nhận xét.</p>
          )}
          {review.comments.map((c) => (
            <article className="rounded border p-4" key={c.id}>
              <div className="flex flex-wrap justify-between gap-2 text-xs text-slate-500">
                <span>{c.authorName} · phiên bản đang xét</span>
                <time>
                  {new Date(c.createdAt).toLocaleString('vi-VN', {
                    timeZone: 'Asia/Ho_Chi_Minh',
                  })}
                </time>
              </div>
              <p className="mt-2 whitespace-pre-wrap break-words text-sm">
                {c.text}
              </p>
            </article>
          ))}
        </div>
      </section>
      <section className="rg-panel p-5">
        <h2 className="font-semibold">Kết luận chung của vòng</h2>
        {review.decision ? (
          <div className="mt-3">
            <strong>{reviewStatusLabel(review.decision.decision)}</strong>
            <p className="mt-1 text-xs text-slate-500">
              {review.decision.deciderName} ·{' '}
              {new Date(review.decision.decidedAt).toLocaleString('vi-VN', {
                timeZone: 'Asia/Ho_Chi_Minh',
              })}
            </p>
            <p className="mt-3 whitespace-pre-wrap break-words">
              {review.decision.comment}
            </p>
          </div>
        ) : (
          <p className="mt-3 text-sm text-slate-500">
            Chưa có kết luận chung. Mỗi vòng chỉ có một quyết định có hiệu lực.
          </p>
        )}
      </section>
    </>
  );
}
export function DecisionForm({
  review,
  busy,
  onSubmit,
}: {
  review: ProposalReviewView;
  busy: boolean;
  onSubmit: (input: ReviewDecisionInput) => void;
}) {
  const revisions =
    useRef<
      Pick<
        ReviewDecisionInput,
        'expectedProposalRevision' | 'expectedReviewRevision' | 'versionId'
      >
    >();
  const currentRevisions = {
    expectedProposalRevision: review.proposalRevision,
    expectedReviewRevision: review.revision,
    versionId: review.versionId,
  };
  const [decision, setDecision] = useState<'APPROVED' | 'REVISION_REQUIRED'>(
      'APPROVED',
    ),
    [comment, setComment] = useState(''),
    [error, setError] = useState('');
  return (
    <form
      className="rg-panel space-y-4 p-5"
      onSubmit={(event) => {
        event.preventDefault();
        const parsed = ReviewDecisionSchema.safeParse({
          ...(revisions.current ?? currentRevisions),
          decision,
          comment: comment || undefined,
        });
        if (!parsed.success) {
          setError(parsed.error.issues.map((i) => i.message).join('; '));
          return;
        }
        setError('');
        onSubmit(parsed.data);
      }}
    >
      <h2 className="font-semibold">
        Kết luận phiên bản {review.versionNumber} — vòng {review.roundNumber}
      </h2>
      <p className="text-xs text-slate-500">
        Quyết định chung không thể sửa trong cùng vòng. APPROVED chưa phải là
        Khoa chốt hồ sơ.
      </p>
      <label className="block text-sm">
        Kết quả chung
        <select
          aria-label="Kết quả chung"
          className="mt-2 w-full rounded border p-2"
          value={decision}
          onChange={(e) => {
            revisions.current ??= currentRevisions;
            setDecision(e.target.value as typeof decision);
          }}
          disabled={busy}
        >
          <option value="APPROVED">Đạt — APPROVED</option>
          <option value="REVISION_REQUIRED">
            Yêu cầu sửa — REVISION_REQUIRED
          </option>
        </select>
      </label>
      <label className="block text-sm">
        Nhận xét kết luận
        <textarea
          aria-label="Nhận xét kết luận"
          className="mt-2 w-full rounded border p-2"
          value={comment}
          onChange={(e) => {
            revisions.current ??= currentRevisions;
            setComment(e.target.value);
          }}
          required={decision === 'REVISION_REQUIRED'}
          maxLength={10000}
          rows={4}
          disabled={busy}
        />
      </label>
      {error && (
        <p role="alert" className="text-red-700">
          {error}
        </p>
      )}
      <button
        className="btn btn-primary rounded bg-blue-600 px-4 py-2 text-sm text-white action-with-icon"
        disabled={busy}
      >
        <CheckCheck size={16} aria-hidden="true" />
        Xác nhận kết luận chung
      </button>
    </form>
  );
}
